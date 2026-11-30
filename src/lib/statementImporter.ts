import type { Category, Transaction, TransactionStatus, TransactionType } from '../types/finance';
import { getTodayDateStr } from './financeMath';

export type StatementImportMode = 'bank_statement' | 'credit_card';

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
  warnings: string[];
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

  // Formatted CPF (000.000.000-00 or 000.000.000/00) and masked CPF (***.123.456-**)
  track(/\b\d{3}\.\d{3}\.\d{3}[-\/]\d{2}\b/g, 'cpfCnpjCount');
  track(/[\*•xX]{3}\.\d{3}\.\d{3}-[\*•xX]{2}/g, 'cpfCnpjCount');
  track(/\b(?:cpf|documento|doc\.?)\s*[:#-]?\s*[\d.\-\/*•xX]{6,18}\b/gi, 'cpfCnpjCount');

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

  // Credit card PANs (13-19 digits, dashed/spaced, or masked 4532 **** **** 9012 / final 1234)
  track(/\b(?:\d{4}[-\s]){3}\d{4}\b/g, 'cardDataCount');
  track(/\b\d{4}[-\s]?[\*•xX]{4,8}[-\s]?\d{4}\b/g, 'cardDataCount');
  track(/(?:\*{4}|x{4}|X{4}|•{4})[-\s]?\d{4}\b/g, 'cardDataCount');
  track(/\b(?:cart[ãa]o|final)\s*(?:n[º°]?|num\.?)?\s*[:#-]?\s*\d{4}\b/gi, 'cardDataCount');
  track(/\b(?:cvv|cvc|c[óo]d\.?\s*seguran[çc]a|validade)\s*[:#-]?\s*[\d\/]{2,7}\b/gi, 'cardDataCount');

  // Bank account / agency / IBAN / SWIFT / ISPB / Boleto barcodes
  track(/\b(?:ag[êe]?ncia|ag\.?)\s*[:#-]?\s*\d{3,6}(?:-[\dxX])?\b/gi, 'bankDataCount');
  track(/\b(?:conta(?:\s+corrente|\s+poupan[çc]a)?|c\/c|c\/p|cc|cp)\s*[:#-]?\s*\d{4,12}(?:-[\dxX])?\b/gi, 'bankDataCount');
  track(/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g, 'bankDataCount'); // IBAN
  track(/\b(?:ispb|banco|swift|bic)\s*[:#-]?\s*[A-Z0-9]{3,11}\b/gi, 'bankDataCount');
  track(/\b\d{44,48}\b/g, 'bankDataCount'); // Barcode

  // Emails, phones, CEPs, PIX EVP UUIDs
  track(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, 'personalIdentityCount');
  track(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)(?:9\d{4}|\d{4})[-\s]\d{4}\b/g, 'personalIdentityCount');
  track(/\b(?:cep\s*[:#-]?\s*)?\d{5}-\d{3}\b/gi, 'personalIdentityCount');
  track(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, 'bankDataCount');

  // Labeled personal identifiers inside strings
  track(
    /\b(?:titular|portador|correntista|cliente|nome\s+completo|benefici[áa]rio|pagador|sacado|endere[çc]o)\s*[:#-]\s*[^|;,\n]+/gi,
    'personalIdentityCount'
  );

  // Clean up redundant separators and whitespace after cutting PII
  return text
    .replace(/\s*[|\-–—•·]+\s*$/g, '')
    .replace(/^\s*[|\-–—•·]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const METADATA_HEADER_LINE_PATTERN =
  /^\s*(?:nome(?:\s+completo)?|titular|portador|cliente|correntista|cpf(?:\/cnpj)?|cnpj|rg|ag[êe]ncia|conta(?:\s+corrente|\s+poupan[çc]a)?|banco|ispb|iban|swift|endere[çc]o|cep|telefone|celular|e-?mail|chave\s+pix|n[úu]mero\s+do\s+cart[ãa]o|cart[ãa]o\s+titular|validade|limite\s+total|vencimento\s+da\s+fatura)\s*[:\-]/i;

function lineContainsDateAndAmount(line: string): boolean {
  const hasDate =
    /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(line) ||
    /\b\d{4}-\d{2}-\d{2}\b/.test(line) ||
    /\b\d{1,2}\s+(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/i.test(line);
  const hasAmount = /(?:R\$\s*)?[+-]?\(?\d[\d.]*,\d{2}\)?|\b\d+\.\d{2}\b/.test(line);
  return hasDate && hasAmount;
}

/**
 * Removes sensitive metadata/header lines and strips inline PII from remaining lines.
 */
function preprocessAndSanitizeLines(
  rawText: string,
  redaction: RedactionSummary,
  extraHolderName?: string
): string[] {
  const rawLines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const cleanLines: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const isTxRow = lineContainsDateAndAmount(trimmed);
    if (!isTxRow && METADATA_HEADER_LINE_PATTERN.test(trimmed)) {
      // Count which category this header line belongs to and discard the entire line
      const tempRedaction = emptyRedaction();
      redactInlinePII(trimmed, tempRedaction, extraHolderName);
      if (tempRedaction.totalRemoved === 0) {
        if (/cpf|cnpj/i.test(trimmed)) redaction.cpfCnpjCount += 1;
        else if (/ag[êe]ncia|conta|banco|ispb|iban|swift/i.test(trimmed)) redaction.bankDataCount += 1;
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

    const sanitized = redactInlinePII(trimmed, redaction, extraHolderName);
    if (sanitized) {
      cleanLines.push(sanitized);
    }
  }

  return cleanLines;
}

const PT_MONTH_MAP: Record<string, string> = {
  jan: '01',
  fev: '02',
  mar: '03',
  abr: '04',
  mai: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  set: '09',
  out: '10',
  nov: '11',
  dez: '12',
};

export function parseFlexibleDate(raw: string, fallbackYear?: number): string | null {
  const s = raw.trim();
  const currentYear = fallbackYear ?? Number.parseInt(getTodayDateStr().slice(0, 4), 10);

  // YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // OFX YYYYMMDD...
  const ofxMatch = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofxMatch) {
    return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const brFull = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (brFull) {
    const day = brFull[1].padStart(2, '0');
    const month = brFull[2].padStart(2, '0');
    let year = brFull[3];
    if (year.length === 2) {
      year = `20${year}`;
    }
    const mNum = Number(month);
    const dNum = Number(day);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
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
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${currentYear}-${month}-${day}`;
    }
  }

  // "15 NOV" or "15 NOV 2025" (Nubank PDF)
  const textMonth = s.match(
    /^(\d{1,2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\s+(\d{4}))?$/i
  );
  if (textMonth) {
    const day = textMonth[1].padStart(2, '0');
    const month = PT_MONTH_MAP[textMonth[2].toLowerCase()];
    const year = textMonth[3] || String(currentYear);
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  return null;
}

export function parseSignedAmountCents(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (/\bD$/i.test(s) || /^-\s*/.test(s) || /-\s*$/.test(s)) {
    negative = true;
  } else if (/\bC$/i.test(s) || /^\+\s*/.test(s)) {
    negative = false;
  }

  const cleaned = s.replace(/[^\d.,]/g, '');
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
  return negative ? -cents : cents;
}

const KEYWORD_CATEGORY_MAP: Array<{ keywords: string[]; categoryHints: string[] }> = [
  {
    keywords: ['ifood', 'rappi', 'restaurante', 'lanchonete', 'padaria', 'supermercado', 'mercado', 'atacad', 'carrefour', 'assai', 'extra', 'pao de acucar', 'cafe', 'burger', 'pizza'],
    categoryHints: ['alimenta'],
  },
  {
    keywords: ['uber', '99', 'posto', 'combustivel', 'gasolina', 'etanol', 'estacionamento', 'pedagio', 'sem parar', 'veloe', 'onibus', 'metro', 'passagem'],
    categoryHints: ['transporte'],
  },
  {
    keywords: ['aluguel', 'condominio', 'energia', 'cemig', 'enel', 'light', 'copel', 'sabesp', 'agua', 'gas', 'internet', 'vivo', 'claro', 'tim', 'iptu'],
    categoryHints: ['moradia'],
  },
  {
    keywords: ['farmacia', 'drogaria', 'raia', 'drogasil', 'pague menos', 'hospital', 'clinica', 'medico', 'dentista', 'exame', 'unimed', 'plano de saude'],
    categoryHints: ['saude', 'saúde'],
  },
  {
    keywords: ['netflix', 'spotify', 'amazon prime', 'disney', 'youtube', 'icloud', 'google one', 'chatgpt', 'adobe', 'assinatura', 'globoplay'],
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

  const normalizedDesc = description
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  for (const rule of KEYWORD_CATEGORY_MAP) {
    if (rule.keywords.some((kw) => normalizedDesc.includes(kw))) {
      const matchedCat = valid.find((c) => {
        const catNorm = c.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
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

function classifyCandidate(
  signedCents: number,
  description: string,
  mode: StatementImportMode
): { type: TransactionType; isCardPaymentLine: boolean } {
  const lower = description.toLowerCase();
  const isCardPaymentLine =
    mode === 'credit_card' &&
    (lower.includes('pagamento de fatura') ||
      lower.includes('pagamento efetuado') ||
      lower.includes('pgto fatura') ||
      lower.includes('credito fatura') ||
      lower.includes('estorno'));

  if (mode === 'credit_card') {
    // In credit card statements, purchases are usually positive numbers (or negative in some CSVs like Nubank/Inter).
    // If a credit card line is an explicit invoice payment/refund, mark it as income/credit and uncheck by default.
    if (isCardPaymentLine) {
      return { type: 'income', isCardPaymentLine: true };
    }
    return { type: 'expense', isCardPaymentLine: false };
  }

  return {
    type: signedCents >= 0 ? 'income' : 'expense',
    isCardPaymentLine: false,
  };
}

function makeCandidate(
  index: number,
  date: string,
  description: string,
  signedCents: number,
  mode: StatementImportMode,
  categories: Category[]
): ImportedTransactionCandidate {
  const cleanDesc = (description || 'Lançamento importado').slice(0, 120).trim();
  const { type, isCardPaymentLine } = classifyCandidate(signedCents, cleanDesc, mode);

  return {
    tempId: `imp_${index}_${date}_${Math.abs(signedCents)}`,
    selected: !isCardPaymentLine,
    date,
    description: cleanDesc,
    amountCents: Math.abs(signedCents),
    type,
    categoryId: suggestCategoryId(cleanDesc, type, categories),
    status: 'paid',
    notes: mode === 'credit_card' ? 'Importado de fatura' : 'Importado de extrato',
    isPossibleDuplicate: false,
    isCreditCardPaymentLine: isCardPaymentLine,
  };
}

function parseOFXContent(
  rawText: string,
  mode: StatementImportMode,
  categories: Category[],
  redaction: RedactionSummary,
  extraHolderName?: string
): ImportedTransactionCandidate[] {
  // Strip sensitive OFX account/bank/card header tags immediately before parsing transactions
  const sensitiveTagPattern =
    /<(BANKID|BRANCHID|ACCTID|CARDID|USERID|FID|ORG|ROUTINGNUM|SSN|TAXID)>[^<\n\r]*(?:<\/\1>)?/gi;
  const sanitizedOfx = rawText.replace(sensitiveTagPattern, () => {
    redaction.bankDataCount += 1;
    redaction.totalRemoved += 1;
    return '';
  });

  const blocks = sanitizedOfx.split(/<STMTTRN>/i).slice(1);
  const items: ImportedTransactionCandidate[] = [];

  blocks.forEach((block, idx) => {
    const getTag = (tag: string): string => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return m ? m[1].trim() : '';
    };

    const dtRaw = getTag('DTPOSTED');
    const amtRaw = getTag('TRNAMT');
    const memo = getTag('MEMO');
    const name = getTag('NAME');
    const trnType = getTag('TRNTYPE').toUpperCase();

    const date = parseFlexibleDate(dtRaw);
    let signedCents = parseSignedAmountCents(amtRaw);
    if (!date || signedCents === null) return;

    if (trnType === 'DEBIT' && signedCents > 0) {
      signedCents = -signedCents;
    }

    const rawDesc = [name, memo].filter(Boolean).join(' - ') || 'Movimentação OFX';
    const cleanDesc = redactInlinePII(rawDesc, redaction, extraHolderName);
    items.push(makeCandidate(idx, date, cleanDesc, signedCents, mode, categories));
  });

  return items;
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
  const sample = lines.slice(0, 8).join('\n');
  const semiCount = (sample.match(/;/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  if (semiCount >= commaCount && semiCount >= tabCount && semiCount > 0) return ';';
  if (tabCount >= commaCount && tabCount > 0) return '\t';
  return ',';
}

function parseCSVLines(
  cleanLines: string[],
  mode: StatementImportMode,
  categories: Category[]
): ImportedTransactionCandidate[] {
  if (cleanLines.length === 0) return [];
  const delimiter = detectCSVDelimiter(cleanLines);

  // Locate header row if present
  let headerIdx = -1;
  let dateCol = -1;
  let descCol = -1;
  let amountCol = -1;
  let typeCol = -1;

  for (let i = 0; i < Math.min(10, cleanLines.length); i++) {
    const cols = splitDelimitedRow(cleanLines[i], delimiter).map((c) =>
      c
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
    );
    const dIdx = cols.findIndex((c) => /^(data|date|dt|dia|vencimento|lancamento)$/.test(c) || c.includes('data'));
    const vIdx = cols.findIndex((c) =>
      /(valor|amount|quantia|montante|preco|total)/.test(c)
    );
    const tIdx = cols.findIndex((c) =>
      /(descri|historic|estabelecimento|title|titulo|memo|nome|lancamento|detalhe)/.test(c)
    );

    if (dIdx !== -1 && vIdx !== -1) {
      headerIdx = i;
      dateCol = dIdx;
      amountCol = vIdx;
      descCol = tIdx !== -1 && tIdx !== dIdx && tIdx !== vIdx ? tIdx : -1;
      typeCol = cols.findIndex((c) => /^(tipo|type|d\/c|natureza)$/.test(c));
      break;
    }
  }

  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  const items: ImportedTransactionCandidate[] = [];

  for (let i = startRow; i < cleanLines.length; i++) {
    const cols = splitDelimitedRow(cleanLines[i], delimiter);
    if (cols.length < 2) continue;

    let date: string | null = null;
    let amountCents: number | null = null;
    let desc = '';

    if (headerIdx >= 0) {
      date = parseFlexibleDate(cols[dateCol] ?? '');
      amountCents = parseSignedAmountCents(cols[amountCol] ?? '');
      if (typeCol >= 0 && amountCents !== null) {
        const tVal = (cols[typeCol] ?? '').toLowerCase();
        if (
          (tVal.startsWith('d') || tVal.includes('desp') || tVal.includes('saíd') || tVal.includes('said')) &&
          amountCents > 0
        ) {
          amountCents = -amountCents;
        }
      }
      if (descCol >= 0) {
        desc = cols[descCol] ?? '';
      } else {
        desc = cols
          .filter((_, idx) => idx !== dateCol && idx !== amountCol && idx !== typeCol)
          .join(' ')
          .trim();
      }
    } else {
      // Heuristic column detection per row
      let foundDateIdx = -1;
      let foundAmtIdx = -1;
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
          const a = parseSignedAmountCents(cols[c]);
          if (a !== null) {
            amountCents = a;
            foundAmtIdx = c;
          }
        }
      }
      desc = cols
        .filter((_, idx) => idx !== foundDateIdx && idx !== foundAmtIdx)
        .join(' ')
        .trim();
    }

    if (!date || amountCents === null) continue;
    items.push(makeCandidate(items.length, date, desc, amountCents, mode, categories));
  }

  return items;
}

function parseFreeTextLines(
  cleanLines: string[],
  mode: StatementImportMode,
  categories: Category[]
): ImportedTransactionCandidate[] {
  const items: ImportedTransactionCandidate[] = [];
  const fallbackYear = Number.parseInt(getTodayDateStr().slice(0, 4), 10);

  // Check if the document mentions a reference year in header/lines
  let detectedYear = fallbackYear;
  for (const line of cleanLines.slice(0, 15)) {
    const ym = line.match(/\b(20\d{2})\b/);
    if (ym) {
      detectedYear = Number.parseInt(ym[1], 10);
      break;
    }
  }

  const lineRegex =
    /^\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}\s+(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\s+\d{4})?)\s+(.+?)\s+((?:R\$\s*)?[+-]?\(?\d[\d.]*,\d{2}\)?(?:\s*[DC])?|(?:R\$\s*)?[+-]?\d+\.\d{2})\s*$/i;

  for (const line of cleanLines) {
    const match = line.match(lineRegex);
    if (!match) continue;
    const date = parseFlexibleDate(match[1], detectedYear);
    const amountCents = parseSignedAmountCents(match[3]);
    if (!date || amountCents === null) continue;
    items.push(makeCandidate(items.length, date, match[2], amountCents, mode, categories));
  }

  return items;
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
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const textContent = await page.getTextContent();
      const rows = new Map<number, Array<{ x: number; text: string }>>();

      for (const item of textContent.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5] / 4) * 4;
        const x = item.transform[4];
        const row = rows.get(y) ?? [];
        row.push({ x, text: item.str });
        rows.set(y, row);
      }

      const sortedYs = Array.from(rows.keys()).sort((a, b) => b - a);
      for (const y of sortedYs) {
        const cells = rows.get(y)!.sort((a, b) => a.x - b.x);
        pageTexts.push(cells.map((c) => c.text).join(' ').replace(/\s{2,}/g, ' ').trim());
      }
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return pageTexts.join('\n');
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

  let detectedFormat: StatementParseResult['detectedFormat'] = 'text';
  let items: ImportedTransactionCandidate[] = [];

  const looksLikeOFX =
    lowerName.endsWith('.ofx') ||
    lowerName.endsWith('.qfx') ||
    /<OFX>|<STMTTRN>/i.test(rawText);

  if (looksLikeOFX) {
    detectedFormat = 'ofx';
    items = parseOFXContent(
      rawText,
      options.mode,
      options.categories,
      redaction,
      options.holderNameToStrip
    );
  } else {
    const cleanLines = preprocessAndSanitizeLines(
      rawText,
      redaction,
      options.holderNameToStrip
    );
    const looksLikeCSV =
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.tsv') ||
      cleanLines.filter((l) => l.includes(';') || l.includes('\t')).length >= 2 ||
      cleanLines.filter((l) => (l.match(/,/g) || []).length >= 2).length >= 2;

    if (looksLikeCSV) {
      detectedFormat = 'csv';
      items = parseCSVLines(cleanLines, options.mode, options.categories);
      if (items.length === 0) {
        items = parseFreeTextLines(cleanLines, options.mode, options.categories);
      }
    } else {
      detectedFormat = lowerName.endsWith('.pdf') ? 'pdf' : 'text';
      items = parseFreeTextLines(cleanLines, options.mode, options.categories);
      if (items.length === 0) {
        items = parseCSVLines(cleanLines, options.mode, options.categories);
      }
    }
  }

  if (items.length === 0) {
    warnings.push(
      'Não foi possível identificar lançamentos com data e valor neste conteúdo. Verifique se o arquivo é CSV, OFX, PDF com texto selecionável ou cole as linhas do extrato.'
    );
  }

  if (options.existingTransactions && options.existingTransactions.length > 0) {
    items = markDuplicateCandidates(items, options.existingTransactions);
  }

  return {
    detectedFormat,
    items,
    redaction,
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

  const text = await file.text();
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
