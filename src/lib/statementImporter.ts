import type { Category, Transaction, TransactionStatus, TransactionType } from '../types/finance';
import { getTodayDateStr } from './financeMath';

export type StatementImportMode = 'bank_statement' | 'credit_card';

export type SignConfidence = 'explicit_negative' | 'explicit_positive' | 'unsigned';

export interface RedactionSummary {
  cpfCnpjCount: number;
  bankDataCount: number;
  cardDataCount: number;
  personalIdentityCount: number;
  totalRemoved: number;
  removedLineCount: number;
}

export interface ImportedTransactionCandidate {
  tempId: string;
  selected: boolean;
  date: string; // YYYY-MM-DD
  description: string;
  amountCents: number; // positive integer cents
  type: TransactionType;
  categoryId: string;
  status: TransactionStatus;
  notes: string;
  isPossibleDuplicate: boolean;
  isCreditCardPaymentLine: boolean;
}

export interface StatementParseResult {
  detectedFormat: 'ofx' | 'csv' | 'pdf' | 'text';
  items: ImportedTransactionCandidate[];
  redaction: RedactionSummary;
  ignoredBalanceLineCount: number;
  detectedClosingBalanceCents?: number;
  warnings: string[];
}

interface DraftCandidate {
  date: string;
  description: string;
  signedCents: number;
  signConfidence: SignConfidence;
}

