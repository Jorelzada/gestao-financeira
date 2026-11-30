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
  const hasAmount = /(?:R\$\s*)?[+\-\u2212\u2013\u2014]?\(?\d[\d.]*,\d{2}\)?|\b\d+\.\d{2}\b/.test(line);
  return hasDate && hasAmount;
}

/**
 * Identifies balance snapshots and document summary lines ("Saldo do dia", "Saldo anterior",
 * "Total da fatura", "Limite disponível", etc.) that do NOT represent money entering, leaving,
 * or being charged/paid.
 */
export function isNonMovementBalanceOrSummaryLine(description: string, rawRowText?: string): boolean {
  const candidates = [description, rawRowText]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) =>
      normalizeForMatch(v)
        // Strip leading dates/numbers/delimiters when inspecting rawRowText
        .replace(/^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}\s+(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\s+\d{4})?)[\s;|,-]*/i, '')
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
      /^(?:total|subtotal)\s+(?:de\s+|da\s+|das\s+|dos\s+|do\s+)?(?:entradas|saidas|creditos|debitos|lancamentos|movimentacoes|movimentacao|gastos|compras|despesas|receitas|fatura|geral|mes|periodo)\b/i.test(
        norm
      ) ||
      /\b(?:total\s+(?:da|desta|sua)\s+fatura|valor\s+total\s+da\s+fatura|valor\s+minimo|pagamento\s+minimo|resumo\s+(?:da\s+fatura|financeiro|dos\s+gastos|do\s+mes)|fatura\s+(?:anterior|atual|fechada|em\s+aberto)|limite\s+(?:total|disponivel|utilizado|de\s+credito|para\s+saque|rotativo|emergencial|cheque\s+especial)|melhor\s+dia\s+de\s+compra|data\s+(?:de\s+)?vencimento|vencimento\s+da\s+fatura|cet\s+(?:mensal|anual)|encargos\s+maximos|lancamentos\s+futuros|compras\s+futuras|parcelas\s+a\s+vencer|proximas\s+faturas|total\s+de\s+compras\s+parceladas)\b/i.test(
        norm
      )
    ) {
      return true;
    }
  }

  return false;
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

  // "15 NOV" or "15 de NOV" or "15 NOV 2025" (Nubank / Itaú PDF)
  const textMonth = s.match(
    /^(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\s+(?:de\s+)?(\d{4}))?$/i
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
        const matchesIncome = STRONG_INCOME_PHRASES.some((kw) => normDesc.includes(kw));
        const matchesExpense = STRONG_EXPENSE_PHRASES.some((kw) => normDesc.includes(kw));

        if (hasExplicitNegativeInBank) {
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

    return {
      tempId: `${batchId}_${index}_${draft.date}_${Math.abs(draft.signedCents)}`,
      selected: !isCardPaymentLine,
      date: draft.date,
      description: cleanDesc,
      amountCents: Math.abs(draft.signedCents),
      type,
      categoryId: suggestCategoryId(cleanDesc, type, categories),
      status: 'paid',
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

function parseOFXDrafts(
  rawText: string,
  redaction: RedactionSummary,
  extraHolderName?: string
): { drafts: DraftCandidate[]; ignoredBalanceLineCount: number } {
  const sensitiveTagPattern =
    /<(BANKID|BRANCHID|ACCTID|CARDID|USERID|FID|ORG|ROUTINGNUM|SSN|TAXID)>[^<\n\r]*(?:<\/\1>)?/gi;
  const sanitizedOfx = rawText.replace(sensitiveTagPattern, () => {
    redaction.bankDataCount += 1;
    redaction.totalRemoved += 1;
    return '';
  });

  const blocks = sanitizedOfx.split(/<STMTTRN>/i).slice(1);
  const drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;

  blocks.forEach((block) => {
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

    const rawDesc = [name, memo].filter(Boolean).join(' - ') || 'Movimentação OFX';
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

  return { drafts, ignoredBalanceLineCount };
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

function parseCSVDrafts(cleanLines: string[]): {
  drafts: DraftCandidate[];
  ignoredBalanceLineCount: number;
} {
  if (cleanLines.length === 0) return { drafts: [], ignoredBalanceLineCount: 0 };
  const delimiter = detectCSVDelimiter(cleanLines);

  let headerIdx = -1;
  let dateCol = -1;
  let descCol = -1;
  let amountCol = -1;
  let creditCol = -1;
  let debitCol = -1;
  let typeCol = -1;
  let balanceCol = -1;

  for (let i = 0; i < Math.min(10, cleanLines.length); i++) {
    const cols = splitDelimitedRow(cleanLines[i], delimiter).map((c) => normalizeForMatch(c));

    const dIdx = cols.findIndex(
      (c) =>
        /^(data|date|dt|dia|vencimento|lancamento|data\s+lancamento|data\s+movimento|data\s+compra)$/.test(c) ||
        c.includes('data')
    );
    const balIdx = cols.findIndex((c) => /(saldo|balance)/.test(c));
    const credIdx = cols.findIndex(
      (c, idx) => idx !== balIdx && /(credito|entrada|receita|credit|inflow)/.test(c)
    );
    const debIdx = cols.findIndex(
      (c, idx) => idx !== balIdx && /(debito|saida|despesa|debit|outflow)/.test(c)
    );
    const vIdx = cols.findIndex(
      (c, idx) => idx !== balIdx && /(valor|amount|quantia|montante|preco|total)/.test(c)
    );
    const tIdx = cols.findIndex(
      (c, idx) =>
        idx !== dIdx &&
        idx !== vIdx &&
        idx !== credIdx &&
        idx !== debIdx &&
        idx !== balIdx &&
        /(descri|historic|estabelecimento|title|titulo|memo|nome|lancamento|detalhe)/.test(c)
    );
    const typIdx = cols.findIndex((c) =>
      /^(tipo|type|d\/c|dc|natureza|operacao|movimento|movimentacao|sentido)$/.test(c)
    );

    if (dIdx !== -1 && (vIdx !== -1 || credIdx !== -1 || debIdx !== -1)) {
      headerIdx = i;
      dateCol = dIdx;
      amountCol = vIdx;
      creditCol = credIdx;
      debitCol = debIdx;
      descCol = tIdx;
      typeCol = typIdx;
      balanceCol = balIdx;
      break;
    }
  }

  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  const drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;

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

      if (descCol >= 0) {
        desc = cols[descCol] ?? '';
      } else {
        desc = cols
          .filter(
            (_, idx) =>
              idx !== dateCol &&
              idx !== amountCol &&
              idx !== creditCol &&
              idx !== debitCol &&
              idx !== typeCol &&
              idx !== balanceCol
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

    if (isNonMovementBalanceOrSummaryLine(desc, cleanLines[i])) {
      ignoredBalanceLineCount += 1;
      continue;
    }

    if (!date || signedCents === null) continue;
    drafts.push({ date, description: desc, signedCents, signConfidence });
  }

  return { drafts, ignoredBalanceLineCount };
}

const DATE_TOKEN_SRC =
  '\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?|\\d{1,2}\\s+(?:de\\s+)?(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\\s+(?:de\\s+)?\\d{4})?';

const AMOUNT_TOKEN_SRC =
  '(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?(?:R\\$\\s*)?(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?\\(?\\d[\\d.]*,\\d{2}\\)?(?:\\s*(?:[DC]|\\([+-]\\)|[+-]))?|(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?(?:R\\$\\s*)?(?:[+\\-\\u2212\\u2013\\u2014]\\s*)?\\d+\\.\\d{2}(?:\\s*(?:[DC]|\\([+-]\\)|[+-]))?';

const FREE_TEXT_LINE_REGEX = new RegExp(
  `^\\s*(${DATE_TOKEN_SRC})\\s+(.+?)\\s+(${AMOUNT_TOKEN_SRC})(?:\\s+(${AMOUNT_TOKEN_SRC}))?\\s*$`,
  'i'
);

const STANDALONE_AMOUNT_REGEX = new RegExp(`^\\s*(${AMOUNT_TOKEN_SRC})\\s*$`, 'i');
const DATE_START_NO_AMOUNT_REGEX = new RegExp(`^\\s*(${DATE_TOKEN_SRC})\\s+(.+?)\\s*$`, 'i');

function parseFreeTextDrafts(cleanLines: string[]): {
  drafts: DraftCandidate[];
  ignoredBalanceLineCount: number;
} {
  const drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;
  const fallbackYear = Number.parseInt(getTodayDateStr().slice(0, 4), 10);

  let detectedYear = fallbackYear;
  for (const line of cleanLines.slice(0, 15)) {
    const ym = line.match(/\b(20\d{2})\b/);
    if (ym) {
      detectedYear = Number.parseInt(ym[1], 10);
      break;
    }
  }

  // Merge wrapped two-line PDF entries: "<DATE> <DESC>" followed by "<AMOUNT>"
  const mergedLines: string[] = [];
  for (let i = 0; i < cleanLines.length; i++) {
    const cur = cleanLines[i];
    const next = cleanLines[i + 1];
    if (
      next &&
      !FREE_TEXT_LINE_REGEX.test(cur) &&
      DATE_START_NO_AMOUNT_REGEX.test(cur) &&
      STANDALONE_AMOUNT_REGEX.test(next)
    ) {
      mergedLines.push(`${cur} ${next}`);
      i += 1;
    } else {
      mergedLines.push(cur);
    }
  }

  for (const line of mergedLines) {
    const match = line.match(FREE_TEXT_LINE_REGEX);
    if (!match) {
      // Count standalone balance lines without dates (e.g. "Saldo do dia R$ 1.500,00") if they have an amount
      if (
        isNonMovementBalanceOrSummaryLine('', line) &&
        /(?:R\$\s*)?\d[\d.]*,\d{2}|\b\d+\.\d{2}\b/.test(line)
      ) {
        ignoredBalanceLineCount += 1;
      }
      continue;
    }

    const date = parseFlexibleDate(match[1], detectedYear);
    const desc = match[2].trim();

    if (isNonMovementBalanceOrSummaryLine(desc, line)) {
      ignoredBalanceLineCount += 1;
      continue;
    }

    // match[3] is the transaction amount; match[4] (when present) is the trailing running balance column
    const amtParsed = parseSignedAmountWithConfidence(match[3]);
    if (!date || !amtParsed) continue;

    drafts.push({
      date,
      description: desc,
      signedCents: amtParsed.signedCents,
      signConfidence: amtParsed.confidence,
    });
  }

  return { drafts, ignoredBalanceLineCount };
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
      const rawItems: Array<{ x: number; y: number; text: string }> = [];

      for (const item of textContent.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        rawItems.push({
          x: item.transform[4],
          y: item.transform[5],
          text: item.str,
        });
      }

      // Sort top-to-bottom then cluster items within 3pt vertical tolerance onto the same row
      rawItems.sort((a, b) => b.y - a.y || a.x - b.x);
      const rows: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];

      for (const item of rawItems) {
        const lastRow = rows[rows.length - 1];
        if (lastRow && Math.abs(lastRow.y - item.y) <= 3.2) {
          lastRow.cells.push({ x: item.x, text: item.text });
        } else {
          rows.push({ y: item.y, cells: [{ x: item.x, text: item.text }] });
        }
      }

      for (const row of rows) {
        row.cells.sort((a, b) => a.x - b.x);
        pageTexts.push(row.cells.map((c) => c.text).join(' ').replace(/\s{2,}/g, ' ').trim());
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
  const batchId = `imp_${Date.now().toString(36)}`;

  let detectedFormat: StatementParseResult['detectedFormat'] = 'text';
  let drafts: DraftCandidate[] = [];
  let ignoredBalanceLineCount = 0;

  const looksLikeOFX =
    lowerName.endsWith('.ofx') ||
    lowerName.endsWith('.qfx') ||
    /<OFX>|<STMTTRN>/i.test(rawText);

  if (looksLikeOFX) {
    detectedFormat = 'ofx';
    const ofxRes = parseOFXDrafts(rawText, redaction, options.holderNameToStrip);
    drafts = ofxRes.drafts;
    ignoredBalanceLineCount = ofxRes.ignoredBalanceLineCount;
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
      const csvRes = parseCSVDrafts(cleanLines);
      drafts = csvRes.drafts;
      ignoredBalanceLineCount = csvRes.ignoredBalanceLineCount;
      if (drafts.length === 0) {
        const textRes = parseFreeTextDrafts(cleanLines);
        drafts = textRes.drafts;
        ignoredBalanceLineCount = Math.max(
          ignoredBalanceLineCount,
          textRes.ignoredBalanceLineCount
        );
      }
    } else {
      detectedFormat = lowerName.endsWith('.pdf') ? 'pdf' : 'text';
      const textRes = parseFreeTextDrafts(cleanLines);
      drafts = textRes.drafts;
      ignoredBalanceLineCount = textRes.ignoredBalanceLineCount;
      if (drafts.length === 0) {
        const csvRes = parseCSVDrafts(cleanLines);
        drafts = csvRes.drafts;
        ignoredBalanceLineCount = Math.max(
          ignoredBalanceLineCount,
          csvRes.ignoredBalanceLineCount
        );
      }
    }
  }

  let items = classifyDrafts(drafts, options.mode, options.categories, batchId);

  if (items.length === 0) {
    warnings.push(
      'Não foi possível identificar movimentações financeiras com data e valor neste conteúdo. Linhas de saldo (como "Saldo do dia") são ignoradas automaticamente. Verifique se o arquivo é CSV, OFX, PDF com texto selecionável ou cole as linhas do extrato.'
    );
  }

  if (options.existingTransactions && options.existingTransactions.length > 0) {
    items = markDuplicateCandidates(items, options.existingTransactions);
  }

  return {
    detectedFormat,
    items,
    redaction,
    ignoredBalanceLineCount,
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
