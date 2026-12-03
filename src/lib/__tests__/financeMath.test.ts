import { describe, expect, it } from 'vitest';
import {
  addMonthsToDate,
  buildCashflowSeries,
  buildCategoryBreakdown,
  buildRecurrenceDateStr,
  computeAccountBalanceCents,
  computeAccountMovementsDeltaCents,
  computeCardInvoices,
  computeCardLimitBreakdown,
  computeCardUsedLimitCents,
  computeInitialBalanceForTargetCurrentBalanceCents,
  computeInstallmentGroups,
  computeInvoiceMonth,
  computeMonthlySummary,
  computeNetWorth,
  filterActiveRecurrences,
  filterActiveTransactions,
  filterByProfileScope,
  formatMonthLabel,
  formatShortMonth,
  generateTransactionsCSV,
  getDateForInvoiceMonth,
  getDaysInMonth,
  getEffectiveDayOfMonth,
  getTransactionMonthKey,
  parseBRLToCents,
  resolveEntityProfileId,
  resolveRecurrenceTransactionStatus,
  shiftMonth,
  splitInstallmentsInCents,
} from '../financeMath';
import type {
  Account,
  Asset,
  Category,
  CreditCard,
  Debt,
  FinanceProfile,
  InvoicePayment,
  Transaction,
  Transfer,
} from '../../types/finance';

