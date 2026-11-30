import { describe, expect, it } from 'vitest';
import {
  markDuplicateCandidates,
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
});

