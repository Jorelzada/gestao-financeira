import { describe, expect, it } from 'vitest';
import {
  markDuplicateCandidates,
  parseFlexibleDate,
  parseStatementFile,
  parseStatementText,
  redactInlinePII,
} from '../statementImporter';
import type { Category, Transaction } from '../../types/finance';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'cat_food',
    userId: 'u1',
    name: 'Alimentação',
    type: 'expense',
    color: '#ef4444',
    icon: 'Utensils',
  },
  {
    id: 'cat_transport',
    userId: 'u1',
    name: 'Transporte',
    type: 'expense',
    color: '#3b82f6',
    icon: 'Car',
  },
  {
    id: 'cat_other_exp',
    userId: 'u1',
    name: 'Outras Despesas',
    type: 'expense',
    color: '#64748b',
    icon: 'Tag',
  },
  {
    id: 'cat_salary',
    userId: 'u1',
    name: 'Salário',
    type: 'income',
    color: '#10b981',
    icon: 'Briefcase',
  },
  {
    id: 'cat_other_inc',
    userId: 'u1',
    name: 'Outras Receitas',
    type: 'income',
    color: '#14b8a6',
    icon: 'PlusCircle',
  },
];

// Valid check-digit synthetic CPF/CNPJ for unit tests (non-real dummy numbers)
const VALID_CPF_RAW = '52998224725';
const VALID_CPF_FORMATTED = '529.982.247-25';
const VALID_CNPJ_RAW = '11222333000181';
const VALID_CNPJ_FORMATTED = '11.222.333/0001-81';