describe('financeMath — Cent-Exact Financial Rules', () => {
  it('parses Brazilian currency strings into exact integer cents', () => {
    expect(parseBRLToCents('1.234,56')).toBe(123456);
    expect(parseBRLToCents('0,01')).toBe(1);
    expect(parseBRLToCents('R$ 500,00')).toBe(50000);
    expect(parseBRLToCents('-250,45')).toBe(-25045);
    expect(parseBRLToCents('199.90')).toBe(19990);
    expect(parseBRLToCents('')).toBe(0);
  });

  it('splits installment totals into exact integer cents with zero drift', () => {
    const parts3 = splitInstallmentsInCents(10000, 3);
    expect(parts3).toEqual([3334, 3333, 3333]);
    expect(parts3.reduce((a, b) => a + b, 0)).toBe(10000);

    const parts7 = splitInstallmentsInCents(25000, 7);
    expect(parts7.reduce((a, b) => a + b, 0)).toBe(25000);
    expect(parts7.length).toBe(7);
  });

  it('clamps month overflow days properly when advancing installment dates', () => {
    expect(addMonthsToDate('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsToDate('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsToDate('2026-11-15', 2)).toBe('2027-01-15');
  });

  it('routes credit card purchases to correct invoice month based on closingDay', () => {
    expect(computeInvoiceMonth('2026-05-09', 10)).toBe('2026-05');
    expect(computeInvoiceMonth('2026-05-10', 10)).toBe('2026-06');
    expect(computeInvoiceMonth('2026-12-20', 15)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('computes account balance excluding pending items, including transfers and invoice payments', () => {
    const accounts: Account[] = [
      {
        id: 'acc_1',
        userId: 'u1',
        name: 'Corrente',
        institution: 'Banco A',
        type: 'checking',
        initialBalanceCents: 100000, // R$ 1.000,00
        color: '#2563EB',
        archived: false,
      },
      {
        id: 'acc_2',
        userId: 'u1',
        name: 'Poupança',
        institution: 'Banco A',
        type: 'savings',
        initialBalanceCents: 50000, // R$ 500,00
        color: '#16A34A',
        archived: false,
      },
    ];

    const transactions: Transaction[] = [
      {
        id: 't1',
        userId: 'u1',
        type: 'income',
        description: 'Salário',
        amountCents: 500000,
        date: '2026-05-05',
        categoryId: 'c_sal',
        paymentMethod: 'account',
        accountId: 'acc_1',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 't2',
        userId: 'u1',
        type: 'expense',
        description: 'Aluguel',
        amountCents: 150000,
        date: '2026-05-10',
        categoryId: 'c_home',
        paymentMethod: 'account',
        accountId: 'acc_1',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 't3',
        userId: 'u1',
        type: 'expense',
        description: 'Conta futura pendente',
        amountCents: 20000,
        date: '2026-05-25',
        categoryId: 'c_home',
        paymentMethod: 'account',
        accountId: 'acc_1',
        cardId: '',
        invoiceMonth: '',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 't4',
        userId: 'u1',
        type: 'expense',
        description: 'Compra no cartão',
        amountCents: 30000,
        date: '2026-05-04',
        categoryId: 'c_food',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-05',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
    ];

    const transfers: Transfer[] = [
      {
        id: 'tr_1',
        userId: 'u1',
        fromAccountId: 'acc_1',
        toAccountId: 'acc_2',
        amountCents: 100000, // R$ 1.000,00 moved from acc_1 to acc_2
        date: '2026-05-12',
        description: 'Reserva mensal',
      },
    ];

    const invoicePayments: InvoicePayment[] = [
      {
        id: 'card_1__2026-05',
        userId: 'u1',
        cardId: 'card_1',
        accountId: 'acc_1',
        invoiceMonth: '2026-05',
        amountCents: 30000,
        paidDate: '2026-05-15',
      },
    ];

    // acc_1: 100000 + 500000 - 150000 - 100000 - 30000 = 320000
    expect(
      computeAccountBalanceCents(accounts[0], transactions, transfers, invoicePayments)
    ).toBe(320000);
    // acc_2: 50000 + 100000 = 150000
    expect(
      computeAccountBalanceCents(accounts[1], transactions, transfers, invoicePayments)
    ).toBe(150000);

    // Monthly summary must NOT count transfer or invoicePayment as income/expense!
    const summary = computeMonthlySummary('2026-05', transactions);
    expect(summary.incomeCents).toBe(500000);
    // Expenses = t2 (150000) + t3 (20000) + t4 (30000) = 200000 (no double counting of invoicePayment!)
    expect(summary.expenseCents).toBe(200000);
    expect(summary.netCents).toBe(300000);
    expect(summary.savingsRatePercent).toBe(60);
  });

  it('computes card invoices, available limits, installment groups, and net worth accurately', () => {
    const cards: CreditCard[] = [
      {
        id: 'card_1',
        userId: 'u1',
        name: 'Principal',
        brand: 'Master',
        limitCents: 200000,
        closingDay: 10,
        dueDay: 17,
        color: '#0F172A',
        archived: false,
      },
    ];

    const accounts: Account[] = [
      {
        id: 'acc_1',
        userId: 'u1',
        name: 'Conta',
        institution: '',
        type: 'checking',
        initialBalanceCents: 500000,
        color: '#2563EB',
        archived: false,
      },
    ];

    const assets: Asset[] = [
      {
        id: 'ast_1',
        userId: 'u1',
        name: 'Tesouro Selic',
        category: 'fixed_income',
        valueCents: 1000000,
        liquidity: 'high',
        notes: '',
      },
    ];

    const debts: Debt[] = [
      {
        id: 'd_1',
        userId: 'u1',
        name: 'Empréstimo',
        creditor: 'Banco B',
        totalCents: 400000,
        remainingCents: 250000,
        monthlyPaymentCents: 50000,
        interestRatePercent: 1.5,
        dueDay: 10,
        status: 'active',
      },
    ];

    const transactions: Transaction[] = [
      {
        id: 'tx_i1',
        userId: 'u1',
        type: 'expense',
        description: 'Monitor (1/2)',
        amountCents: 40000,
        date: '2026-05-05',
        categoryId: 'cat_shop',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-05',
        status: 'pending',
        installmentGroupId: 'inst_1',
        installmentNumber: 1,
        totalInstallments: 2,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_i2',
        userId: 'u1',
        type: 'expense',
        description: 'Monitor (2/2)',
        amountCents: 40000,
        date: '2026-06-05',
        categoryId: 'cat_shop',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-06',
        status: 'pending',
        installmentGroupId: 'inst_1',
        installmentNumber: 2,
        totalInstallments: 2,
        recurrenceId: '',
        notes: '',
      },
    ];

    const invoices = computeCardInvoices(cards, transactions, [], '2026-05-12');
    expect(invoices.length).toBe(2);
    expect(invoices.find((i) => i.invoiceMonth === '2026-05')?.status).toBe('closed');
    expect(invoices.find((i) => i.invoiceMonth === '2026-06')?.status).toBe('open');

    const usedLimit = computeCardUsedLimitCents('card_1', invoices);
    expect(usedLimit).toBe(80000);

    const instGroups = computeInstallmentGroups(transactions);
    expect(instGroups.length).toBe(1);
    expect(instGroups[0].description).toBe('Monitor');
    expect(instGroups[0].remainingCents).toBe(80000);

    const netWorth = computeNetWorth(accounts, assets, debts, transactions, [], [], cards);
    // Gross = 500000 + 1000000 = 1500000
    // Liabilities = 250000 (debt) + 80000 (unpaid invoices) = 330000
    // Net Worth = 1170000
    expect(netWorth.grossAssetsCents).toBe(1500000);
    expect(netWorth.totalLiabilitiesCents).toBe(330000);
    expect(netWorth.netWorthCents).toBe(1170000);
  });

  it('builds cashflow series, category breakdown, and CSV export', () => {
    const categories: Category[] = [
      { id: 'c1', userId: 'u1', name: 'Moradia', type: 'expense', color: '#2563EB', icon: 'Home' },
    ];
    const transactions: Transaction[] = [
      {
        id: 't1',
        userId: 'u1',
        type: 'expense',
        description: 'Aluguel "Casa"',
        amountCents: 120000,
        date: '2026-05-05',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'a1',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
    ];

    const series = buildCashflowSeries(3, '2026-05', transactions);
    expect(series.length).toBe(3);
    expect(series[2].despesas).toBe(1200);

    const breakdown = buildCategoryBreakdown('2026-05', 'expense', transactions, categories);
    expect(breakdown[0].percentage).toBe(100);

    const csv = generateTransactionsCSV(transactions, categories, [], []);
    expect(csv).toContain('"Aluguel ""Casa"""');
    expect(csv).toContain('"-1200,00"');
  });

  it('resolves recurrence dates, automatic paid/pending status, invoice target dates, and income separation', () => {
    // Clamping day 31 across months
    expect(buildRecurrenceDateStr('2026-02', 31)).toBe('2026-02-28');
    expect(buildRecurrenceDateStr('2026-11', 31)).toBe('2026-11-30');
    expect(buildRecurrenceDateStr('2026-12', 5)).toBe('2026-12-05');

    // Automatic paid vs pending comparing against reference today
    expect(resolveRecurrenceTransactionStatus('2026-11-10', '2026-11-27')).toBe('paid');
    expect(resolveRecurrenceTransactionStatus('2026-11-27', '2026-11-27')).toBe('paid');
    expect(resolveRecurrenceTransactionStatus('2026-11-28', '2026-11-27')).toBe('pending');
    expect(resolveRecurrenceTransactionStatus('2026-12-10', '2026-11-27')).toBe('pending');

    // Date mapping for consolidated card spend
    const d1 = getDateForInvoiceMonth('2026-11', 10, '2026-11-27');
    expect(computeInvoiceMonth(d1, 10)).toBe('2026-11');
    const d2 = getDateForInvoiceMonth('2026-11', 1, '2026-11-27');
    expect(computeInvoiceMonth(d2, 1)).toBe('2026-11');

    // Income paid vs pending breakdown
    const txs: Transaction[] = [
      {
        id: 'inc1',
        userId: 'u1',
        type: 'income',
        description: 'Salário',
        amountCents: 300000,
        date: '2026-11-05',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'a1',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'inc2',
        userId: 'u1',
        type: 'income',
        description: 'Freelance pendente',
        amountCents: 150000,
        date: '2026-11-29',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'a1',
        cardId: '',
        invoiceMonth: '',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
    ];
    const summary = computeMonthlySummary('2026-11', txs);
    expect(summary.incomeCents).toBe(450000);
    expect(summary.paidIncomeCents).toBe(300000);
    expect(summary.pendingIncomeCents).toBe(150000);

    const catBreakdown = buildCategoryBreakdown('2026-11', 'income', txs, []);
    expect(catBreakdown[0].paidAmountCents).toBe(300000);
    expect(catBreakdown[0].pendingAmountCents).toBe(150000);
  });

  it('computes card limit breakdown separating monthly spend, active installments, and available limit without double-counting', () => {
    const card: CreditCard = {
      id: 'card_1',
      userId: 'u1',
      name: 'Nubank',
      brand: 'Mastercard',
      limitCents: 300000, // R$ 3.000,00
      closingDay: 10,
      dueDay: 17,
      color: '#7C3AED',
      archived: false,
    };

    const txs: Transaction[] = [
      // Itemized monthly purchase (non-installment) in 2026-11
      {
        id: 'tx_1',
        userId: 'u1',
        type: 'expense',
        description: 'Mercado',
        amountCents: 20000,
        date: '2026-11-03',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-11',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      // Consolidated monthly spend in 2026-11
      {
        id: 'tx_2',
        userId: 'u1',
        type: 'expense',
        description: 'Gasto Total — Nubank',
        amountCents: 30000,
        date: '2026-11-05',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-11',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '[Gasto Total] Gasto consolidado do cartão',
      },
      // Active installment group across 2026-10 (paid), 2026-11 (unpaid), 2026-12 (unpaid), 2027-01 (unpaid)
      {
        id: 'tx_i0',
        userId: 'u1',
        type: 'expense',
        description: 'Notebook (1/4)',
        amountCents: 40000,
        date: '2026-10-05',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-10',
        status: 'paid',
        installmentGroupId: 'inst_nb',
        installmentNumber: 1,
        totalInstallments: 4,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_i1',
        userId: 'u1',
        type: 'expense',
        description: 'Notebook (2/4)',
        amountCents: 40000,
        date: '2026-11-05',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-11',
        status: 'pending',
        installmentGroupId: 'inst_nb',
        installmentNumber: 2,
        totalInstallments: 4,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_i2',
        userId: 'u1',
        type: 'expense',
        description: 'Notebook (3/4)',
        amountCents: 40000,
        date: '2026-12-05',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-12',
        status: 'pending',
        installmentGroupId: 'inst_nb',
        installmentNumber: 3,
        totalInstallments: 4,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_i3',
        userId: 'u1',
        type: 'expense',
        description: 'Notebook (4/4)',
        amountCents: 40000,
        date: '2027-01-05',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2027-01',
        status: 'pending',
        installmentGroupId: 'inst_nb',
        installmentNumber: 4,
        totalInstallments: 4,
        recurrenceId: '',
        notes: '',
      },
    ];

    const invoicePayments: InvoicePayment[] = [
      {
        id: 'card_1__2026-10',
        userId: 'u1',
        cardId: 'card_1',
        accountId: 'acc_1',
        invoiceMonth: '2026-10',
        amountCents: 40000,
        paidDate: '2026-10-17',
      },
    ];

    const invoices = computeCardInvoices([card], txs, invoicePayments, '2026-11-06');
    const breakdown = computeCardLimitBreakdown(card, '2026-11', txs, invoices);

    expect(breakdown.limitCents).toBe(300000);
    expect(breakdown.itemizedMonthlySpendCents).toBe(20000);
    expect(breakdown.consolidatedMonthlySpendCents).toBe(30000);
    expect(breakdown.consolidatedMonthlyTxId).toBe('tx_2');
    // Monthly non-installment spend = 20000 + 30000 = 50000
    expect(breakdown.monthlySpendCents).toBe(50000);
    // Active unpaid installments = 3 x 40000 = 120000 (excludes 2026-10 paid)
    expect(breakdown.activeInstallmentsCents).toBe(120000);
    expect(breakdown.targetMonthInstallmentsCents).toBe(40000);
    expect(breakdown.targetMonthTotalInvoiceCents).toBe(90000);
    expect(breakdown.activeInstallmentGroups).toHaveLength(1);
    expect(breakdown.activeInstallmentGroups[0].description).toBe('Notebook');
    expect(breakdown.activeInstallmentGroups[0].paidCount).toBe(1);
    expect(breakdown.activeInstallmentGroups[0].remainingCents).toBe(120000);
    // Available = 300000 - 50000 - 120000 = 130000
    expect(breakdown.availableLimitCents).toBe(130000);
    expect(breakdown.totalCommittedCents).toBe(computeCardUsedLimitCents('card_1', invoices));
  });

  it('isolates monthly expenses strictly per month even when card purchases or invoice spends are dated in prior month', () => {
    // getDateForInvoiceMonth for Dec on Nov 27 must stay inside December when closingDay > 1
    expect(getDateForInvoiceMonth('2026-12', 10, '2026-11-27')).toBe('2026-12-01');

    const txs: Transaction[] = [
      // Paid November account expense
      {
        id: 'nov_acc',
        userId: 'u1',
        type: 'expense',
        description: 'Aluguel Nov',
        amountCents: 75000,
        date: '2026-11-10',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'a1',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      // Pending November card expense
      {
        id: 'nov_card',
        userId: 'u1',
        type: 'expense',
        description: 'Fatura Nov',
        amountCents: 75000,
        date: '2026-11-01',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-11',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      // December card purchase logged on 2026-11-27 (after closingDay) -> invoiceMonth 2026-12
      {
        id: 'dec_card',
        userId: 'u1',
        type: 'expense',
        description: 'Fatura Dez',
        amountCents: 75000,
        date: '2026-11-27',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_1',
        invoiceMonth: '2026-12',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      // December account recurrence
      {
        id: 'dec_acc',
        userId: 'u1',
        type: 'expense',
        description: 'Aluguel Dez',
        amountCents: 75000,
        date: '2026-12-10',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'a1',
        cardId: '',
        invoiceMonth: '',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
    ];

    expect(getTransactionMonthKey(txs[0])).toBe('2026-11');
    expect(getTransactionMonthKey(txs[2])).toBe('2026-12');

    const novSummary = computeMonthlySummary('2026-11', txs);
    expect(novSummary.expenseCents).toBe(150000);
    expect(novSummary.paidExpenseCents).toBe(75000);
    expect(novSummary.pendingExpenseCents).toBe(75000);

    const decSummary = computeMonthlySummary('2026-12', txs);
    expect(decSummary.expenseCents).toBe(150000);
    expect(decSummary.paidExpenseCents).toBe(0);
    expect(decSummary.pendingExpenseCents).toBe(150000);
  });

  it('excludes orphaned transactions from deleted accounts, cards, and recurrences while preserving archived ones', () => {
    const accounts: Account[] = [
      {
        id: 'acc_active',
        userId: 'u1',
        name: 'Conta Ativa',
        institution: 'Banco',
        type: 'checking',
        initialBalanceCents: 0,
        color: '#2563EB',
        archived: false,
      },
      {
        id: 'acc_archived',
        userId: 'u1',
        name: 'Conta Arquivada',
        institution: 'Banco',
        type: 'checking',
        initialBalanceCents: 0,
        color: '#64748B',
        archived: true,
      },
    ];

    const cards: CreditCard[] = [
      {
        id: 'card_active',
        userId: 'u1',
        name: 'Cartão Ativo',
        brand: 'Visa',
        limitCents: 100000,
        closingDay: 10,
        dueDay: 17,
        color: '#0F172A',
        archived: false,
      },
    ];

    const rawRecurrences = [
      {
        id: 'rec_valid',
        userId: 'u1',
        type: 'expense' as const,
        description: 'Internet',
        amountCents: 10000,
        categoryId: 'c1',
        paymentMethod: 'account' as const,
        accountId: 'acc_active',
        cardId: '',
        dayOfMonth: 10,
        frequency: 'monthly' as const,
        active: true,
        lastGeneratedMonth: '2026-11',
      },
      {
        id: 'rec_from_deleted_acc',
        userId: 'u1',
        type: 'expense' as const,
        description: 'Recorrência órfã',
        amountCents: 75000,
        categoryId: 'c1',
        paymentMethod: 'account' as const,
        accountId: 'acc_deleted',
        cardId: '',
        dayOfMonth: 10,
        frequency: 'monthly' as const,
        active: true,
        lastGeneratedMonth: '2026-11',
      },
    ];

    const activeRecurrences = filterActiveRecurrences(rawRecurrences, accounts, cards);
    expect(activeRecurrences.map((r) => r.id)).toEqual(['rec_valid']);

    const rawTxs: Transaction[] = [
      {
        id: 'tx_valid_acc',
        userId: 'u1',
        type: 'expense',
        description: 'Mercado',
        amountCents: 75000,
        date: '2026-11-10',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'acc_active',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_archived_acc',
        userId: 'u1',
        type: 'expense',
        description: 'Histórico Conta Arquivada',
        amountCents: 15000,
        date: '2026-11-05',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'acc_archived',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_deleted_acc',
        userId: 'u1',
        type: 'expense',
        description: 'Despesa de conta excluída',
        amountCents: 75000,
        date: '2026-11-12',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'acc_deleted',
        cardId: '',
        invoiceMonth: '',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_deleted_card',
        userId: 'u1',
        type: 'expense',
        description: 'Despesa de cartão excluído',
        amountCents: 75000,
        date: '2026-11-14',
        categoryId: 'c1',
        paymentMethod: 'card',
        accountId: '',
        cardId: 'card_deleted',
        invoiceMonth: '2026-11',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '',
      },
      {
        id: 'tx_deleted_rec',
        userId: 'u1',
        type: 'expense',
        description: 'Parcela de recorrência excluída',
        amountCents: 50000,
        date: '2026-11-15',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'acc_active',
        cardId: '',
        invoiceMonth: '',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: 'rec_deleted',
        notes: '',
      },
      {
        id: 'tx_valid_rec',
        userId: 'u1',
        type: 'expense',
        description: 'Internet',
        amountCents: 10000,
        date: '2026-11-10',
        categoryId: 'c1',
        paymentMethod: 'account',
        accountId: 'acc_active',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: 'rec_valid',
        notes: '',
      },
    ];

    const filteredTxs = filterActiveTransactions(rawTxs, accounts, cards, activeRecurrences);
    expect(filteredTxs.map((t) => t.id)).toEqual([
      'tx_valid_acc',
      'tx_archived_acc',
      'tx_valid_rec',
    ]);

    const summary = computeMonthlySummary('2026-11', filteredTxs);
    // Only 75000 + 15000 + 10000 = 100000 (none of the deleted account/card/recurrence expenses!)
    expect(summary.expenseCents).toBe(100000);
    expect(summary.paidExpenseCents).toBe(100000);
    expect(summary.pendingExpenseCents).toBe(0);
  });
});

describe('financeMath — Profile Scoping (Personal, Business & Combined)', () => {
  const profiles: FinanceProfile[] = [
    {
      id: 'prof_personal',
      userId: 'u1',
      name: 'Pessoal',
      kind: 'personal',
      color: '#10b981',
    },
    {
      id: 'prof_business',
      userId: 'u1',
      name: 'Consultoria LTDA',
      kind: 'business',
      color: '#3b82f6',
    },
  ];

  it('resolves missing legacy profileId to the personal profile and preserves explicit profileId', () => {
    expect(resolveEntityProfileId(undefined, profiles)).toBe('prof_personal');
    expect(resolveEntityProfileId('', profiles)).toBe('prof_personal');
    expect(resolveEntityProfileId('prof_business', profiles)).toBe('prof_business');
  });

  it('filters records separately by profileId or returns all in combined ("all") mode', () => {
    const items = [
      { id: 'legacy_tx', amountCents: 1000 }, // missing profileId -> personal
      { id: 'personal_tx', profileId: 'prof_personal', amountCents: 2500 },
      { id: 'business_tx', profileId: 'prof_business', amountCents: 9000 },
    ];

    expect(filterByProfileScope(items, 'all', profiles).map((i) => i.id)).toEqual([
      'legacy_tx',
      'personal_tx',
      'business_tx',
    ]);
    expect(filterByProfileScope(items, 'prof_personal', profiles).map((i) => i.id)).toEqual([
      'legacy_tx',
      'personal_tx',
    ]);
    expect(filterByProfileScope(items, 'prof_business', profiles).map((i) => i.id)).toEqual([
      'business_tx',
    ]);
  });

  it('reconciles initialBalanceCents so importing a monthly statement preserves today real bank balance', () => {
    const account: Account = {
      id: 'acc_pj',
      userId: 'u1',
      profileId: 'prof_business',
      name: 'Nubank Pessoa Jurídica',
      institution: 'Nubank',
      type: 'checking',
      initialBalanceCents: 459358, // User typed R$ 4.593,58 sitting in the bank on 30/11/2026
      color: '#2563EB',
      archived: false,
    };

    const novStatementTxs: Transaction[] = [
      {
        id: 'imp_1',
        userId: 'u1',
        profileId: 'prof_business',
        type: 'income',
        description: 'Recebimento Pix',
        amountCents: 600000, // +R$ 6.000,00
        date: '2026-11-08',
        categoryId: 'c_inc',
        paymentMethod: 'account',
        accountId: 'acc_pj',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: 'Importado de extrato',
      },
      {
        id: 'imp_2',
        userId: 'u1',
        profileId: 'prof_business',
        type: 'expense',
        description: 'Fornecedor',
        amountCents: 350000, // -R$ 3.500,00
        date: '2026-11-18',
        categoryId: 'c_exp',
        paymentMethod: 'account',
        accountId: 'acc_pj',
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: 'Importado de extrato',
      },
      {
        id: 'imp_pending',
        userId: 'u1',
        profileId: 'prof_business',
        type: 'expense',
        description: 'Boleto agendado',
        amountCents: 50000, // pending does NOT affect settled account balance
        date: '2026-11-30',
        categoryId: 'c_exp',
        paymentMethod: 'account',
        accountId: 'acc_pj',
        cardId: '',
        invoiceMonth: '',
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: 'Importado de extrato',
      },
    ];

    expect(computeAccountMovementsDeltaCents('acc_pj', novStatementTxs, [], [])).toBe(250000);

    // Reconcile initial balance to preserve R$ 4.593,58 after importing November statement
    const reconciledInitial = computeInitialBalanceForTargetCurrentBalanceCents(
      459358,
      'acc_pj',
      novStatementTxs,
      [],
      []
    );
    expect(reconciledInitial).toBe(209358); // True closing balance on 31/10/2026

    const updatedAccount: Account = { ...account, initialBalanceCents: reconciledInitial };
    expect(computeAccountBalanceCents(updatedAccount, novStatementTxs, [], [])).toBe(459358);

    // Monthly reports still accurately reflect November's full income and expenses
    const summary = computeMonthlySummary('2026-11', novStatementTxs);
    expect(summary.incomeCents).toBe(600000);
    expect(summary.expenseCents).toBe(400000);
    expect(summary.paidExpenseCents).toBe(350000);
  });

  it('handles full 1..31 calendar day range across 28, 29 (leap), 30, and 31-day months', () => {
    // Exact month lengths
    expect(getDaysInMonth('2026-01')).toBe(31);
    expect(getDaysInMonth('2026-02')).toBe(28);
    expect(getDaysInMonth('2024-02')).toBe(29);
    expect(getDaysInMonth('2028-02')).toBe(29);
    expect(getDaysInMonth('2026-04')).toBe(30);
    expect(getDaysInMonth('2026-11')).toBe(30);
    expect(getDaysInMonth('2026-12')).toBe(31);

    // Effective day clamping for days 29, 30, 31
    expect(getEffectiveDayOfMonth('2026-01', 31)).toBe(31);
    expect(getEffectiveDayOfMonth('2026-02', 31)).toBe(28);
    expect(getEffectiveDayOfMonth('2024-02', 31)).toBe(29);
    expect(getEffectiveDayOfMonth('2024-02', 29)).toBe(29);
    expect(getEffectiveDayOfMonth('2026-04', 31)).toBe(30);
    expect(getEffectiveDayOfMonth('2026-12', 31)).toBe(31);

    // Card closingDay = 31 rolls over on day 31 in 31-day months, day 30 in 30-day months, day 28/29 in Feb
    expect(computeInvoiceMonth('2026-01-30', 31)).toBe('2026-01');
    expect(computeInvoiceMonth('2026-01-31', 31)).toBe('2026-02');
    expect(computeInvoiceMonth('2026-02-27', 31)).toBe('2026-02');
    expect(computeInvoiceMonth('2026-02-28', 31)).toBe('2026-03');
    expect(computeInvoiceMonth('2024-02-28', 29)).toBe('2024-02');
    expect(computeInvoiceMonth('2024-02-29', 29)).toBe('2024-03');
    expect(computeInvoiceMonth('2026-04-29', 30)).toBe('2026-04');
    expect(computeInvoiceMonth('2026-04-30', 30)).toBe('2026-05');
    expect(computeInvoiceMonth('2026-12-30', 31)).toBe('2026-12');
    expect(computeInvoiceMonth('2026-12-31', 31)).toBe('2027-01');

    // Invoice status closes properly on Feb 28 for a card with closingDay = 31
    const card31: CreditCard = {
      id: 'card_31',
      userId: 'u1',
      name: 'Cartão 31',
      brand: 'Visa',
      limitCents: 500000,
      closingDay: 31,
      dueDay: 31,
      color: '#2563EB',
      archived: false,
    };
    const febTx: Transaction = {
      id: 'tx_feb',
      userId: 'u1',
      type: 'expense',
      description: 'Compra Fevereiro',
      amountCents: 10000,
      date: '2026-02-15',
      categoryId: 'cat_1',
      paymentMethod: 'card',
      accountId: '',
      cardId: 'card_31',
      invoiceMonth: '2026-02',
      status: 'pending',
      installmentGroupId: '',
      installmentNumber: 1,
      totalInstallments: 1,
      recurrenceId: '',
      notes: '',
    };
    const invBeforeClose = computeCardInvoices([card31], [febTx], [], '2026-02-27');
    expect(invBeforeClose[0].status).toBe('open');
    const invOnClose = computeCardInvoices([card31], [febTx], [], '2026-02-28');
    expect(invOnClose[0].status).toBe('closed');

    // Defensive handling against empty/malformed inputs never throws RangeError
    expect(formatMonthLabel('')).toBe('');
    expect(formatShortMonth('')).toBe('');
    expect(shiftMonth('', 1)).toMatch(/^\d{4}-\d{2}$/);
    expect(addMonthsToDate('', 1)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(buildRecurrenceDateStr('', 31)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('neutralizes spreadsheet formula triggers in CSV text columns while keeping numeric expense values intact', () => {
    const csv = generateTransactionsCSV(
      [
        {
          id: 'tx_formula_1',
          userId: 'u1',
          type: 'expense',
          description: '=CMD|\'/C calc\'!A0',
          amountCents: 15000,
          date: '2026-12-03',
          categoryId: 'cat_1',
          paymentMethod: 'account',
          accountId: 'acc_1',
          cardId: '',
          invoiceMonth: '',
          status: 'paid',
          installmentGroupId: '',
          installmentNumber: 1,
          totalInstallments: 1,
          recurrenceId: '',
          notes: '+SUM(A1:A2)',
        },
        {
          id: 'tx_formula_2',
          userId: 'u1',
          type: 'income',
          description: '@HYPERLINK("https://example.com")',
          amountCents: 25000,
          date: '2026-12-02',
          categoryId: 'cat_1',
          paymentMethod: 'account',
          accountId: 'acc_1',
          cardId: '',
          invoiceMonth: '',
          status: 'paid',
          installmentGroupId: '',
          installmentNumber: 1,
          totalInstallments: 1,
          recurrenceId: '',
          notes: '-2+3',
        },
      ],
      [{ id: 'cat_1', userId: 'u1', name: '=Categoria', type: 'expense', color: '#2563EB', icon: 'Tag' }],
      [
        {
          id: 'acc_1',
          userId: 'u1',
          name: 'Conta Principal',
          institution: 'Banco',
          type: 'checking',
          initialBalanceCents: 0,
          color: '#2563EB',
          archived: false,
        },
      ],
      []
    );

    expect(csv).toContain(`"'=CMD|'/C calc'!A0"`);
    expect(csv).toContain(`"'+SUM(A1:A2)"`);
    expect(csv).toContain(`"'=Categoria"`);
    expect(csv).toContain(`"'@HYPERLINK(""https://example.com"")"`);
    expect(csv).toContain(`"'-2+3"`);
    // Signed numeric expense column stays a clean number (no apostrophe prefix)
    expect(csv).toContain('"-150,00"');
    expect(csv).toContain('"250,00"');
  });
});