function emptyRedaction(): RedactionSummary {
  return {
    cpfCnpjCount: 0,
    bankDataCount: 0,
    cardDataCount: 0,
    personalIdentityCount: 0,
    totalRemoved: 0,
    removedLineCount: 0,
  };
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidCPF(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

function isValidCNPJ(digits: string): boolean {
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const calcDigit = (base: string, weights: number[]) => {
    const sum = weights.reduce((acc, w, idx) => acc + Number(base[idx]) * w, 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calcDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calcDigit(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === Number(digits[12]) && d2 === Number(digits[13]);
}

/**
 * Strips sensitive PII tokens from a single string in-place (never returning or storing raw PII).
 */
export function redactInlinePII(
  input: string,
  redaction: RedactionSummary,
  extraHolderName?: string
): string {
  let text = input;

  const track = (
    pattern: RegExp,
    bucket: keyof Omit<RedactionSummary, 'totalRemoved' | 'removedLineCount'>,
    replacement = ' '
  ) => {
    text = text.replace(pattern, () => {
      redaction[bucket] += 1;
      redaction.totalRemoved += 1;
      return replacement;
    });
  };

  // Optional user-supplied holder name removal (case-insensitive)
  if (extraHolderName && extraHolderName.trim().length >= 3) {
    const escaped = extraHolderName
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+');
    track(new RegExp(escaped, 'gi'), 'personalIdentityCount');
  }

  // Formatted CPF (000.000.000-00 or 000.000.000/00) and masked CPF (***.123.456-** / •••.123.456-•• / 123.***.***-45)
  track(/\b\d{3}\.\d{3}\.\d{3}[-\/]\d{2}\b/g, 'cpfCnpjCount');
  track(/[\*•·●xX]{3}\.\d{3}\.\d{3}[-\/][\*•·●xX]{2}/g, 'cpfCnpjCount');
  track(/\b\d{3}\.[\*•·●xX]{3}\.[\*•·●xX]{3}[-\/]\d{2}\b/g, 'cpfCnpjCount');
  track(/\b\d{3}\.\d{3}\.[\*•·●xX]{3}[-\/][\*•·●xX]{2}\b/g, 'cpfCnpjCount');
  track(/\b(?:cpf|documento|doc\.?)\s*[:#-]?\s*[\d.\-\/*•·●xX]{6,18}\b/gi, 'cpfCnpjCount');

  // Formatted CNPJ (00.000.000/0000-00)
  track(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, 'cpfCnpjCount');
  track(/\bcnpj\s*[:#-]?\s*[\d.\-\/]{8,20}\b/gi, 'cpfCnpjCount');

  // Unformatted 11-digit CPF or 14-digit CNPJ validated via checksum so transaction IDs aren't broken unnecessarily
  text = text.replace(/\b(\d{11}|\d{14})\b/g, (match) => {
    if (match.length === 11 && isValidCPF(match)) {
      redaction.cpfCnpjCount += 1;
      redaction.totalRemoved += 1;
      return ' ';
    }
    if (match.length === 14 && isValidCNPJ(match)) {
      redaction.cpfCnpjCount += 1;
      redaction.totalRemoved += 1;
      return ' ';
    }
    return match;
  });

  // RG
  track(/\bRG\s*[:#-]?\s*[0-9A-Za-z.\-]{5,14}\b/gi, 'personalIdentityCount');

  // Credit card PANs (13-19 digits, dashed/spaced, or masked 4532 **** **** 9012 / 453212******9012 / final 1234)
  track(/\b(?:\d{4}[-\s]){3}\d{4}\b/g, 'cardDataCount');
  track(/\b\d{4}[-\s]?[\*•·●xX]{4,8}[-\s]?\d{4}\b/g, 'cardDataCount');
  track(/\b\d{6}[\*•·●xX]{4,8}\d{4}\b/g, 'cardDataCount');
  track(/\b\d{4}\s\d{2}[\*•·●xX]{2}\s[\*•·●xX]{4}\s\d{4}\b/g, 'cardDataCount');
  track(/(?:\*{4}|x{4}|X{4}|•{4}|●{4})[-\s]?\d{4}\b/g, 'cardDataCount');
  track(/\b(?:cart[ãa]o|final)\s*(?:n[º°]?|num\.?)?\s*[:#-]?\s*\d{4}\b/gi, 'cardDataCount');
  track(/\b(?:cvv|cvc|c[óo]d\.?\s*seguran[çc]a|validade)\s*[:#-]?\s*[\d\/]{2,7}\b/gi, 'cardDataCount');

  // Bank account / agency / IBAN / SWIFT / ISPB / Boleto barcodes
  track(/\b(?:ag[êe]?ncia|ag\.?)\s*[:#-]?\s*\d{1,6}(?:-[\dxX])?(?![\d,]|\.\d)\b/gi, 'bankDataCount');
  track(/\b(?:conta(?:\s+corrente|\s+poupan[çc]a)?|c\/c|c\/p|cc|cp)\s*[:#-]?\s*\d[\d.]{3,14}(?:-[\dxX])?(?![\d,]|\.\d)\b/gi, 'bankDataCount');
  track(/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g, 'bankDataCount'); // IBAN
  track(/\b(?:ispb|banco|swift|bic)\s*[:#-]?\s*[A-Z0-9]{3,11}\b/gi, 'bankDataCount');
  track(/\b\d{44,48}\b/g, 'bankDataCount'); // Barcode

  // Emails, phones, CEPs, PIX EVP UUIDs, labeled phone/WhatsApp/Pix keys
  track(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, 'personalIdentityCount');
  track(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)(?:9\d{4}|\d{4})[-\s]\d{4}\b/g, 'personalIdentityCount');
  track(/\b(?:tel(?:efone)?|cel(?:ular)?|fone|whatsapp)\s*[:#-]?\s*\+?\d[\d\s().\-]{7,18}\d\b/gi, 'personalIdentityCount');
  track(/\b(?:cep\s*[:#-]?\s*)?\d{5}-\d{3}\b/gi, 'personalIdentityCount');
  track(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, 'bankDataCount');

  // Labeled personal identifiers inside strings (stop before separators or trailing monetary amounts)
  track(
    /\b(?:titular|portador|correntista|cliente|nome\s+(?:completo|do\s+titular|do\s+cliente|do\s+pagador|do\s+benefici[áa]rio|do\s+portador)|benefici[áa]rio|pagador|sacado|endere[çc]o|chave\s+pix)\s*[:#-]\s*.*?(?=\s*(?:[|;,\n]|(?:[+\-\u2212\u2013\u2014]\s*)?(?:R\$\s*)?(?:[+\-\u2212\u2013\u2014]\s*)?\d[\d.]*,\d{2}\b|\b\d+\.\d{2}\b|$))/gi,
    'personalIdentityCount'
  );

  // Clean up redundant separators and whitespace after cutting PII, preserving trailing '-' on negative amounts (e.g. "150,00-")
  return text
    .replace(/\s+[\-–—|•·]\s+[\-–—|•·]+(?=\s|$)/g, ' -')
    .replace(/\s*[|•·]+\s*$/g, '')
    .replace(/\s*[\-–—]+\s*$/g, (match, offset: number, full: string) => {
      const prefix = full.slice(0, offset).trimEnd();
      return /(?:[.,]\d{2}|\))$/.test(prefix) ? match : '';
    })
    .replace(/^\s*[|\-–—•·]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const PT_MONTH_TOKEN_SRC =
  '(?:jan(?:eiro)?|fev(?:ereiro)?|mar(?:[çc]o)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)';

const METADATA_HEADER_LINE_PATTERN =
  /^\s*(?:nome(?:\s+completo)?|titular|portador|cliente|correntista|cpf(?:\/cnpj)?|cnpj|rg|ag[êe]?ncia|conta(?:\s+corrente|\s+poupan[çc]a)?|banco|ispb|iban|swift|endere[çc]o|cep|telefone|celular|e-?mail|chave\s+pix|n[úu]mero\s+do\s+cart[ãa]o|cart[ãa]o\s+titular|cart[ãa]o\s+(?:final\s+)?(?:\d{4}|[\*•·●xX]{4})|validade|limite\s+total|vencimento\s+da\s+fatura)\s*[:\-]/i;

function lineContainsDateAndAmount(line: string): boolean {
  const hasDate =
    /\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/.test(line) ||
    /\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(line) ||
    /\b\d{4}-\d{2}-\d{2}\b/.test(line) ||
    new RegExp(`\\b\\d{1,2}(?:\\s+(?:de\\s+)?|[\\/\\-])${PT_MONTH_TOKEN_SRC}\\b`, 'i').test(line);
  const hasAmount =
    /(?:R\$\s*)?[+\-\u2212\u2013\u2014]?\(?\d[\d.]*,\d{2}\)?(?!\s*%)|\(?\d[\d,]*\.\d{2}\)?(?!\s*%)/.test(line);
  return hasDate && hasAmount;
}

/**
 * Identifies balance snapshots and document summary lines ("Saldo do dia", "Saldo anterior",
 * "Total da fatura", "Limite disponível", etc.) that do NOT represent money entering, leaving,
 * or being charged/paid.
 */
export function isNonMovementBalanceOrSummaryLine(description: string, rawRowText?: string): boolean {
  const leadingDateStripRegex = new RegExp(
    `^(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[\\/\\-]\\d{1,2}(?:[\\/\\-]\\d{2,4})?|\\d{1,2}\\.\\d{1,2}\\.\\d{4}|\\d{1,2}(?:\\s+(?:de\\s+)?|[\\/\\-])${PT_MONTH_TOKEN_SRC.replace('[çc]', 'c')}(?:(?:\\s+(?:de\\s+)?|[\\/\\-])\\d{4})?)(?:(?:\\s+|t)\\d{1,2}:\\d{2}(?::\\d{2})?)?[\\s;|,-]*`,
    'i'
  );

  const candidates = [description, rawRowText]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) =>
      normalizeForMatch(v)
        .replace(leadingDateStripRegex, '')
        .trim()
    );

  for (const norm of candidates) {
    if (!norm) continue;

    // Explicit balance lines: "Saldo", "Saldo do dia", "Saldo em 10/11", "Saldo anterior", etc.
    if (
      /^saldo(?:\s|$|:|-|\/|\()/i.test(norm) ||
      /\bs\s+a\s+l\s+d\s+o\b/i.test(norm) ||
      /\bsaldo\s+(?:do\s+dia|dia|anterior|inicial|final|atual|disponivel|bloqueado|total|parcial|de\s+abertura|de\s+fechamento|em\s+\d|em\s+conta|conta|poupanca|devedor|credor|restante|pendente|liquido|bruto|rotativo|parcelado|a\s+vencer|futuro|consolidado|aplicado|resgatavel|medio)\b/i.test(
        norm
      ) ||
      /\bsaldo\b.*\b(?:do\s+dia|anterior|disponivel|bloqueado|final|atual|inicial)\b/i.test(norm)
    ) {
      return true;
    }

    // Statement / invoice totals & limit summaries (never individual cashflows)
    if (
      /^(?:total|subtotal)\s+(?:de\s+|da\s+|das\s+|dos\s+|do\s+)?(?:entradas|saidas|creditos|debitos|lancamentos|movimentacoes|movimentacao|gastos|compras|despesas|receitas|fatura|geral|mes|periodo|em\s+dolar|no\s+exterior)\b/i.test(
        norm
      ) ||
      /^(?:entradas|saidas)(?:\s+(?:no|do)\s+dia)?\s*(?:[+-]|r\$|\d|$)/i.test(norm) ||
      /^rendimento\s+(?:liquido|bruto)(?:\s+(?:no|do)\s+periodo)?\s*(?:[+-]|r\$|\d|$)/i.test(norm) ||
      /\b(?:total\s+(?:da|desta|sua)\s+fatura|valor\s+(?:total\s+)?da\s+fatura|valor\s+minimo|pagamento\s+minimo|resumo\s+(?:da\s+fatura|financeiro|dos\s+gastos|do\s+mes)|fatura\s+(?:anterior|atual|fechada|em\s+aberto)|limite\s+(?:total|disponivel|utilizado|de\s+credito|para\s+saque|rotativo|emergencial|cheque\s+especial)|melhor\s+dia\s+de\s+compra|data\s+(?:de\s+)?vencimento|vencimento\s+da\s+fatura|cet\s+(?:mensal|anual)|encargos\s+maximos|encargos\s+rotativos|juros\s+do\s+rotativo|opcoes\s+de\s+parcelamento|simule\s+o\s+parcelamento|parcelamento\s+da\s+fatura|lancamentos\s+futuros|compras\s+futuras|parcelas\s+a\s+vencer|proximas\s+faturas|total\s+de\s+compras\s+parceladas|total\s+de\s+despesas\s+no\s+exterior)\b/i.test(
        norm
      )
    ) {
      return true;
    }
  }

  return false;
}

interface SanitizedLine {
  text: string;
  hadPersonalIdentityOrCpf: boolean;
}

const PERSONAL_CPF_OR_BANK_ACCT_HINT_REGEX =
  /[\*•·●xX]{3}\.\d{3}\.\d{3}[-\/][\*•·●xX]{2}|\b\d{3}\.[\*•·●xX]{3}\.[\*•·●xX]{3}[-\/]\d{2}\b|\b\d{3}\.\d{3}\.[\*•·●xX]{3}[-\/][\*•·●xX]{2}\b|\b\d{3}\.\d{3}\.\d{3}[-\/]\d{2}\b|\b(?:cpf|ag[êe]?ncia|ag\.?|conta(?:\s+corrente|\s+poupan[çc]a)?)\b/i;

/**
 * Removes sensitive metadata/header lines and strips inline PII from remaining lines.
 */
function preprocessAndSanitizeLines(
  rawText: string,
  redaction: RedactionSummary,
  extraHolderName?: string
): SanitizedLine[] {
  const rawLines = rawText
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const cleanLines: SanitizedLine[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const isTxRow = lineContainsDateAndAmount(trimmed);
    if (!isTxRow && METADATA_HEADER_LINE_PATTERN.test(trimmed)) {
      const tempRedaction = emptyRedaction();
      redactInlinePII(trimmed, tempRedaction, extraHolderName);
      if (tempRedaction.totalRemoved === 0) {
        if (/cpf|cnpj/i.test(trimmed)) redaction.cpfCnpjCount += 1;
        else if (/ag[êe]?ncia|conta|banco|ispb|iban|swift/i.test(trimmed)) redaction.bankDataCount += 1;
        else if (/cart[ãa]o|validade/i.test(trimmed)) redaction.cardDataCount += 1;
        else redaction.personalIdentityCount += 1;
        redaction.totalRemoved += 1;
      } else {
        redaction.cpfCnpjCount += tempRedaction.cpfCnpjCount;
        redaction.bankDataCount += tempRedaction.bankDataCount;
        redaction.cardDataCount += tempRedaction.cardDataCount;
        redaction.personalIdentityCount += tempRedaction.personalIdentityCount;
        redaction.totalRemoved += tempRedaction.totalRemoved;
      }
      redaction.removedLineCount += 1;
      continue;
    }

    const beforeIdentity = redaction.personalIdentityCount;
    const beforeBank = redaction.bankDataCount;
    const beforeCpf = redaction.cpfCnpjCount;
    const sanitized = redactInlinePII(trimmed, redaction, extraHolderName);

    const hadPersonalIdentityOrCpf =
      redaction.personalIdentityCount > beforeIdentity ||
      ((redaction.cpfCnpjCount > beforeCpf || redaction.bankDataCount > beforeBank) &&
        PERSONAL_CPF_OR_BANK_ACCT_HINT_REGEX.test(trimmed));

    if (sanitized) {
      cleanLines.push({ text: sanitized, hadPersonalIdentityOrCpf });
    }
  }

  return cleanLines;
}

const PT_MONTH_MAP: Record<string, string> = {
  jan: '01',
  janeiro: '01',
  fev: '02',
  fevereiro: '02',
  mar: '03',
  marco: '03',
  abr: '04',
  abril: '04',
  mai: '05',
  maio: '05',
  jun: '06',
  junho: '06',
  jul: '07',
  julho: '07',
  ago: '08',
  agosto: '08',
  set: '09',
  setembro: '09',
  out: '10',
  outubro: '10',
  nov: '11',
  novembro: '11',
  dez: '12',
  dezembro: '12',
};

export function parseFlexibleDate(raw: string, fallbackYear?: number): string | null {
  // Strip trailing timestamps/timezones (e.g. "10/11/2026 14:32:05", "2026-11-10T14:32:00Z", "10/11/2026 às 14:32")
  const s = raw
    .trim()
    .replace(/(?:T|\s+(?:[àa]s\s+)?)\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/i, '')
    .trim();
  const currentYear = fallbackYear ?? Number.parseInt(getTodayDateStr().slice(0, 4), 10);

  const isValidCalendarDate = (yearNum: number, monthNum: number, dayNum: number): boolean => {
    if (
      !Number.isInteger(yearNum) ||
      !Number.isInteger(monthNum) ||
      !Number.isInteger(dayNum) ||
      yearNum < 1900 ||
      yearNum > 2100 ||
      monthNum < 1 ||
      monthNum > 12 ||
      dayNum < 1
    ) {
      return false;
    }
    const maxDay = new Date(yearNum, monthNum, 0).getDate();
    return dayNum <= maxDay;
  };

  // YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const yNum = Number(isoMatch[1]);
    const mNum = Number(isoMatch[2]);
    const dNum = Number(isoMatch[3]);
    if (isValidCalendarDate(yNum, mNum, dNum)) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    return null;
  }

  // OFX YYYYMMDD...
  const ofxMatch = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofxMatch) {
    const yNum = Number(ofxMatch[1]);
    const mNum = Number(ofxMatch[2]);
    const dNum = Number(ofxMatch[3]);
    if (isValidCalendarDate(yNum, mNum, dNum)) {
      return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;
    }
    return null;
  }

  // DD/MM/YYYY, DD-MM-YYYY, or DD.MM.YYYY
  const brFull = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (brFull) {
    const day = brFull[1].padStart(2, '0');
    const month = brFull[2].padStart(2, '0');
    let year = brFull[3];
    if (year.length === 2) {
      year = `20${year}`;
    }
    const yNum = Number(year);
    const mNum = Number(month);
    const dNum = Number(day);
    if (isValidCalendarDate(yNum, mNum, dNum)) {
      return `${year}-${month}-${day}`;
    }
  }

  // DD/MM (common in credit card PDFs)
  const brShort = s.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (brShort) {
    const day = brShort[1].padStart(2, '0');
    const month = brShort[2].padStart(2, '0');
    const mNum = Number(month);
    const dNum = Number(day);
    if (isValidCalendarDate(currentYear, mNum, dNum)) {
      return `${currentYear}-${month}-${day}`;
    }
  }

  // "15 NOV", "15 de NOV", "15 NOV 2025", "15/NOV/2025", "15-NOV-2025", "15 de novembro de 2025"
  const textMonth = s.match(
    new RegExp(
      `^(\\d{1,2})(?:\\s+(?:de\\s+)?|[\\/\\-])(${PT_MONTH_TOKEN_SRC})(?:(?:\\s+(?:de\\s+)?|[\\/\\-])(\\d{4}))?$`,
      'i'
    )
  );
  if (textMonth) {
    const dayNum = Number(textMonth[1]);
    const monthKey = textMonth[2]
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const month = PT_MONTH_MAP[monthKey];
    const year = textMonth[3] || String(currentYear);
    if (month && isValidCalendarDate(Number(year), Number(month), dayNum)) {
      const day = textMonth[1].padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  }

  return null;
}

export function parseSignedAmountWithConfidence(
  raw: string
): { signedCents: number; confidence: SignConfidence } | null {
  let s = raw.replace(/[\u2212\u2013\u2014]/g, '-').trim();
  if (!s) return null;

  let confidence: SignConfidence = 'unsigned';
  let negative = false;

  // Handle surrounding parentheses: "(150,00)" or "(R$ 150,00)"
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    confidence = 'explicit_negative';
    s = s.slice(1, -1).trim();
  }

  // Strip currency codes so signs like "R$ -150,00" or "- R$ 150,00" or "R$ (150,00)" work cleanly
  const noCurrency = s.replace(/R\$|BRL/gi, '').trim();
  if (noCurrency.startsWith('(') && noCurrency.endsWith(')')) {
    negative = true;
    confidence = 'explicit_negative';
  }

  if (
    /(?:^|[\s\d.,)])D$/i.test(noCurrency) ||
    /\(-\)\s*$/.test(noCurrency) ||
    /^-\s*/.test(noCurrency) ||
    /-\s*$/.test(noCurrency)
  ) {
    negative = true;
    confidence = 'explicit_negative';
  } else if (
    /(?:^|[\s\d.,)])C$/i.test(noCurrency) ||
    /\(\+\)\s*$/.test(noCurrency) ||
    /^\+\s*/.test(noCurrency) ||
    /\+\s*$/.test(noCurrency)
  ) {
    negative = false;
    confidence = 'explicit_positive';
  }

  const cleaned = noCurrency.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number.parseFloat(normalized);
  if (!Number.isFinite(num) || num === 0) return null;
  const cents = Math.round(Math.abs(num) * 100);
  if (cents <= 0) return null;

  return {
    signedCents: negative ? -cents : cents,
    confidence,
  };
}

export function parseSignedAmountCents(raw: string): number | null {
  const parsed = parseSignedAmountWithConfidence(raw);
  return parsed ? parsed.signedCents : null;
}

function parseSignedBalanceCentsAllowZero(raw: string): number | null {
  let s = raw.replace(/[\u2212\u2013\u2014]/g, '-').trim();
  if (!s) return null;

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  const noCurrency = s.replace(/R\$|BRL/gi, '').trim();
  if (!noCurrency) return null;
  if (noCurrency.startsWith('(') && noCurrency.endsWith(')')) {
    negative = true;
  }

  if (
    /(?:^|[\s\d.,)])D$/i.test(noCurrency) ||
    /\(-\)\s*$/.test(noCurrency) ||
    /^-\s*/.test(noCurrency) ||
    /-\s*$/.test(noCurrency)
  ) {
    negative = true;
  }

  const cleaned = noCurrency.replace(/[^\d.,]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;

  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number.parseFloat(normalized);
  if (!Number.isFinite(num)) return null;
  const cents = Math.round(Math.abs(num) * 100);
  if (cents === 0) return 0;
  return negative ? -cents : cents;
}

function pickLatestClosingBalanceCents(
  samples: Array<{ date: string; balanceCents: number }>
): number | null {
  if (samples.length === 0) return null;
  const isDescending = samples[0].date > samples[samples.length - 1].date;
  let best = samples[0];
  for (let i = 1; i < samples.length; i++) {
    const s = samples[i];
    if (s.date > best.date || (!isDescending && s.date === best.date)) {
      best = s;
    }
  }
  return best.balanceCents;
}

const KEYWORD_CATEGORY_MAP: Array<{ keywords: string[]; categoryHints: string[] }> = [
  {
    keywords: [
      'ifood',
      'rappi',
      'restaurante',
      'lanchonete',
      'padaria',
      'supermercado',
      'mercado',
      'atacad',
      'carrefour',
      'assai',
      'extra',
      'pao de acucar',
      'cafe',
      'burger',
      'pizza',
    ],
    categoryHints: ['alimenta'],
  },
  {
    keywords: [
      'uber',
      '99',
      'posto',
      'combustivel',
      'gasolina',
      'etanol',
      'estacionamento',
      'pedagio',
      'sem parar',
      'veloe',
      'onibus',
      'metro',
      'passagem',
    ],
    categoryHints: ['transporte'],
  },
  {
    keywords: [
      'aluguel',
      'condominio',
      'energia',
      'cemig',
      'enel',
      'light',
      'copel',
      'sabesp',
      'agua',
      'gas',
      'internet',
      'vivo',
      'claro',
      'tim',
      'iptu',
    ],
    categoryHints: ['moradia'],
  },
  {
    keywords: [
      'farmacia',
      'drogaria',
      'raia',
      'drogasil',
      'pague menos',
      'hospital',
      'clinica',
      'medico',
      'dentista',
      'exame',
      'unimed',
      'plano de saude',
    ],
    categoryHints: ['saude', 'saúde'],
  },
  {
    keywords: [
      'netflix',
      'spotify',
      'amazon prime',
      'disney',
      'youtube',
      'icloud',
      'google one',
      'chatgpt',
      'adobe',
      'assinatura',
      'globoplay',
    ],
    categoryHints: ['assinatura'],
  },
  {
    keywords: ['escola', 'faculdade', 'curso', 'udemy', 'alura', 'livraria', 'papelaria', 'mensalidade'],
    categoryHints: ['educa'],
  },
  {
    keywords: ['cinema', 'ingresso', 'show', 'teatro', 'steam', 'playstation', 'xbox', 'viagem', 'hotel', 'airbnb'],
    categoryHints: ['lazer'],
  },
  {
    keywords: ['salario', 'salário', 'folha', 'pagamento salario', 'pro-labore', 'remuneracao'],
    categoryHints: ['salário', 'salario'],
  },
  {
    keywords: ['rendimento', 'dividendo', 'juros', 'cdb', 'tesouro', 'fii', 'resgate'],
    categoryHints: ['rendimento'],
  },
  {
    keywords: ['freelance', 'nota fiscal', 'honorarios', 'consultoria', 'servico prestado'],
    categoryHints: ['freelance'],
  },
];

export function suggestCategoryId(
  description: string,
  type: TransactionType,
  categories: Category[]
): string {
  const valid = categories.filter((c) => c.type === type);
  if (valid.length === 0) return categories[0]?.id || '';

  const normalizedDesc = normalizeForMatch(description);

  for (const rule of KEYWORD_CATEGORY_MAP) {
    if (rule.keywords.some((kw) => normalizedDesc.includes(kw))) {
      const matchedCat = valid.find((c) => {
        const catNorm = normalizeForMatch(c.name);
        return rule.categoryHints.some((hint) => catNorm.includes(hint));
      });
      if (matchedCat) return matchedCat.id;
    }
  }

  const fallback = valid.find(
    (c) =>
      c.name.toLowerCase().includes('outro') ||
      c.name.toLowerCase().includes('compra')
  );
  return fallback?.id ?? valid[0].id;
}

const STRONG_REFUND_INCOME_PHRASES = [
  'estorno',
  'reembolso',
  'devolucao',
  'restituicao',
  'cashback',
];

const STRONG_INCOME_PHRASES = [
  'pix recebido',
  'recebimento pix',
  'pix cred',
  'credito pix',
  'pix de ',
  'ted receb',
  'doc receb',
  'transferencia receb',
  'transf receb',
  'transf de ',
  'valor adicionado',
  'resgatado',
  'salario',
  'folha pagamento',
  'pro-labore',
  'pro labore',
  'remuneracao',
  'ferias',
  'decimo terceiro',
  '13o',
  'deposito',
  'credito em conta',
  'credito salarial',
  'rendimento',
  'dividendo',
  'jcp',
  'resgate',
  'cashback',
  'reembolso',
  'estorno',
  'devolucao',
  'restituicao',
  'recebimento',
  'recebido',
  'honorarios',
  'comissao',
  'aluguel recebido',
  'bonificacao',
  'venda ',
];

const STRONG_EXPENSE_PHRASES = [
  'pix enviado',
  'envio pix',
  'pix transf',
  'transf pix',
  'pix para',
  'pagamento pix',
  'pix qr',
  'compra',
  'debito',
  'deb ',
  'deb.',
  'cartao',
  'pagamento',
  'pagto',
  'pgto',
  'fatura',
  'boleto',
  'titulo',
  'convenio',
  'darf',
  'gps',
  'ipva',
  'iptu',
  'guia ',
  'ted env',
  'doc env',
  'transferencia env',
  'transf env',
  'transf para',
  'dinheiro guardado',
  'guardar dinheiro',
  'caixinha',
  'saque',
  'retirada',
  'caixa 24',
  'banco24',
  'tarifa',
  'taxa ',
  'anuidade',
  'iof',
  'juros',
  'multa',
  'encargo',
  'pacote de serv',
  'cesta de serv',
  'manutencao',
  'deb aut',
  'debito auto',
  'aplicacao',
  'aporte',
  'recarga',
  'aluguel',
  'condominio',
  'energia',
  'agua ',
  'internet',
  'telefone',
  'uber',
  '99',
  'ifood',
  'rappi',
  'supermercado',
  'mercado',
  'farmacia',
  'drogaria',
  'posto ',
  'combustivel',
  'restaurante',
  'padaria',
  'lanchonete',
  'netflix',
  'spotify',
  'amazon',
  'assinatura',
  'mensalidade',
  'escola',
  'faculdade',
  'plano de saude',
  'hospital',
  'clinica',
  'shopee',
  'mercado livre',
];

function isCardCreditOrPaymentDescription(normalizedDesc: string): boolean {
  return (
    normalizedDesc.includes('pagamento de fatura') ||
    normalizedDesc.includes('pagamento fatura') ||
    normalizedDesc.includes('pagamento efetuado') ||
    normalizedDesc.includes('pgto fatura') ||
    normalizedDesc.includes('pagamento recebido') ||
    normalizedDesc.includes('credito fatura') ||
    normalizedDesc.includes('credito em fatura') ||
    normalizedDesc.includes('estorno') ||
    normalizedDesc.includes('devolucao') ||
    normalizedDesc.includes('reembolso') ||
    normalizedDesc.includes('desconto na fatura') ||
    normalizedDesc.includes('abatimento')
  );
}

function classifyDrafts(
  drafts: DraftCandidate[],
  mode: StatementImportMode,
  categories: Category[],
  batchId: string
): ImportedTransactionCandidate[] {
  const hasExplicitNegativeInBank = drafts.some(
    (d) => d.signConfidence === 'explicit_negative'
  );

  // In credit card mode, infer whether purchases are positive or negative using non-payment/refund rows
  const purchaseSignDrafts = drafts.filter(
    (d) => !isCardCreditOrPaymentDescription(normalizeForMatch(d.description))
  );
  const positiveCardCount = purchaseSignDrafts.filter((d) => d.signedCents > 0).length;
  const negativeCardCount = purchaseSignDrafts.filter((d) => d.signedCents < 0).length;
  const creditCardHasMixedSigns = positiveCardCount > 0 && negativeCardCount > 0;
  const creditCardPurchasesArePositive = positiveCardCount >= negativeCardCount;

  return drafts.map((draft, index) => {
    const cleanDesc = (draft.description || 'Lançamento importado').slice(0, 120).trim();
    const normDesc = normalizeForMatch(cleanDesc);

    let type: TransactionType;
    let isCardPaymentLine = false;

    if (mode === 'credit_card') {
      const descIsPaymentOrRefund = isCardCreditOrPaymentDescription(normDesc);
      const signIndicatesRefund =
        creditCardHasMixedSigns &&
        ((creditCardPurchasesArePositive && draft.signConfidence === 'explicit_negative') ||
          (!creditCardPurchasesArePositive && draft.signConfidence === 'explicit_positive'));

      if (descIsPaymentOrRefund || signIndicatesRefund) {
        type = 'income';
        isCardPaymentLine = true;
      } else {
        type = 'expense';
      }
    } else {
      // Bank statement mode: distinguish money in (income) vs money out (expense)
      if (draft.signConfidence === 'explicit_negative') {
        type = 'expense';
      } else if (draft.signConfidence === 'explicit_positive') {
        type = 'income';
      } else {
        // Unsigned number in bank statement
        const matchesRefund = STRONG_REFUND_INCOME_PHRASES.some((kw) => normDesc.includes(kw));
        const matchesIncome = STRONG_INCOME_PHRASES.some((kw) => normDesc.includes(kw));
        const matchesExpense = STRONG_EXPENSE_PHRASES.some((kw) => normDesc.includes(kw));

        if (matchesRefund) {
          type = 'income';
        } else if (hasExplicitNegativeInBank) {
          // Bank format marks debits with '-' or 'D', so unsigned rows are normally credits—
          // unless the description explicitly states an outflow action (in case a '-' was lost during PDF copy).
          if (matchesExpense && !matchesIncome) {
            type = 'expense';
          } else {
            type = 'income';
          }
        } else {
          // Entire document has unsigned positive numbers: classify strictly by description keywords.
          // Default ambiguous rows to 'expense' rather than inflating 'Receitas'.
          if (matchesIncome && !matchesExpense) {
            type = 'income';
          } else {
            type = 'expense';
          }
        }
      }
    }

    const isPendingEntry =
      mode === 'bank_statement' &&
      (draft.date > getTodayDateStr() ||
        /\b(agendad[oa]|agendamento|programad[oa]|a\s+receber|pendente|previst[oa]|previsao|a\s+compensar|a\s+liberar|lancamento\s+futuro|credito\s+futuro|recebimento\s+futuro)\b/.test(
          normDesc
        ));

    return {
      tempId: `${batchId}_${index}_${draft.date}_${Math.abs(draft.signedCents)}`,
      selected: !isCardPaymentLine,
      date: draft.date,
      description: cleanDesc,
      amountCents: Math.abs(draft.signedCents),
      type,
      categoryId: suggestCategoryId(cleanDesc, type, categories),
      status: isPendingEntry ? 'pending' : 'paid',
      notes: mode === 'credit_card' ? 'Importado de fatura' : 'Importado de extrato',
      isPossibleDuplicate: false,
      isCreditCardPaymentLine: isCardPaymentLine,
    };
  });
}

const OFX_DEBIT_TYPES = new Set([
  'DEBIT',
  'PAYMENT',
  'POS',
  'ATM',
  'FEE',
  'SRVCHG',
  'CHECK',
  'DIRECTDEBIT',
  'REPEATPMT',
]);

const OFX_CREDIT_TYPES = new Set(['CREDIT', 'DEP', 'DIRECTDEP', 'DIV', 'INT']);

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function parseOFXDrafts(
  rawText: string,
  redaction: RedactionSummary,
  extraHolderName?: string
): {
  drafts: DraftCandidate[];
  ignoredBalanceLineCount: number;
  detectedClosingBalanceCents: number | null;
} {
  const sensitiveTagPattern =
    /<(BANKID|BRANCHID|ACCTID|CARDID|USERID|FID|ORG|ROUTINGNUM|SSN|TAXID)>[^<\n\r]*(?:<\/\1>)?/gi;
  const sanitizedOfx = rawText.replace(sensitiveTagPattern, () => {
    redaction.bankDataCount += 1;
    redaction.totalRemoved += 1;
    return '';
  });

  let detectedClosingBalanceCents: number | null = null;
  const balMatch =
    sanitizedOfx.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]+)/i) ||
    sanitizedOfx.match(/<AVAILBAL>[\s\S]*?<BALAMT>([^<\r\n]+)/i);
  if (balMatch) {
    detectedClosingBalanceCents = parseSignedBalanceCentsAllowZero(balMatch[1]);
  }

  const blocks = sanitizedOfx.split(/<STMTTRN>/i).slice(1);
  const drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;

  blocks.forEach((block) => {
    const getTag = (tag: string): string => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return m ? decodeXmlEntities(m[1].trim()) : '';
    };

    const dtRaw = getTag('DTPOSTED');
    const amtRaw = getTag('TRNAMT');
    const memo = getTag('MEMO');
    const name = getTag('NAME');
    const trnType = getTag('TRNTYPE').toUpperCase();

    const date = parseFlexibleDate(dtRaw);
    const parsedAmt = parseSignedAmountWithConfidence(amtRaw);
    if (!date || !parsedAmt) return;

    let signedCents = parsedAmt.signedCents;
    let confidence: SignConfidence =
      parsedAmt.confidence !== 'unsigned'
        ? parsedAmt.confidence
        : signedCents < 0
          ? 'explicit_negative'
          : 'explicit_positive';

    if (OFX_DEBIT_TYPES.has(trnType)) {
      signedCents = -Math.abs(signedCents);
      confidence = 'explicit_negative';
    } else if (OFX_CREDIT_TYPES.has(trnType) && signedCents > 0) {
      confidence = 'explicit_positive';
    }

    let rawDesc = '';
    if (name && memo) {
      const nNorm = normalizeForMatch(name);
      const mNorm = normalizeForMatch(memo);
      if (nNorm === mNorm || mNorm.includes(nNorm)) rawDesc = memo;
      else if (nNorm.includes(mNorm)) rawDesc = name;
      else rawDesc = `${name} - ${memo}`;
    } else {
      rawDesc = name || memo || 'Movimentação OFX';
    }
    const cleanDesc = redactInlinePII(rawDesc, redaction, extraHolderName);

    if (isNonMovementBalanceOrSummaryLine(cleanDesc)) {
      ignoredBalanceLineCount += 1;
      return;
    }

    drafts.push({
      date,
      description: cleanDesc,
      signedCents,
      signConfidence: confidence,
    });
  });

  return { drafts, ignoredBalanceLineCount, detectedClosingBalanceCents };
}

function splitDelimitedRow(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectCSVDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 25).join('\n');
  const semiCount = (sample.match(/;/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  // Ignore decimal commas like 150,00 when measuring CSV comma delimiters
  const commaCount = (sample.replace(/\d,\d{2}\b/g, ' ').match(/,/g) || []).length;
  if (semiCount >= commaCount && semiCount >= tabCount && semiCount > 0) return ';';
  if (tabCount >= commaCount && tabCount > 0) return '\t';
  return ',';
}

const SENSITIVE_CSV_COLUMN_PATTERN =
  /^(?:nome(?:\s+no\s+cart[ãa]o|\s+completo)?|portador|titular|correntista|final(?:\s+do\s+cart[ãa]o)?|n[úu]mero\s+do\s+cart[ãa]o|cpf(?:\/cnpj)?|cnpj|ag[êe]?ncia|conta(?:\s+corrente|\s+poupan[çc]a)?|identificador|id|parcela)$/i;

function parseCSVDrafts(cleanLines: string[]): {
  drafts: DraftCandidate[];
  ignoredBalanceLineCount: number;
  detectedClosingBalanceCents: number | null;
} {
  if (cleanLines.length === 0) {
    return { drafts: [], ignoredBalanceLineCount: 0, detectedClosingBalanceCents: null };
  }
  const delimiter = detectCSVDelimiter(cleanLines);

  let headerIdx = -1;
  let dateCol = -1;
  let descCols: number[] = [];
  let amountCol = -1;
  let creditCol = -1;
  let debitCol = -1;
  let typeCol = -1;
  const balanceCols = new Set<number>();
  const sensitiveCols = new Set<number>();

  for (let i = 0; i < Math.min(30, cleanLines.length); i++) {
    const rawCols = splitDelimitedRow(cleanLines[i], delimiter);
    if (rawCols.length < 2) continue;
    const cols = rawCols.map((c) => normalizeForMatch(c));

    let dIdx = cols.findIndex(
      (c) =>
        /^(data|date|dt\.?|data\s+lancamento|data\s+movimento|data\s+compra|data\/hora)$/.test(c) ||
        c.includes('data') ||
        c.startsWith('dt.')
    );
    if (dIdx === -1) {
      dIdx = cols.findIndex((c) => /^(dia|vencimento|lancamento)$/.test(c));
    }

    const curBalCols = new Set<number>();
    cols.forEach((c, idx) => {
      if (/(saldo|balance)/.test(c)) curBalCols.add(idx);
    });

    const credIdx = cols.findIndex(
      (c, idx) => !curBalCols.has(idx) && /(credito|entrada|receita|credit|inflow)/.test(c)
    );
    const debIdx = cols.findIndex(
      (c, idx) => !curBalCols.has(idx) && /(debito|saida|despesa|debit|outflow)/.test(c)
    );
    const vIdx = cols.findIndex(
      (c, idx) => !curBalCols.has(idx) && /(valor|amount|quantia|montante|preco|total)/.test(c)
    );
    const typIdx = cols.findIndex((c) =>
      /^(tipo|type|d\/c|dc|natureza|operacao|movimento|movimentacao|sentido)$/.test(c)
    );

    const curSensitive = new Set<number>();
    rawCols.forEach((rawC, idx) => {
      if (SENSITIVE_CSV_COLUMN_PATTERN.test(rawC.trim())) {
        curSensitive.add(idx);
      }
    });

    const matchedDescCols = cols
      .map((c, idx) => ({ c, idx }))
      .filter(
        ({ c, idx }) =>
          idx !== dIdx &&
          idx !== vIdx &&
          idx !== credIdx &&
          idx !== debIdx &&
          idx !== typIdx &&
          !curBalCols.has(idx) &&
          !curSensitive.has(idx) &&
          /(descri|historic|estabelecimento|title|titulo|memo|nome|lancamento|detalhe)/.test(c)
      )
      .map((x) => x.idx);

    if (dIdx !== -1 && (vIdx !== -1 || credIdx !== -1 || debIdx !== -1)) {
      headerIdx = i;
      dateCol = dIdx;
      amountCol = vIdx;
      creditCol = credIdx;
      debitCol = debIdx;
      descCols = matchedDescCols;
      typeCol = typIdx;
      curBalCols.forEach((b) => balanceCols.add(b));
      curSensitive.forEach((s) => sensitiveCols.add(s));
      break;
    }
  }

  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  const drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;
  let explicitClosingBalanceCents: number | null = null;
  const datedBalanceSamples: Array<{ date: string; balanceCents: number }> = [];

  for (let i = startRow; i < cleanLines.length; i++) {
    const cols = splitDelimitedRow(cleanLines[i], delimiter);
    if (cols.length < 2) continue;

    let date: string | null = null;
    let signedCents: number | null = null;
    let signConfidence: SignConfidence = 'unsigned';
    let desc = '';

    if (headerIdx >= 0) {
      date = parseFlexibleDate(cols[dateCol] ?? '');

      if (creditCol >= 0 || debitCol >= 0) {
        const debParsed = debitCol >= 0 ? parseSignedAmountWithConfidence(cols[debitCol] ?? '') : null;
        const credParsed = creditCol >= 0 ? parseSignedAmountWithConfidence(cols[creditCol] ?? '') : null;

        if (debParsed && (!credParsed || Math.abs(debParsed.signedCents) > 0)) {
          signedCents = -Math.abs(debParsed.signedCents);
          signConfidence = 'explicit_negative';
        } else if (credParsed) {
          signedCents = Math.abs(credParsed.signedCents);
          signConfidence = 'explicit_positive';
        }
      }

      if (signedCents === null && amountCol >= 0) {
        const amtParsed = parseSignedAmountWithConfidence(cols[amountCol] ?? '');
        if (amtParsed) {
          signedCents = amtParsed.signedCents;
          signConfidence = amtParsed.confidence;
        }
      }

      if (typeCol >= 0 && signedCents !== null) {
        const tVal = normalizeForMatch(cols[typeCol] ?? '');
        if (
          tVal === 'd' ||
          tVal === '-' ||
          tVal.startsWith('deb') ||
          tVal.includes('desp') ||
          tVal.includes('said') ||
          tVal.includes('pag') ||
          tVal.includes('compra') ||
          tVal.includes('retir')
        ) {
          signedCents = -Math.abs(signedCents);
          signConfidence = 'explicit_negative';
        } else if (
          tVal === 'c' ||
          tVal === '+' ||
          tVal.startsWith('cred') ||
          tVal.includes('receit') ||
          tVal.includes('entr') ||
          tVal.includes('depos')
        ) {
          signedCents = Math.abs(signedCents);
          signConfidence = 'explicit_positive';
        }
      }

      if (descCols.length > 0) {
        const parts: string[] = [];
        for (const idx of descCols) {
          const val = (cols[idx] ?? '').trim();
          if (!val) continue;
          const valNorm = normalizeForMatch(val);
          if (!parts.some((p) => normalizeForMatch(p) === valNorm)) {
            parts.push(val);
          }
        }
        desc = parts.join(' - ');
      } else {
        desc = cols
          .filter(
            (_, idx) =>
              idx !== dateCol &&
              idx !== amountCol &&
              idx !== creditCol &&
              idx !== debitCol &&
              idx !== typeCol &&
              !balanceCols.has(idx) &&
              !sensitiveCols.has(idx)
          )
          .join(' ')
          .trim();
      }
    } else {
      let foundDateIdx = -1;
      let foundAmtIdx = -1;
      let foundTypeIdx = -1;

      for (let c = 0; c < cols.length; c++) {
        if (foundDateIdx === -1) {
          const d = parseFlexibleDate(cols[c]);
          if (d) {
            date = d;
            foundDateIdx = c;
            continue;
          }
        }
        if (foundAmtIdx === -1) {
          const a = parseSignedAmountWithConfidence(cols[c]);
          if (a !== null) {
            signedCents = a.signedCents;
            signConfidence = a.confidence;
            foundAmtIdx = c;
            continue;
          }
        }
        if (foundTypeIdx === -1) {
          const tVal = normalizeForMatch(cols[c]);
          if (tVal === 'd' || tVal === 'c' || tVal === 'debito' || tVal === 'credito') {
            foundTypeIdx = c;
          }
        }
      }

      if (foundTypeIdx !== -1 && signedCents !== null) {
        const tVal = normalizeForMatch(cols[foundTypeIdx]);
        if (tVal === 'd' || tVal === 'debito') {
          signedCents = -Math.abs(signedCents);
          signConfidence = 'explicit_negative';
        } else if (tVal === 'c' || tVal === 'credito') {
          signedCents = Math.abs(signedCents);
          signConfidence = 'explicit_positive';
        }
      }

      desc = cols
        .filter(
          (_, idx) =>
            idx !== foundDateIdx &&
            idx !== foundAmtIdx &&
            idx !== foundTypeIdx
        )
        .join(' ')
        .trim();
    }

    let rowBalanceCents: number | null = null;
    if (balanceCols.size > 0) {
      for (const bIdx of balanceCols) {
        const parsedBal = parseSignedBalanceCentsAllowZero(cols[bIdx] ?? '');
        if (parsedBal !== null) {
          rowBalanceCents = parsedBal;
        }
      }
    }

    if (isNonMovementBalanceOrSummaryLine(desc, cleanLines[i])) {
      ignoredBalanceLineCount += 1;
      const normRow = normalizeForMatch(`${desc} ${cleanLines[i]}`);
      const isOpeningOrBlocked =
        /\b(?:saldo\s+(?:inicial|anterior|de\s+abertura|bloqueado|devedor|rotativo|parcelado|a\s+vencer|futuro)|limite)\b/i.test(
          normRow
        );
      if (!isOpeningOrBlocked) {
        const balVal =
          rowBalanceCents ??
          parseSignedBalanceCentsAllowZero(
            (amountCol >= 0 ? cols[amountCol] : '') || cols[cols.length - 1] || ''
          );
        if (balVal !== null) {
          if (/\bsaldo\s+(?:final(?:\s+do\s+periodo)?|atual|disponivel|em\s+conta|consolidado)\b/i.test(normRow)) {
            explicitClosingBalanceCents = balVal;
          } else if (date && /\bsaldo\s+(?:do\s+)?dia\b/i.test(normRow)) {
            datedBalanceSamples.push({ date, balanceCents: balVal });
          }
        }
      }
      continue;
    }

    if (!date || signedCents === null) continue;
    if (rowBalanceCents !== null) {
      datedBalanceSamples.push({ date, balanceCents: rowBalanceCents });
    }
    drafts.push({ date, description: desc, signedCents, signConfidence });
  }

  const detectedClosingBalanceCents =
    explicitClosingBalanceCents ?? pickLatestClosingBalanceCents(datedBalanceSamples);

  return { drafts, ignoredBalanceLineCount, detectedClosingBalanceCents };
}

const DATE_TOKEN_SRC =
  `\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[\\/\\-]\\d{1,2}(?:[\\/\\-]\\d{2,4})?|\\d{1,2}\\.\\d{1,2}\\.\\d{4}|\\d{1,2}(?:\\s+(?:de\\s+)?|[\\/\\-])${PT_MONTH_TOKEN_SRC}(?:(?:\\s+(?:de\\s+)?|[\\/\\-])\\d{4})?`;

const AMOUNT_TOKEN_SRC =
  '(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?(?:R\\$\\s*)?(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?\\(?\\d[\\d.]*,\\d{2}\\)?(?:\\s*(?:[DC]\\b|\\([+-]\\)|[+-]))?(?!\\s*%)|(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?(?:R\\$\\s*)?(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?\\(?\\d[\\d,]*\\.\\d{2}\\)?(?:\\s*(?:[DC]\\b|\\([+-]\\)|[+-]))?(?!\\s*%)';

const STANDALONE_AMOUNT_REGEX = new RegExp(`^\\s*(${AMOUNT_TOKEN_SRC})\\s*$`, 'i');
const LEADING_DATE_EXTRACT_REGEX = new RegExp(
  `^\\s*(${DATE_TOKEN_SRC})(?:\\s*[|•]\\s*|\\s+[–—]\\s+|\\s+-\\s+(?!(?:R\\$\\s*)?\\d)|\\s+|$)(.*)$`,
  'i'
);
const DATE_PERIOD_RANGE_REGEX = new RegExp(
  `^\\s*(?:per[íi]odo\\s*[:#-]?\\s*)?(?:${DATE_TOKEN_SRC})\\s+(?:a|at[ée]|-|–|—)\\s+(?:${DATE_TOKEN_SRC})\\b`,
  'i'
);
const NO_DATE_LINE_REGEX = new RegExp(
  `^\\s*(.+?)(?:\\s*[|•]\\s*|\\s+)(${AMOUNT_TOKEN_SRC})(?:\\s+(?:[|•]\\s*)?(${AMOUNT_TOKEN_SRC}))?\\s*$`,
  'i'
);

const METADATA_DATE_LINE_REGEX =
  /\b(?:gerado\s+em|emitido\s+em|data\s+de\s+emiss[ãa]o|impress[ãa]o\s+em|data\s+(?:de\s+)?vencimento|vencimento|fechamento|data\s+de\s+corte|nascido\s+em|nascimento)\b/i;

const STATEMENT_BOILERPLATE_LINE_REGEX =
  /^(?:p[áa]gina\s+\d+(?:\s*(?:de|\/)\s*\d+)?|valores\s+em\s+r\$|movimenta[çc][õo]es|lan[çc]amentos|hist[óo]rico\s+de\s+movimenta[çc][õo]es|extrato\s+(?:banc[áa]rio|da\s+conta|de\s+conta\s+corrente)|fatura\s+(?:do\s+cart[ãa]o|mensal))$|\b(?:ouvidoria|sac\s*[-:]?\s*0800|central\s+de\s+atendimento|tem\s+alguma\s+d[úu]vida|nu\s+pagamentos\s+s\.?a\.?)\b/i;

const FOREIGN_EXCHANGE_DETAIL_LINE_REGEX =
  /^\s*(?:USD|US\$|EUR|GBP|CAD|AUD|ARS|CLP|JPY|CHF)\s+\d|^\s*(?:cota[çc][ãa]o|taxa\s+de\s+c[âa]mbio|convers[ãa]o\s+(?:d[eo]\s+)?(?:d[óo]lar|moeda|c[âa]mbio)|valor\s+em\s+(?:d[óo]lar|usd|eur))\b/i;

const SECTION_RESET_HEADING_REGEX =
  /^(?:resumo(?:\s+(?:da\s+fatura|financeiro|do\s+per[íi]odo|dos\s+gastos|mensal))?|lan[çc]amentos\s+futuros|compras\s+futuras|pr[óo]ximas\s+faturas|encargos\s+e\s+taxas|limites\s+de\s+cr[ée]dito)$/i;

const MOVEMENT_HEADER_ONLY_REGEX =
  /^(?:transfer[êe]ncia\s+(?:recebida|enviada)(?:\s+pelo\s+pix)?|pix\s+(?:recebido|enviado)|recebimento\s+pix|envio\s+pix|compra\s+no\s+(?:d[ée]bito|cr[ée]dito)(?:\s+via\s+\w+)?|pagamento\s+(?:da\s+fatura|de\s+fatura|de\s+boleto(?:\s+efetuado)?|efetuado)|aplica[çc][ãa]o(?:\s+\w+)?|resgate(?:\s+de\s+\w+|\s+\w+)?|dinheiro\s+guardado|valor\s+adicionado(?:\s+na\s+conta)?|d[ée]bito\s+autom[áa]tico|saque)$/i;

const MOVEMENT_ROW_START_REGEX =
  /^(?:transfer[êe]ncia\s+(?:recebida|enviada)|pix\s+(?:recebido|enviado)|recebimento\s+pix|envio\s+pix|compra\s+no\s+(?:d[ée]bito|cr[ée]dito)|pagamento\s+(?:da\s+fatura|de\s+fatura|de\s+boleto|efetuado|pix)|aplica[çc][ãa]o|resgate|dinheiro\s+guardado|valor\s+adicionado|d[ée]bito\s+autom[áa]tico|saque|dep[óo]sito|ted\s+|doc\s+)/i;

const GENERIC_MOVEMENT_PREFIX_REGEX =
  /^(?:transfer[êe]ncia\s+(?:recebida|enviada)(?:\s+pelo\s+pix)?|pix\s+(?:recebido|enviado)|compra\s+no\s+(?:d[ée]bito|cr[ée]dito)|pagamento(?:\s+efetuado|\s+de\s+boleto)?)$/i;

function stripLeadingTimestamp(text: string): string {
  return text.replace(/^\s*(?:[àa]s\s+)?\d{1,2}:\d{2}(?::\d{2})?\s*(?:[|\-–—•]\s*)?/, '').trim();
}

function cleanMerchantDetailText(text: string): string {
  return text
    .replace(/\s*-\s*(?:BANCO|NU\s+PAGAMENTOS|ITA[ÚU]|BRADESCO|SANTANDER|CAIXA|INTER|C6|BTG|PICPAY|MERCADO\s+PAGO|PAGSEGURO|STONE|BANRISUL|SICOOB|SICREDI|ORIGINAL|SAFRA|XP)\b.*$/i, '')
    .replace(/\s*\(\d{3,4}\)\s*$/g, '')
    .replace(/^\s*[|\-–—•·]+\s*|\s*[|\-–—•·]+\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseFreeTextDrafts(cleanLines: SanitizedLine[]): {
  drafts: DraftCandidate[];
  ignoredBalanceLineCount: number;
  detectedClosingBalanceCents: number | null;
} {
  const drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;
  let explicitClosingBalanceCents: number | null = null;
  const datedDailyBalances: Array<{ date: string; balanceCents: number }> = [];
  const fallbackYear = Number.parseInt(getTodayDateStr().slice(0, 4), 10);

  let detectedYear = fallbackYear;
  for (const line of cleanLines.slice(0, 25)) {
    const ym = line.text.match(/\b(20[12]\d|203\d)\b/);
    if (ym) {
      detectedYear = Number.parseInt(ym[1], 10);
      break;
    }
  }

  let currentSectionDate: string | null = null;
  let pendingDescParts: Array<{ text: string; hadPersonalPII: boolean }> = [];
  let lastDraft: DraftCandidate | null = null;
  let lastDraftDate: string | null = null;

  const clearPending = () => {
    pendingDescParts = [];
  };

  for (let i = 0; i < cleanLines.length; i++) {
    const entry = cleanLines[i];
    const line = entry.text.trim();
    if (!line) continue;

    // Skip date ranges like "01 NOV 2026 a 30 NOV 2026 VALORES EM R$" without setting section date
    if (DATE_PERIOD_RANGE_REGEX.test(line)) {
      clearPending();
      lastDraft = null;
      continue;
    }

    // Skip document-level dates like "Extrato gerado em 01/12/2026"
    if (METADATA_DATE_LINE_REGEX.test(line)) {
      clearPending();
      lastDraft = null;
      continue;
    }

    const normLine = normalizeForMatch(line);

    // Reset daily section context on summary / future-bills headings
    if (SECTION_RESET_HEADING_REGEX.test(normLine)) {
      currentSectionDate = null;
      clearPending();
      lastDraft = null;
      continue;
    }

    // Skip page footers/headers/boilerplate and foreign-exchange rate detail lines
    if (STATEMENT_BOILERPLATE_LINE_REGEX.test(normLine) || FOREIGN_EXCHANGE_DETAIL_LINE_REGEX.test(line)) {
      clearPending();
      continue;
    }

    // Extract leading date if present, guarding against standalone short installment tokens like "02/06" inside a pending block
    let lineDate: string | null = null;
    let body = line;
    const isBareShortSlash = /^\d{1,2}\/\d{1,2}$/.test(line);
    const dateMatch = line.match(LEADING_DATE_EXTRACT_REGEX);
    if (dateMatch && !(isBareShortSlash && pendingDescParts.length > 0)) {
      const parsedLeadDate = parseFlexibleDate(dateMatch[1], detectedYear);
      if (parsedLeadDate) {
        lineDate = parsedLeadDate;
        currentSectionDate = parsedLeadDate;
        body = (dateMatch[2] ?? '').trim();
        clearPending();
      }
    }

    // Standalone section date header (e.g. "10 NOV 2026" or "10 NOV")
    if (lineDate && !body) {
      lastDraft = null;
      continue;
    }

    const effectiveDate = lineDate ?? currentSectionDate;
    const cleanBody = stripLeadingTimestamp(body);

    // Ignore daily/document balance & summary lines (counting those that carry monetary figures)
    if (isNonMovementBalanceOrSummaryLine(cleanBody, line)) {
      const trailingAmtMatch = line.match(new RegExp(`(${AMOUNT_TOKEN_SRC})\\s*$`, 'i'));
      if (trailingAmtMatch) {
        ignoredBalanceLineCount += 1;
        const normBal = normalizeForMatch(cleanBody || line);
        const isOpeningOrCreditLimit =
          /\b(?:saldo\s+(?:inicial|anterior|de\s+abertura|bloqueado|devedor|rotativo|parcelado|a\s+vencer|futuro)|limite)\b/i.test(
            normBal
          );
        if (!isOpeningOrCreditLimit) {
          const balVal = parseSignedBalanceCentsAllowZero(trailingAmtMatch[1]);
          if (balVal !== null) {
            if (
              /\bsaldo\s+(?:final(?:\s+do\s+periodo)?|atual|disponivel|em\s+conta|consolidado)\b/i.test(
                normBal
              )
            ) {
              explicitClosingBalanceCents = balVal;
            } else if (
              effectiveDate &&
              /\bsaldo(?:\s+(?:do\s+)?dia|\s+em\s+\d)/i.test(normBal)
            ) {
              datedDailyBalances.push({ date: effectiveDate, balanceCents: balVal });
            }
          }
        }
      }
      clearPending();
      lastDraft = null;
      continue;
    }

    // If we don't have any active date yet (e.g., top summary header before first day section), skip
    if (!effectiveDate) {
      clearPending();
      continue;
    }

    // Case 1: Line itself is a standalone monetary amount (completes a wrapped description above it)
    const standaloneAmtMatch = cleanBody.match(STANDALONE_AMOUNT_REGEX);
    if (standaloneAmtMatch) {
      const amtParsed = parseSignedAmountWithConfidence(standaloneAmtMatch[1]);
      if (amtParsed && pendingDescParts.length > 0) {
        const nonPiiDesc = pendingDescParts
          .filter((p) => !p.hadPersonalPII || MOVEMENT_HEADER_ONLY_REGEX.test(p.text))
          .map((p) => (MOVEMENT_HEADER_ONLY_REGEX.test(p.text) ? p.text : cleanMerchantDetailText(p.text)))
          .filter(Boolean)
          .join(' - ');

        const desc = nonPiiDesc || pendingDescParts[0].text;
        if (!isNonMovementBalanceOrSummaryLine(desc, line)) {
          const draft: DraftCandidate = {
            date: effectiveDate,
            description: desc,
            signedCents: amtParsed.signedCents,
            signConfidence: amtParsed.confidence,
          };
          drafts.push(draft);
          lastDraft = draft;
          lastDraftDate = effectiveDate;
        }
      }
      clearPending();
      continue;
    }

    // Case 2: Line contains description + amount (and optional trailing running balance / BRL conversion)
    const txMatch = cleanBody.match(NO_DATE_LINE_REGEX);
    if (txMatch) {
      let rowDesc = txMatch[1].replace(/^\s*[|\-–—•·]+\s*|\s*[|\-–—•·]+\s*$/g, '').trim();
      let chosenAmtToken = txMatch[2];

      // Handle international credit card rows like "Spotify USD 9.99 R$ 58,40" -> pick BRL amount!
      if (txMatch[3] && /\b(?:USD|US\$|EUR|GBP|CAD|AUD|CHF)\s*$/i.test(rowDesc)) {
        chosenAmtToken = txMatch[3];
        rowDesc = rowDesc.replace(/\s*\b(?:USD|US\$|EUR|GBP|CAD|AUD|CHF)\s*$/i, '').trim();
      }

      const amtParsed = parseSignedAmountWithConfidence(chosenAmtToken);

      if (amtParsed && rowDesc && !isNonMovementBalanceOrSummaryLine(rowDesc, line)) {
        if (pendingDescParts.length > 0) {
          if (MOVEMENT_ROW_START_REGEX.test(rowDesc)) {
            // Current line starts its own full movement; discard stale pending header
            clearPending();
          } else {
            const prefixHeader = pendingDescParts
              .map((p) => p.text)
              .filter(Boolean)
              .join(' - ');

            if (entry.hadPersonalIdentityOrCpf) {
              // Keep the clean movement header and drop personal counterparty details
              rowDesc = prefixHeader;
            } else {
              const merchantPart = cleanMerchantDetailText(rowDesc);
              rowDesc =
                merchantPart && merchantPart.toLowerCase() !== prefixHeader.toLowerCase()
                  ? `${prefixHeader} - ${merchantPart}`
                  : prefixHeader;
            }
            clearPending();
          }
        } else if (entry.hadPersonalIdentityOrCpf && !lineDate) {
          // If a dateless line still had personal CPF markers alongside a generic label, leave clean movement text only
          rowDesc = rowDesc.replace(/\s*[|\-–—]+\s*$/g, '').trim();
        }

        const draft: DraftCandidate = {
          date: effectiveDate,
          description: rowDesc,
          signedCents: amtParsed.signedCents,
          signConfidence: amtParsed.confidence,
        };
        drafts.push(draft);
        lastDraft = draft;
        lastDraftDate = effectiveDate;
        continue;
      }
    }

    // Case 3: Line has NO amount (either a wrapped movement header for the NEXT line, or a counterparty detail for the PREVIOUS draft)
    const nextEntry = cleanLines[i + 1];
    const nextCleanBody = nextEntry ? stripLeadingTimestamp(nextEntry.text) : '';
    const nextIsStandaloneAmt = Boolean(nextCleanBody && STANDALONE_AMOUNT_REGEX.test(nextCleanBody));
    const isMovementHeader = MOVEMENT_HEADER_ONLY_REGEX.test(cleanBody);

    if (lineDate || isMovementHeader || nextIsStandaloneAmt || pendingDescParts.length > 0) {
      // Buffer as start/continuation of the upcoming transaction
      if (isMovementHeader) {
        lastDraft = null;
      }
      pendingDescParts.push({
        text: cleanBody,
        hadPersonalPII: entry.hadPersonalIdentityOrCpf,
      });
      continue;
    }

    // Otherwise, this is a post-amount detail sub-line belonging to the previous transaction (never bleed into the next tx)
    if (
      lastDraft &&
      lastDraftDate === effectiveDate &&
      !entry.hadPersonalIdentityOrCpf &&
      GENERIC_MOVEMENT_PREFIX_REGEX.test(lastDraft.description)
    ) {
      const merchantDetail = cleanMerchantDetailText(cleanBody);
      if (
        merchantDetail &&
        merchantDetail.length >= 2 &&
        !lastDraft.description.toLowerCase().includes(merchantDetail.toLowerCase())
      ) {
        lastDraft.description = `${lastDraft.description} - ${merchantDetail}`.slice(0, 120);
      }
    }
  }

  const detectedClosingBalanceCents =
    explicitClosingBalanceCents ?? pickLatestClosingBalanceCents(datedDailyBalances);

  return { drafts, ignoredBalanceLineCount, detectedClosingBalanceCents };
}

async function extractTextFromPDF(file: File): Promise<string> {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  let pdf: Awaited<typeof loadingTask.promise>;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    if (err instanceof Error && (err.name === 'PasswordException' || /password/i.test(err.message))) {
      throw new Error(
        'Este PDF está protegido por senha. Remova a senha do documento antes de importar ou envie o arquivo CSV/OFX.'
      );
    }
    throw err;
  }
  const pageTexts: string[] = [];

  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const textContent = await page.getTextContent();
      const rawItems: Array<{ x: number; y: number; text: string }> = [];

      for (const item of textContent.items) {
        if (!('str' in item)) continue;
        const normalizedStr = item.str.replace(/\u00A0/g, ' ');
        if (!normalizedStr.trim()) continue;
        rawItems.push({
          x: item.transform[4],
          y: item.transform[5],
          text: normalizedStr,
        });
      }

      // Sort top-to-bottom then cluster items within 4pt vertical tolerance onto the same row
      rawItems.sort((a, b) => b.y - a.y || a.x - b.x);
      const rows: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];

      for (const item of rawItems) {
        const lastRow = rows[rows.length - 1];
        if (lastRow && Math.abs(lastRow.y - item.y) <= 4.0) {
          lastRow.cells.push({ x: item.x, text: item.text });
        } else {
          rows.push({ y: item.y, cells: [{ x: item.x, text: item.text }] });
        }
      }

      for (const row of rows) {
        row.cells.sort((a, b) => a.x - b.x);
        const joinedRow = row.cells
          .map((c) => c.text)
          .join(' ')
          .replace(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?/g, (_, d, m, y) =>
            y ? `${d}/${m}/${y}` : `${d}/${m}`
          )
          .replace(/(\d)\s*,\s*(\d{2})\b/g, '$1,$2')
          .replace(/(\d{1,3})\s*\.\s*(\d{3},\d{2})\b/g, '$1.$2')
          .replace(/\s{2,}/g, ' ')
          .trim();
        if (joinedRow) {
          pageTexts.push(joinedRow);
        }
      }
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return pageTexts.join('\n');
}

function decodeStatementBuffer(buffer: ArrayBuffer): string {
  const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const declaresLegacyCharset =
    /CHARSET\s*:\s*1252|ENCODING\s*:\s*USASCII|encoding=["']ISO-8859-1["']/i.test(
      utf8Text.slice(0, 600)
    );
  if (utf8Text.includes('\uFFFD') || declaresLegacyCharset) {
    try {
      return new TextDecoder('windows-1252').decode(buffer);
    } catch {
      return utf8Text;
    }
  }
  return utf8Text;
}

export function parseStatementText(
  rawText: string,
  options: {
    mode: StatementImportMode;
    categories: Category[];
    fileName?: string;
    holderNameToStrip?: string;
    existingTransactions?: Transaction[];
  }
): StatementParseResult {
  const redaction = emptyRedaction();
  const warnings: string[] = [];
  const lowerName = (options.fileName ?? '').toLowerCase();
  const batchId = `imp_${Date.now().toString(36)}`;

  let detectedFormat: StatementParseResult['detectedFormat'] = 'text';
  let drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;
  let detectedClosingBalanceCents: number | null = null;

  const looksLikeOFX =
    lowerName.endsWith('.ofx') ||
    lowerName.endsWith('.qfx') ||
    /<OFX>|<STMTTRN>/i.test(rawText);

  if (looksLikeOFX) {
    detectedFormat = 'ofx';
    const ofxRes = parseOFXDrafts(rawText, redaction, options.holderNameToStrip);
    drafts = ofxRes.drafts;
    ignoredBalanceLineCount = ofxRes.ignoredBalanceLineCount;
    detectedClosingBalanceCents = ofxRes.detectedClosingBalanceCents;
  } else {
    const sanitizedLines = preprocessAndSanitizeLines(
      rawText,
      redaction,
      options.holderNameToStrip
    );
    const plainLines = sanitizedLines.map((l) => l.text);
    const isPdfFile = lowerName.endsWith('.pdf');
    const looksLikeCSV =
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.tsv') ||
      (!isPdfFile &&
        (plainLines.filter((l) => l.includes(';') || l.includes('\t')).length >= 2 ||
          plainLines.filter((l) => (l.replace(/\d,\d{2}\b/g, ' ').match(/,/g) || []).length >= 2).length >= 2));

    if (looksLikeCSV) {
      detectedFormat = 'csv';
      const csvRes = parseCSVDrafts(plainLines);
      drafts = csvRes.drafts;
      ignoredBalanceLineCount = csvRes.ignoredBalanceLineCount;
      detectedClosingBalanceCents = csvRes.detectedClosingBalanceCents;
      if (drafts.length === 0) {
        const textRes = parseFreeTextDrafts(sanitizedLines);
        drafts = textRes.drafts;
        ignoredBalanceLineCount = Math.max(
          ignoredBalanceLineCount,
          textRes.ignoredBalanceLineCount
        );
        detectedClosingBalanceCents =
          detectedClosingBalanceCents ?? textRes.detectedClosingBalanceCents;
      }
    } else {
      detectedFormat = isPdfFile ? 'pdf' : 'text';
      const textRes = parseFreeTextDrafts(sanitizedLines);
      drafts = textRes.drafts;
      ignoredBalanceLineCount = textRes.ignoredBalanceLineCount;
      detectedClosingBalanceCents = textRes.detectedClosingBalanceCents;
      if (drafts.length === 0) {
        const csvRes = parseCSVDrafts(plainLines);
        drafts = csvRes.drafts;
        ignoredBalanceLineCount = Math.max(
          ignoredBalanceLineCount,
          csvRes.ignoredBalanceLineCount
        );
        detectedClosingBalanceCents =
          detectedClosingBalanceCents ?? csvRes.detectedClosingBalanceCents;
      }
    }
  }

  let items = classifyDrafts(drafts, options.mode, options.categories, batchId);

  if (items.length === 0) {
    if (lowerName.endsWith('.pdf') && rawText.trim().length < 20) {
      warnings.push(
        'Este PDF parece ser uma imagem escaneada e não possui texto selecionável. Exporte o extrato ou fatura diretamente pelo aplicativo/site do banco em PDF digital, CSV ou OFX.'
      );
    } else {
      warnings.push(
        'Não foi possível identificar movimentações financeiras com data e valor neste conteúdo. Linhas de saldo (como "Saldo do dia") são ignoradas automaticamente. Verifique se o arquivo é CSV, OFX, PDF com texto selecionável ou cole as linhas do extrato.'
      );
    }
  }

  if (options.existingTransactions && options.existingTransactions.length > 0) {
    items = markDuplicateCandidates(items, options.existingTransactions);
  }

  return {
    detectedFormat,
    items,
    redaction,
    ignoredBalanceLineCount,
    ...(detectedClosingBalanceCents !== null ? { detectedClosingBalanceCents } : {}),
    warnings,
  };
}

export async function parseStatementFile(
  file: File,
  options: {
    mode: StatementImportMode;
    categories: Category[];
    holderNameToStrip?: string;
    existingTransactions?: Transaction[];
  }
): Promise<StatementParseResult> {
  const MAX_IMPORT_FILE_BYTES = 15 * 1024 * 1024;
  if (typeof file.size === 'number' && file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('O arquivo excede o limite de 15 MB para importação segura.');
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const extracted = await extractTextFromPDF(file);
    const result = parseStatementText(extracted, {
      ...options,
      fileName: file.name,
    });
    return {
      ...result,
      detectedFormat: 'pdf',
    };
  }

  const buffer = await file.arrayBuffer();
  const text = decodeStatementBuffer(buffer);
  return parseStatementText(text, {
    ...options,
    fileName: file.name,
  });
}

export function markDuplicateCandidates(
  items: ImportedTransactionCandidate[],
  existingTransactions: Transaction[]
): ImportedTransactionCandidate[] {
  const sigSet = new Set(
    existingTransactions.map((tx) => `${tx.date}__${tx.amountCents}__${tx.type}`)
  );
  return items.map((item) => ({
    ...item,
    isPossibleDuplicate: sigSet.has(`${item.date}__${item.amountCents}__${item.type}`),
  }));
}