describe('statementImporter — PII Sanitization & Parsing', () => {
  it('strips formatted and checksum-valid unformatted CPF/CNPJ, PANs, CVV, bank details, emails, phones, CEP, and holder names', () => {
    const redaction = {
      cpfCnpjCount: 0,
      bankDataCount: 0,
      cardDataCount: 0,
      personalIdentityCount: 0,
      totalRemoved: 0,
      removedLineCount: 0,
    };

    const dirty = [
      'PIX JOAO CARLOS SILVA',
      `CPF ${VALID_CPF_FORMATTED}`,
      `Doc ${VALID_CPF_RAW}`,
      `Empresa ${VALID_CNPJ_FORMATTED}`,
      `CNPJ2 ${VALID_CNPJ_RAW}`,
      'Cartao 4532 1234 5678 9012',
      'Final 9012 CVV 412',
      'Agencia 1234-5 Conta Corrente 987654-3',
      'IBAN BR1800360305000010009795493C1',
      'PIX UUID 123e4567-e89b-12d3-a456-426614174000',
      'Email joao.carlos@exemplo.com.br Tel (11) 99876-5432 CEP 01310-100',
      'RG 12.345.678-9',
    ].join(' | ');

    const cleaned = redactInlinePII(dirty, redaction, 'Joao Carlos Silva');

    expect(cleaned).not.toContain('JOAO CARLOS SILVA');
    expect(cleaned).not.toContain(VALID_CPF_FORMATTED);
    expect(cleaned).not.toContain(VALID_CPF_RAW);
    expect(cleaned).not.toContain(VALID_CNPJ_FORMATTED);
    expect(cleaned).not.toContain(VALID_CNPJ_RAW);
    expect(cleaned).not.toContain('4532 1234 5678 9012');
    expect(cleaned).not.toContain('9012');
    expect(cleaned).not.toContain('412');
    expect(cleaned).not.toContain('1234-5');
    expect(cleaned).not.toContain('987654-3');
    expect(cleaned).not.toContain('BR1800360305000010009795493C1');
    expect(cleaned).not.toContain('123e4567-e89b-12d3-a456-426614174000');
    expect(cleaned).not.toContain('joao.carlos@exemplo.com.br');
    expect(cleaned).not.toContain('99876-5432');
    expect(cleaned).not.toContain('01310-100');
    expect(cleaned).not.toContain('12.345.678-9');

    expect(redaction.cpfCnpjCount).toBeGreaterThanOrEqual(4);
    expect(redaction.cardDataCount).toBeGreaterThanOrEqual(2);
    expect(redaction.bankDataCount).toBeGreaterThanOrEqual(4);
    expect(redaction.personalIdentityCount).toBeGreaterThanOrEqual(4);
    expect(redaction.totalRemoved).toBeGreaterThanOrEqual(14);
  });

  it('removes sensitive header lines from bank CSV statements and parses transactions without leaking PII', () => {
    const csv = [
      'Nome completo: Maria Fernanda Oliveira',
      `CPF: ${VALID_CPF_FORMATTED}`,
      'Agencia: 0001',
      'Conta Corrente: 445566-7',
      'Endereco: Rua das Flores, 100 - CEP 04538-132',
      'Data;Historico;Valor',
      `10/11/2026;PIX Supermercado Extra CPF ${VALID_CPF_FORMATTED};-245,90`,
      '12/11/2026;Uber Viagem Cartao **** 4421;-32,50',
      '15/11/2026;Pagamento Salario Empresa Ltda;5800,00',
    ].join('\n');

    const result = parseStatementText(csv, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato.csv',
      holderNameToStrip: 'Maria Fernanda Oliveira',
    });

    expect(result.detectedFormat).toBe('csv');
    expect(result.warnings).toHaveLength(0);
    expect(result.redaction.removedLineCount).toBe(5);
    expect(result.redaction.totalRemoved).toBeGreaterThanOrEqual(7);
    expect(result.items).toHaveLength(3);

    const serialized = JSON.stringify(result.items);
    expect(serialized).not.toContain('Maria Fernanda Oliveira');
    expect(serialized).not.toContain(VALID_CPF_FORMATTED);
    expect(serialized).not.toContain('445566-7');
    expect(serialized).not.toContain('04538-132');
    expect(serialized).not.toContain('4421');

    expect(result.items[0]).toMatchObject({
      date: '2026-11-10',
      type: 'expense',
      amountCents: 24590,
      categoryId: 'cat_food',
      selected: true,
    });
    expect(result.items[1]).toMatchObject({
      date: '2026-11-12',
      type: 'expense',
      amountCents: 3250,
      categoryId: 'cat_transport',
      selected: true,
    });
    expect(result.items[2]).toMatchObject({
      date: '2026-11-15',
      type: 'income',
      amountCents: 580000,
      categoryId: 'cat_salary',
      selected: true,
    });
  });

  it('parses OFX statements while stripping ACCTID/BANKID/BRANCHID and classifying credit card payments safely', () => {
    const ofx = `
      <OFX>
        <BANKMSGSRSV1>
          <STMTTRNRS>
            <STMTRS>
              <BANKACCTFROM>
                <BANKID>0260
                <BRANCHID>0001
                <ACCTID>99887766-1
              </BANKACCTFROM>
              <BANKTRANLIST>
                <STMTTRN>
                  <TRNTYPE>DEBIT
                  <DTPOSTED>20261108120000
                  <TRNAMT>-89.90
                  <MEMO>iFood *Restaurante CPF ${VALID_CPF_FORMATTED}
                </STMTTRN>
                <STMTTRN>
                  <TRNTYPE>CREDIT
                  <DTPOSTED>20261110120000
                  <TRNAMT>1250.00
                  <MEMO>Pagamento de fatura recebido
                </STMTTRN>
              </BANKTRANLIST>
            </STMTRS>
          </STMTTRNRS>
        </BANKMSGSRSV1>
      </OFX>
    `;

    const result = parseStatementText(ofx, {
      mode: 'credit_card',
      categories: SAMPLE_CATEGORIES,
      fileName: 'fatura.ofx',
    });

    expect(result.detectedFormat).toBe('ofx');
    expect(result.items).toHaveLength(2);
    expect(result.redaction.bankDataCount).toBeGreaterThanOrEqual(3);
    expect(result.redaction.cpfCnpjCount).toBeGreaterThanOrEqual(1);

    const serialized = JSON.stringify(result.items);
    expect(serialized).not.toContain('99887766-1');
    expect(serialized).not.toContain(VALID_CPF_FORMATTED);

    expect(result.items[0]).toMatchObject({
      date: '2026-11-08',
      type: 'expense',
      amountCents: 8990,
      selected: true,
      isCreditCardPaymentLine: false,
    });
    expect(result.items[1]).toMatchObject({
      date: '2026-11-10',
      type: 'income',
      amountCents: 125000,
      selected: false,
      isCreditCardPaymentLine: true,
    });
  });

  it('parses Brazilian free-text credit card lines and marks possible duplicates against existing transactions', () => {
    const text = [
      'Fatura Outubro 2026',
      'Titular: Carlos Eduardo Mendes',
      'Numero do cartao: 5432 **** **** 1122',
      '05/11 Padaria Pao Quente R$ 28,40',
      '07/11 Farmacia Drogasil 145,00',
    ].join('\n');

    const existing: Transaction[] = [
      {
        id: 'tx_1',
        userId: 'u1',
        profileId: 'prof_personal',
        type: 'expense',
        description: 'Padaria local',
        amountCents: 2840,
        date: '2026-11-05',
        categoryId: 'cat_food',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-11',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
    ];

    const parsed = parseStatementText(text, {
      mode: 'credit_card',
      categories: SAMPLE_CATEGORIES,
      fileName: 'fatura.txt',
      existingTransactions: existing,
    });

    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0].isPossibleDuplicate).toBe(true);
    expect(parsed.items[1].isPossibleDuplicate).toBe(false);

    const serialized = JSON.stringify(parsed.items);
    expect(serialized).not.toContain('Carlos Eduardo Mendes');
    expect(serialized).not.toContain('5432');
    expect(serialized).not.toContain('1122');

    // Verify direct markDuplicateCandidates helper
    const rechecked = markDuplicateCandidates(parsed.items, []);
    expect(rechecked.every((item) => !item.isPossibleDuplicate)).toBe(true);
  });

  it('ignores "Saldo do dia" and summary lines while separating money in, money out, and card bill payments', () => {
    const bankText = [
      'Extrato Bancario 2026',
      '09/11/2026 Saldo Anterior 1.000,00',
      '10/11/2026 PIX RECEBIDO CLIENTE 500,00 1.500,00',
      '10/11/2026 Saldo do dia 1.500,00',
      '11/11/2026 Supermercado Central -220,50 1.279,50',
      '11/11/2026 Pagamento de fatura Cartao R$ -450,00 829,50',
      '11/11/2026 Compra no Debito Padaria 35,00D',
      '11/11/2026 Deposito em Conta 200,00C',
      '11/11/2026 Saldo Disponivel 994,50',
    ].join('\n');

    const res = parseStatementText(bankText, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato.txt',
    });

    expect(res.ignoredBalanceLineCount).toBe(3);
    expect(res.items).toHaveLength(5);

    expect(res.items[0]).toMatchObject({
      description: 'PIX RECEBIDO CLIENTE',
      amountCents: 50000,
      type: 'income',
    });
    expect(res.items[1]).toMatchObject({
      description: 'Supermercado Central',
      amountCents: 22050,
      type: 'expense',
    });
    expect(res.items[2]).toMatchObject({
      description: 'Pagamento de fatura Cartao',
      amountCents: 45000,
      type: 'expense',
    });
    expect(res.items[3]).toMatchObject({
      description: 'Compra no Debito Padaria',
      amountCents: 3500,
      type: 'expense',
    });
    expect(res.items[4]).toMatchObject({
      description: 'Deposito em Conta',
      amountCents: 20000,
      type: 'income',
    });
  });

  it('classifies unsigned bank statement rows by description keywords and skips Saldo do dia in CSV with Credito/Debito/Saldo columns', () => {
    const csv = [
      'Data;Historico;Credito;Debito;Saldo',
      '10/11/2026;Saldo Anterior;;;1.000,00',
      '10/11/2026;Salario Mensal;3.500,00;;4.500,00',
      '10/11/2026;Saldo do dia;;;4.500,00',
      '11/11/2026;Boleto Energia;;180,00;4.320,00',
      '12/11/2026;Pagamento de Fatura Cartao;;950,00;3.370,00',
    ].join('\n');

    const csvRes = parseStatementText(csv, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'banco.csv',
    });

    expect(csvRes.ignoredBalanceLineCount).toBe(2);
    expect(csvRes.items).toHaveLength(3);
    expect(csvRes.items.map((i) => ({ desc: i.description, type: i.type, cents: i.amountCents }))).toEqual([
      { desc: 'Salario Mensal', type: 'income', cents: 350000 },
      { desc: 'Boleto Energia', type: 'expense', cents: 18000 },
      { desc: 'Pagamento de Fatura Cartao', type: 'expense', cents: 95000 },
    ]);

    // Unsigned PDF/text statement (no minus signs anywhere in the text)
    const unsignedText = [
      '10/11/2026 SALARIO EMPRESA 3.500,00 4.500,00',
      '10/11/2026 SALDO DO DIA 4.500,00',
      '11/11/2026 PIX ENVIADO PADARIA 35,00 4.465,00',
      '11/11/2026 PIX RECEBIDO MARIA 150,00 4.615,00',
      '11/11/2026 PAGAMENTO FATURA 600,00 4.015,00',
    ].join('\n');

    const unsignedRes = parseStatementText(unsignedText, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato.pdf',
    });

    expect(unsignedRes.ignoredBalanceLineCount).toBe(1);
    expect(unsignedRes.items.map((i) => ({ desc: i.description, type: i.type, cents: i.amountCents }))).toEqual([
      { desc: 'SALARIO EMPRESA', type: 'income', cents: 350000 },
      { desc: 'PIX ENVIADO PADARIA', type: 'expense', cents: 3500 },
      { desc: 'PIX RECEBIDO MARIA', type: 'income', cents: 15000 },
      { desc: 'PAGAMENTO FATURA', type: 'expense', cents: 60000 },
    ]);
  });

  it('parses Nubank-style multi-line PDF statements with grouped daily dates, wrapped rows, and strict counterparty PII stripping', () => {
    const nubankPdfText = [
      'Nome completo: Mariana Costa Ribeiro',
      `CPF: ${VALID_CPF_FORMATTED}`,
      'Agencia: 0001 Conta: 1234567-8',
      '01 NOV 2026 a 30 NOV 2026 VALORES EM R$',
      'Saldo inicial 1.000,00',
      'Total de entradas + 2.500,00',
      'Total de saídas - 1.255,50',
      'Rendimento líquido + 14,20',
      'Saldo final do período 2.258,70',
      'Movimentações',
      '10 NOV 2026 Total de entradas + 2.500,00',
      'Transferência recebida pelo Pix 2.500,00',
      `EMPRESA CLIENTE TECH LTDA - ${VALID_CNPJ_FORMATTED} - BANCO ITAU (0341)`,
      'Agência: 1 Conta: 998877-6',
      'Total de saídas - 220,50',
      'Transferência enviada pelo Pix 220,50',
      'JOAO PEDRO ALMEIDA - •••.123.456-•• - NU PAGAMENTOS - IP (0260)',
      'Agência: 1 Conta: 554433-2',
      'Saldo do dia 3.279,50',
      '12 NOV 2026',
      'Compra no débito',
      '35,00',
      'Padaria Pão Quente',
      'Pagamento da fatura 1.000,00',
      '15 NOV 2026',
      'Estorno de compra Supermercado 45,00',
      'Saldo final do período 2.289,50',
      'Ouvidoria 0800 887 0463 - Nu Pagamentos S.A.',
    ].join('\n');

    const result = parseStatementText(nubankPdfText, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: '68fc1666-2901-4144-8506-356ac454e839-2026-11-01-2026-11-30.pdf',
      holderNameToStrip: 'Mariana Costa Ribeiro',
    });

    expect(result.detectedFormat).toBe('pdf');
    expect(result.warnings).toHaveLength(0);
    expect(result.ignoredBalanceLineCount).toBeGreaterThanOrEqual(8);
    expect(result.items).toHaveLength(5);

    const serialized = JSON.stringify(result.items);
    expect(serialized).not.toContain('Mariana Costa Ribeiro');
    expect(serialized).not.toContain('JOAO PEDRO ALMEIDA');
    expect(serialized).not.toContain(VALID_CPF_FORMATTED);
    expect(serialized).not.toContain(VALID_CNPJ_FORMATTED);
    expect(serialized).not.toContain('1234567-8');
    expect(serialized).not.toContain('998877-6');
    expect(serialized).not.toContain('554433-2');
    expect(serialized).not.toContain('•••.123.456-••');

    expect(result.items[0]).toMatchObject({
      date: '2026-11-10',
      type: 'income',
      amountCents: 250000,
    });
    expect(result.items[0].description).toContain('Transferência recebida pelo Pix');

    expect(result.items[1]).toMatchObject({
      date: '2026-11-10',
      type: 'expense',
      amountCents: 22050,
      description: 'Transferência enviada pelo Pix',
    });

    expect(result.items[2]).toMatchObject({
      date: '2026-11-12',
      type: 'expense',
      amountCents: 3500,
      description: 'Compra no débito - Padaria Pão Quente',
      categoryId: 'cat_food',
    });

    expect(result.items[3]).toMatchObject({
      date: '2026-11-12',
      type: 'expense',
      amountCents: 100000,
      description: 'Pagamento da fatura',
    });

    expect(result.items[4]).toMatchObject({
      date: '2026-11-15',
      type: 'income',
      amountCents: 4500,
    });
  });

  it('preserves trailing minus signs through PII redaction and parses timestamps and full Portuguese month names', () => {
    const redaction = {
      cpfCnpjCount: 0,
      bankDataCount: 0,
      cardDataCount: 0,
      personalIdentityCount: 0,
      totalRemoved: 0,
      removedLineCount: 0,
    };

    const cleaned = redactInlinePII(
      `10/11/2026 PIX SUPERMERCADO Beneficiário: Fulano de Tal 150,00-`,
      redaction
    );
    expect(cleaned).toBe('10/11/2026 PIX SUPERMERCADO 150,00-');

    const text = [
      '10 de novembro de 2026',
      '14:32 | Uber Viagem | 28,90-',
      '11/11/2026 - Salário Mensal +4.200,00',
      'Taxa de juros 1,99% a.m.',
    ].join('\n');

    const res = parseStatementText(text, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato.pdf',
    });

    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toMatchObject({
      date: '2026-11-10',
      description: 'Uber Viagem',
      type: 'expense',
      amountCents: 2890,
      categoryId: 'cat_transport',
    });
    expect(res.items[1]).toMatchObject({
      date: '2026-11-11',
      description: 'Salário Mensal',
      type: 'income',
      amountCents: 420000,
      categoryId: 'cat_salary',
    });
  });

  it('handles Inter/BB/C6 CSVs with pre-table headers, timestamps, multiple description columns, and automatic sensitive column exclusion', () => {
    const interCsv = [
      'Extrato Conta Corrente',
      'Titular: Roberto Lima',
      'Conta: 987654-3',
      'Periodo ; 01/11/2026 a 30/11/2026',
      'Linha info 1',
      'Linha info 2',
      'Linha info 3',
      'Linha info 4',
      'Linha info 5',
      'Linha info 6',
      'Linha info 7',
      'Saldo Disponivel ; 1.500,00',
      'Data Lançamento;Histórico;Descrição;Valor;Saldo',
      '10/11/2026 09:15:22;Pix recebido;Cliente Consultoria;3.200,00;4.700,00',
      '11/11/2026 18:40:00;Pix enviado;Supermercado Central;-215,40;4.484,60',
      '12/11/2026;Saldo do dia;;4.484,60;4.484,60',
    ].join('\n');

    const interRes = parseStatementText(interCsv, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato-inter.csv',
    });

    expect(interRes.detectedFormat).toBe('csv');
    expect(interRes.items).toHaveLength(2);
    expect(interRes.items[0]).toMatchObject({
      date: '2026-11-10',
      type: 'income',
      amountCents: 320000,
      description: 'Pix recebido - Cliente Consultoria',
    });
    expect(interRes.items[1]).toMatchObject({
      date: '2026-11-11',
      type: 'expense',
      amountCents: 21540,
      description: 'Pix enviado - Supermercado Central',
      categoryId: 'cat_food',
    });

    const c6CardCsv = [
      'Data de Compra;Nome no Cartão;Final do Cartão;Categoria;Descrição;Parcela;Valor (em R$)',
      '2026-11-05T14:20:00;ANA PAULA SOUZA;8899;Alimentação;Restaurante Sabor;Única;120,50',
      '2026-11-06 10:00:00;ANA PAULA SOUZA;8899;Pagamentos;Pagamento de fatura;Única;-1500,00',
    ].join('\n');

    const c6Res = parseStatementText(c6CardCsv, {
      mode: 'credit_card',
      categories: SAMPLE_CATEGORIES,
      fileName: 'fatura-c6.csv',
    });

    expect(c6Res.items).toHaveLength(2);
    const c6Serialized = JSON.stringify(c6Res.items);
    expect(c6Serialized).not.toContain('ANA PAULA SOUZA');
    expect(c6Serialized).not.toContain('8899');
    expect(c6Res.items[0]).toMatchObject({
      date: '2026-11-05',
      type: 'expense',
      amountCents: 12050,
      description: 'Restaurante Sabor',
      selected: true,
    });
    expect(c6Res.items[1]).toMatchObject({
      date: '2026-11-06',
      type: 'income',
      amountCents: 150000,
      isCreditCardPaymentLine: true,
      selected: false,
    });
  });

  it('handles international USD card lines, installment wraps, dotted dates, date+negative amounts, and Windows-1252 CSV encoding', async () => {
    const cardText = [
      'Fatura Cartão 453212******9012',
      '10.11.2026',
      'Spotify USD 9.99 R$ 58,40',
      'USD 9,99 · Cotação R$ 5,85',
      '12/11/2026 Loja Renner',
      '02/06',
      '89,90',
      '13/11/2026 -245,90',
      'Total da fatura R$ 394,20',
    ].join('\n');

    // Separate test for date+negative without desc on bank statement & international card lines
    const cardRes = parseStatementText(cardText, {
      mode: 'credit_card',
      categories: SAMPLE_CATEGORIES,
      fileName: 'fatura-banco.pdf',
    });

    expect(cardRes.items.map((i) => ({ date: i.date, desc: i.description, cents: i.amountCents }))).toEqual([
      { date: '2026-11-10', desc: 'Spotify', cents: 5840 },
      { date: '2026-11-12', desc: 'Loja Renner - 02/06', cents: 8990 },
    ]);
    expect(JSON.stringify(cardRes.items)).not.toContain('453212');

    // Verify date immediately followed by negative amount keeps minus sign
    const bankShort = parseStatementText('13/11/2026 -245,90\n13/11/2026 Supermercado - 120,00', {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
    });
    expect(bankShort.items).toHaveLength(1);
    expect(bankShort.items[0]).toMatchObject({
      date: '2026-11-13',
      type: 'expense',
      amountCents: 12000,
    });
    // Also verify date-then-negative via free text helper when description precedes amount
    const dateMinusRes = parseStatementText('13/11/2026 Compra -245,90', {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
    });
    expect(dateMinusRes.items[0]).toMatchObject({
      date: '2026-11-13',
      type: 'expense',
      amountCents: 24590,
    });

    // OFX entity decoding & duplicate NAME/MEMO cleanup
    const ofxXml = `
      <OFX>
        <STMTTRN>
          <TRNTYPE>DEBIT
          <DTPOSTED>20261114
          <TRNAMT>-75.50
          <NAME>Padaria &amp; Cafe
          <MEMO>Padaria &amp; Cafe
        </STMTTR>
      </OFX>
    `;
    const ofxRes = parseStatementText(ofxXml, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'itau.ofx',
    });
    expect(ofxRes.items[0]).toMatchObject({
      description: 'Padaria & Cafe',
      amountCents: 7550,
      type: 'expense',
    });

    // Windows-1252 (ISO-8859-1) encoded CSV buffer test via parseStatementFile
    const latin1Line = 'Data;Descrição;Valor\n15/11/2026;Salário Transferência;3500,00\n16/11/2026;Débito Farmácia;-95,00\n';
    const bytes = new Uint8Array(latin1Line.length);
    for (let i = 0; i < latin1Line.length; i++) {
      bytes[i] = latin1Line.charCodeAt(i) & 0xff;
    }
    const mockFile = {
      name: 'extrato-bb.csv',
      arrayBuffer: async () => bytes.buffer,
    } as unknown as File;

    const fileRes = await parseStatementFile(mockFile, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
    });
    expect(fileRes.items).toHaveLength(2);
    expect(fileRes.items[0]).toMatchObject({
      description: 'Salário Transferência',
      type: 'income',
      amountCents: 350000,
    });
    expect(fileRes.items[1]).toMatchObject({
      description: 'Débito Farmácia',
      type: 'expense',
      amountCents: 9500,
    });
  });

  it('extracts detectedClosingBalanceCents from OFX, CSV (asc/desc), and PDF/text without importing balance lines', () => {
    const ofx = `
      <OFX>
        <BANKMSGSRSV1>
          <STMTTRNRS>
            <STMTRS>
              <BANKTRANLIST>
                <STMTTRN>
                  <TRNTYPE>CREDIT
                  <DTPOSTED>20261110
                  <TRNAMT>1000.00
                  <MEMO>Pix recebido
                </STMTTRN>
              </BANKTRANLIST>
              <LEDGERBAL>
                <BALAMT>4593.58
              </LEDGERBAL>
            </STMTRS>
          </STMTTRNRS>
        </BANKMSGSRSV1>
      </OFX>
    `;
    const ofxRes = parseStatementText(ofx, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato.ofx',
    });
    expect(ofxRes.detectedClosingBalanceCents).toBe(459358);
    expect(ofxRes.items).toHaveLength(1);

    // Reverse-chronological CSV (latest date first)
    const descCsv = [
      'Data;Historico;Valor;Saldo',
      '30/11/2026;Compra Mercado;-100,00;4.593,58',
      '05/11/2026;Salario;3.000,00;4.693,58',
    ].join('\n');
    const descCsvRes = parseStatementText(descCsv, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato.csv',
    });
    expect(descCsvRes.detectedClosingBalanceCents).toBe(459358);
    expect(descCsvRes.items).toHaveLength(2);

    // PDF / free-text with Saldo inicial (must be ignored) and Saldo final do período
    const pdfText = [
      '01 NOV 2026 a 30 NOV 2026 VALORES EM R$',
      'Saldo inicial 1.000,00',
      'Saldo final do período 4.593,58',
      '10 NOV 2026',
      'Transferência recebida pelo Pix 3.593,58',
    ].join('\n');
    const pdfRes = parseStatementText(pdfText, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'nubank.pdf',
    });
    expect(pdfRes.detectedClosingBalanceCents).toBe(459358);
    expect(pdfRes.items).toHaveLength(1);
  });

  it('identifies future-dated and scheduled/pending bank statement incomes as pending', () => {
    const csv = [
      'Data;Historico;Valor',
      '05/12/2026;Salario Mensal;+4.500,00',
      '10/11/2026;Recebimento Pix a receber cliente;+1.200,00',
      '10/11/2026;Salario recebido;+3.000,00',
    ].join('\n');

    const res = parseStatementText(csv, {
      mode: 'bank_statement',
      categories: SAMPLE_CATEGORIES,
      fileName: 'extrato-futuro.csv',
    });

    expect(res.items).toHaveLength(3);
    expect(res.items[0]).toMatchObject({
      date: '2026-12-05',
      type: 'income',
      status: 'pending',
      amountCents: 450000,
    });
    expect(res.items[1]).toMatchObject({
      date: '2026-11-10',
      type: 'income',
      status: 'pending',
      amountCents: 120000,
    });
    expect(res.items[2]).toMatchObject({
      date: '2026-11-10',
      type: 'income',
      status: 'paid',
      amountCents: 300000,
    });
  });

  it('validates real calendar month lengths (28/29/30/31) in parseFlexibleDate', () => {
    expect(parseFlexibleDate('31/01/2026')).toBe('2026-01-31');
    expect(parseFlexibleDate('28/02/2026')).toBe('2026-02-28');
    expect(parseFlexibleDate('29/02/2024')).toBe('2024-02-29');
    expect(parseFlexibleDate('30/04/2026')).toBe('2026-04-30');
    expect(parseFlexibleDate('31/12/2026')).toBe('2026-12-31');
    expect(parseFlexibleDate('2026-12-31')).toBe('2026-12-31');

    // Impossible calendar dates must be rejected
    expect(parseFlexibleDate('29/02/2026')).toBeNull();
    expect(parseFlexibleDate('31/02/2026')).toBeNull();
    expect(parseFlexibleDate('31/04/2026')).toBeNull();
    expect(parseFlexibleDate('2026-02-30')).toBeNull();
    expect(parseFlexibleDate('2026-13-01')).toBeNull();
  });
});




