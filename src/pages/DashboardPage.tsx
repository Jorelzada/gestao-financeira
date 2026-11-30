import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Clock,
  CreditCard as CardIcon,
  Landmark,
  Moon,
  Plus,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NavSection } from '../components/AppShell';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  buildCashflowSeries,
  buildCategoryBreakdown,
  computeAccountBalanceCents,
  computeCardInvoices,
  computeMonthlySummary,
  computeNetWorth,
  formatCentsToBRL,
  formatDateBR,
  formatMonthLabel,
  formatShortMonth,
  getCurrentMonthKey,
  getTodayDateStr,
  getTransactionMonthKey,
} from '../lib/financeMath';
import type { DashboardWidgetId } from '../types/finance';
import type { TransactionsFilterPreset } from './TransactionsPage';

interface DashboardPageProps {
  onNavigate: (section: NavSection) => void;
  onNavigateToTransactions?: (preset: TransactionsFilterPreset) => void;
  onNewTransaction: () => void;
}

export function DashboardPage({
  onNavigate,
  onNavigateToTransactions,
  onNewTransaction,
}: DashboardPageProps) {
  const {
    loading,
    activeMonth,
    setActiveMonth,
    accounts,
    categories,
    cards,
    transactions,
    transfers,
    invoicePayments,
    budgets,
    debts,
    assets,
    studioPrefs,
    designTokens,
    theme,
    setThemeMode,
  } = useFinanceData();

  const [viewMode, setViewMode] = useState<'month' | 'day'>('month');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateStr());

  const currentRealMonth = getCurrentMonthKey();
  const todayStr = getTodayDateStr();

  if (loading) {
    return (
      <div className="gf-stack-gap">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gf-grid-gap">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 gf-card gf-surface-secondary" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gf-grid-gap">
          <div className="lg:col-span-8 h-80 gf-card gf-surface-secondary" />
          <div className="lg:col-span-4 h-80 gf-card gf-surface-secondary" />
        </div>
      </div>
    );
  }

  const targetMonth = viewMode === 'day' && selectedDate ? selectedDate.slice(0, 7) : activeMonth;
  const isDayMode = viewMode === 'day' && Boolean(selectedDate);
  const periodShortLabel = isDayMode ? formatDateBR(selectedDate) : formatShortMonth(activeMonth);
  const periodFullLabel = isDayMode ? formatDateBR(selectedDate) : formatMonthLabel(activeMonth);

  const catMap = new Map(categories.map((c) => [c.id, c]));

  const summary = (() => {
    if (!isDayMode) {
      return computeMonthlySummary(activeMonth, transactions);
    }
    let incomeCents = 0;
    let paidIncomeCents = 0;
    let pendingIncomeCents = 0;
    let expenseCents = 0;
    let paidExpenseCents = 0;
    let pendingExpenseCents = 0;
    for (const tx of transactions) {
      if (tx.date !== selectedDate) continue;
      if (tx.type === 'income') {
        incomeCents += tx.amountCents;
        if (tx.status === 'paid') paidIncomeCents += tx.amountCents;
        else pendingIncomeCents += tx.amountCents;
      } else {
        expenseCents += tx.amountCents;
        if (tx.status === 'paid') paidExpenseCents += tx.amountCents;
        else pendingExpenseCents += tx.amountCents;
      }
    }
    return {
      incomeCents,
      paidIncomeCents,
      pendingIncomeCents,
      expenseCents,
      paidExpenseCents,
      pendingExpenseCents,
      netCents: incomeCents - expenseCents,
      savingsRatePercent:
        incomeCents > 0 ? Math.round(((incomeCents - expenseCents) / incomeCents) * 100) : 0,
    };
  })();

  const netWorth = computeNetWorth(
    accounts,
    assets,
    debts,
    transactions,
    transfers,
    invoicePayments,
    cards
  );
  const cashflowSeries = buildCashflowSeries(6, targetMonth, transactions);

  const expenseBreakdown = (() => {
    if (!isDayMode) {
      return buildCategoryBreakdown(activeMonth, 'expense', transactions, categories);
    }
    const dayExpenses = transactions.filter(
      (tx) => tx.date === selectedDate && tx.type === 'expense'
    );
    const total = dayExpenses.reduce((acc, tx) => acc + tx.amountCents, 0);
    const byCat = new Map<string, number>();
    for (const tx of dayExpenses) {
      byCat.set(tx.categoryId, (byCat.get(tx.categoryId) ?? 0) + tx.amountCents);
    }
    return Array.from(byCat.entries())
      .map(([categoryId, amountCents]) => {
        const cat = catMap.get(categoryId);
        return {
          categoryId,
          name: cat?.name ?? 'Outros',
          color: cat?.color ?? '#64748b',
          amountCents,
          paidAmountCents: 0,
          pendingAmountCents: 0,
          amountBRL: amountCents / 100,
          percentage: total > 0 ? Math.round((amountCents / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.amountCents - a.amountCents);
  })();

  const invoices = computeCardInvoices(cards, transactions, invoicePayments);
  const openInvoices = invoices.filter((inv) => inv.status !== 'paid');
  const periodTransactions = transactions
    .filter((tx) =>
      isDayMode ? tx.date === selectedDate : getTransactionMonthKey(tx) === activeMonth
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const allPendingIncomes = transactions.filter(
    (tx) => tx.type === 'income' && tx.status === 'pending'
  );
  const totalPendingIncomeCents = allPendingIncomes.reduce(
    (sum, tx) => sum + tx.amountCents,
    0
  );
  const hasOtherMonthPendingIncomes =
    totalPendingIncomeCents > summary.pendingIncomeCents;

  const openPendingIncomesView = () => {
    if (onNavigateToTransactions) {
      onNavigateToTransactions({
        typeFilter: 'income',
        statusFilter: 'pending',
        periodMode: summary.pendingIncomeCents > 0 && !hasOtherMonthPendingIncomes ? 'active_month' : 'all',
      });
    } else {
      onNavigate('transactions');
    }
  };

  const monthBudgets = budgets.filter((b) => b.month === targetMonth);

  const spentByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (getTransactionMonthKey(tx) === targetMonth && tx.type === 'expense') {
      spentByCategory.set(
        tx.categoryId,
        (spentByCategory.get(tx.categoryId) ?? 0) + tx.amountCents
      );
    }
  }

  const isMinimal = studioPrefs.dashboard.layoutMode === 'minimal';
  const hiddenSet = new Set(studioPrefs.dashboard.hiddenWidgets);
  const visibleWidgets = studioPrefs.dashboard.widgetOrder.filter(
    (id) => !hiddenSet.has(id)
  );

  const chartRadius: [number, number, number, number] = [
    designTokens.barRadiusPx,
    designTokens.barRadiusPx,
    0,
    0,
  ];
  const barOpacity = studioPrefs.charts.style === 'soft' ? 0.85 : 1;

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: designTokens.surface,
    borderColor: designTokens.border,
    color: designTokens.foreground,
    borderRadius: 'var(--gf-radius-control)',
    fontSize: '12px',
  };

  const renderWidget = (widgetId: DashboardWidgetId): React.ReactNode => {
    switch (widgetId) {
      case 'kpis':
        return (
          <section
            key="kpis"
            className="lg:col-span-12 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gf-grid-gap"
          >
            <div className="gf-card gf-card-pad">
              <div className="flex items-center justify-between text-xs gf-text-muted">
                <span>Saldo em Contas</span>
                <Wallet className="w-4 h-4 gf-text-primary" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums gf-text">
                {formatCentsToBRL(netWorth.accountsTotalCents)}
              </p>
              {!isMinimal && (
                <p className="mt-1 text-xs gf-text-muted">
                  {accounts.filter((a) => !a.archived).length} conta(s) ativa(s)
                </p>
              )}
            </div>

            <div className="gf-card gf-card-pad">
              <div className="flex items-center justify-between text-xs gf-text-muted">
                <span>
                  {isDayMode ? 'Receitas do Dia' : 'Receitas do Mês'} ({periodShortLabel})
                </span>
                <ArrowUpRight className="w-4 h-4 gf-text-success" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums gf-text-success">
                {formatCentsToBRL(summary.incomeCents)}
              </p>
              {!isMinimal && (
                <div className="mt-1.5 space-y-1 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="gf-text-success font-medium">
                      Recebida: {formatCentsToBRL(summary.paidIncomeCents)}
                    </span>
                    <button
                      type="button"
                      onClick={openPendingIncomesView}
                      className="gf-text-warning font-medium hover:underline text-right"
                      title="Ver receitas pendentes (a receber)"
                    >
                      Pendente: {formatCentsToBRL(summary.pendingIncomeCents)}
                    </button>
                  </div>
                  {hasOtherMonthPendingIncomes && (
                    <button
                      type="button"
                      onClick={openPendingIncomesView}
                      className="w-full text-left text-[11px] gf-text-warning hover:underline flex items-center gap-1"
                    >
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        Total a receber (geral): {formatCentsToBRL(totalPendingIncomeCents)} ({allPendingIncomes.length})
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="gf-card gf-card-pad">
              <div className="flex items-center justify-between text-xs gf-text-muted">
                <span>
                  {isDayMode ? 'Despesas do Dia' : 'Despesas do Mês'} ({periodShortLabel})
                </span>
                <ArrowDownRight className="w-4 h-4 gf-text-danger" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums gf-text-danger">
                {formatCentsToBRL(summary.expenseCents)}
              </p>
              {!isMinimal && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs tabular-nums gf-text-muted">
                  <span>Pagas: {formatCentsToBRL(summary.paidExpenseCents)}</span>
                  <span>Resultado: {formatCentsToBRL(summary.netCents)}</span>
                </div>
              )}
            </div>

            <div className="gf-card gf-card-pad">
              <div className="flex items-center justify-between text-xs gf-text-muted">
                <span>Patrimônio Líquido</span>
                <TrendingUp className="w-4 h-4 gf-text-primary" />
              </div>
              <p
                className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                  netWorth.netWorthCents >= 0 ? 'gf-text' : 'gf-text-danger'
                }`}
              >
                {formatCentsToBRL(netWorth.netWorthCents)}
              </p>
              {!isMinimal && (
                <p className="mt-1 text-xs gf-text-muted tabular-nums">
                  Faturas em aberto: {formatCentsToBRL(netWorth.unpaidInvoicesCents)}
                </p>
              )}
            </div>
          </section>
        );

      case 'cashflow':
        return (
          <div
            key="cashflow"
            className={`${
              hiddenSet.has('category_breakdown') ? 'lg:col-span-12' : 'lg:col-span-8'
            } gf-card gf-card-pad flex flex-col`}
          >
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-sm font-semibold gf-text">
                  Fluxo de Caixa (Últimos 6 Meses)
                </h2>
                {!isMinimal && (
                  <p className="text-xs gf-text-muted">
                    Receitas vs. Despesas — transferências e pagamentos de fatura não são duplicados
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium gf-text-primary hover:underline whitespace-nowrap"
              >
                Ver relatórios
              </button>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashflowSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  {studioPrefs.charts.showGrid && (
                    <CartesianGrid strokeDasharray="3 3" stroke={designTokens.gridColor} />
                  )}
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: designTokens.mutedForeground }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: designTokens.mutedForeground }}
                    tickFormatter={(v) => `R$ ${Number(v).toLocaleString('pt-BR')}`}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) =>
                      new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(Number(value ?? 0))
                    }
                  />
                  {studioPrefs.charts.showLegend && <Legend />}
                  <Bar
                    dataKey="receitasRecebidas"
                    name="Receitas Recebidas"
                    stackId="income"
                    fill={designTokens.incomeColor}
                    fillOpacity={barOpacity}
                    radius={chartRadius}
                  />
                  <Bar
                    dataKey="receitasPendentes"
                    name="Receitas Pendentes (A receber)"
                    stackId="income"
                    fill={designTokens.warning}
                    fillOpacity={barOpacity}
                    radius={chartRadius}
                  />
                  <Bar
                    dataKey="despesas"
                    name="Despesas"
                    fill={designTokens.expenseColor}
                    fillOpacity={barOpacity}
                    radius={chartRadius}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );

      case 'category_breakdown':
        return (
          <div
            key="category_breakdown"
            className={`${
              hiddenSet.has('cashflow') ? 'lg:col-span-12' : 'lg:col-span-4'
            } gf-card gf-card-pad flex flex-col`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold gf-text">
                  Despesas por Categoria
                </h2>
                {!isMinimal && (
                  <p className="text-xs gf-text-muted">
                    {periodFullLabel}
                  </p>
                )}
              </div>
            </div>

            {expenseBreakdown.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-3">
                <p className="text-sm gf-text-muted">
                  {isDayMode
                    ? 'Nenhuma despesa registrada neste dia.'
                    : 'Nenhuma despesa registrada neste mês.'}
                </p>
                <button
                  type="button"
                  onClick={onNewTransaction}
                  className="gf-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Registrar Lançamento
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={expenseBreakdown}
                        dataKey="amountBRL"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={72}
                        paddingAngle={2}
                      >
                        {expenseBreakdown.map((entry, idx) => (
                          <Cell
                            key={entry.categoryId}
                            fill={
                              studioPrefs.charts.palette === 'financial'
                                ? entry.color
                                : designTokens.charts[idx % designTokens.charts.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value) =>
                          new Intl.NumberFormat('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          }).format(Number(value ?? 0))
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                  {expenseBreakdown.slice(0, 5).map((item, idx) => {
                    const swatchColor =
                      studioPrefs.charts.palette === 'financial'
                        ? item.color
                        : designTokens.charts[idx % designTokens.charts.length];
                    return (
                      <div
                        key={item.categoryId}
                        className="flex items-center justify-between text-xs gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: swatchColor }}
                          />
                          <span className="gf-text-muted truncate">{item.name}</span>
                        </div>
                        <span className="font-mono tabular-nums gf-text shrink-0">
                          {item.percentage}% · {formatCentsToBRL(item.amountCents)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );

      case 'recent_transactions':
        return (
          <div
            key="recent_transactions"
            className={`${
              hiddenSet.has('accounts_summary') ? 'lg:col-span-12' : 'lg:col-span-7'
            } gf-card gf-card-pad`}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold gf-text">
                {isDayMode
                  ? `Lançamentos de ${formatDateBR(selectedDate)}`
                  : 'Últimos Lançamentos do Mês'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-xs font-medium gf-text-primary hover:underline"
              >
                Ver todos
              </button>
            </div>

            {periodTransactions.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm gf-text-muted">
                  Nenhum lançamento encontrado em {periodFullLabel}.
                </p>
                <button
                  type="button"
                  onClick={onNewTransaction}
                  className="gf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Criar primeiro lançamento
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="gf-table text-sm">
                  <thead>
                    <tr className="text-xs">
                      <th className="px-2">Data</th>
                      <th className="px-2">Descrição</th>
                      {!isMinimal && <th className="px-2">Categoria</th>}
                      <th className="px-2">Status</th>
                      <th className="px-2 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodTransactions.map((tx) => {
                      const cat = catMap.get(tx.categoryId);
                      const isPendingIncome = tx.type === 'income' && tx.status === 'pending';
                      const statusLabel =
                        tx.status === 'paid'
                          ? tx.type === 'income'
                            ? 'Recebida'
                            : 'Paga'
                          : tx.type === 'income'
                            ? 'A receber'
                            : 'A pagar';
                      return (
                        <tr key={tx.id}>
                          <td className="px-2 text-xs gf-text-muted tabular-nums whitespace-nowrap">
                            {formatDateBR(tx.date)}
                          </td>
                          <td className="px-2 font-medium gf-text truncate max-w-[180px]">
                            {tx.description}
                          </td>
                          {!isMinimal && (
                            <td className="px-2 text-xs gf-text-muted whitespace-nowrap">
                              {cat?.name ?? 'Outros'}
                            </td>
                          )}
                          <td className="px-2 text-xs font-medium whitespace-nowrap">
                            {isPendingIncome ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded gf-bg-warning-soft gf-text-warning">
                                <Clock className="w-3 h-3" />
                                {statusLabel}
                              </span>
                            ) : (
                              <span
                                className={
                                  tx.status === 'paid' ? 'gf-text-success' : 'gf-text-warning'
                                }
                              >
                                {statusLabel}
                              </span>
                            )}
                          </td>
                          <td
                            className={`px-2 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                              isPendingIncome
                                ? 'gf-text-warning'
                                : tx.type === 'income'
                                  ? 'gf-text-success'
                                  : 'gf-text-danger'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatCentsToBRL(tx.amountCents)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {allPendingIncomes.length > 0 &&
              !periodTransactions.some((t) => t.type === 'income' && t.status === 'pending') && (
                <div className="mt-4 pt-3 border-t gf-border-base flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 gf-text-warning font-medium">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    {allPendingIncomes.length}{' '}
                    {allPendingIncomes.length === 1
                      ? 'receita pendente a receber'
                      : 'receitas pendentes a receber'}{' '}
                    ({formatCentsToBRL(totalPendingIncomeCents)})
                  </span>
                  <button
                    type="button"
                    onClick={openPendingIncomesView}
                    className="text-xs font-medium gf-text-primary hover:underline whitespace-nowrap"
                  >
                    Ver receitas pendentes
                  </button>
                </div>
              )}
          </div>
        );

      case 'accounts_summary':
        return (
          <div
            key="accounts_summary"
            className={`${
              hiddenSet.has('recent_transactions') ? 'lg:col-span-12' : 'lg:col-span-5'
            } gf-card gf-card-pad`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 gf-text-primary" />
                <h2 className="text-sm font-semibold gf-text">
                  Saldos por Conta
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="text-xs font-medium gf-text-primary hover:underline"
              >
                Gerenciar
              </button>
            </div>
            <div className="divide-y gf-border-base">
              {accounts
                .filter((a) => !a.archived)
                .slice(0, 5)
                .map((acc) => {
                  const bal = computeAccountBalanceCents(
                    acc,
                    transactions,
                    transfers,
                    invoicePayments
                  );
                  return (
                    <div
                      key={acc.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium gf-text truncate">{acc.name}</p>
                        {!isMinimal && (
                          <p className="text-xs gf-text-muted truncate">
                            {acc.institution || 'Conta financeira'}
                          </p>
                        )}
                      </div>
                      <span
                        className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                          bal >= 0 ? 'gf-text' : 'gf-text-danger'
                        }`}
                      >
                        {formatCentsToBRL(bal)}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        );

      case 'invoices_budgets':
        return (
          <div
            key="invoices_budgets"
            className="lg:col-span-12 gf-card gf-card-pad space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CardIcon className="w-4 h-4 gf-text-primary" />
                <h2 className="text-sm font-semibold gf-text">
                  Faturas e Orçamentos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="text-xs font-medium gf-text-primary hover:underline"
              >
                Abrir faturas
              </button>
            </div>

            {openInvoices.length === 0 && monthBudgets.length === 0 ? (
              <p className="text-xs gf-text-muted">
                Nenhuma fatura em aberto ou orçamento configurado para este mês.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gf-grid-gap">
                <div className="space-y-2.5">
                  {openInvoices.length === 0 ? (
                    <p className="text-xs gf-text-muted">
                      Nenhuma fatura pendente no momento.
                    </p>
                  ) : (
                    openInvoices.slice(0, 4).map((inv) => (
                      <div
                        key={inv.key}
                        className="flex items-center justify-between text-xs gap-2 p-2.5 rounded-lg gf-surface-secondary border gf-border-base"
                      >
                        <span className="gf-text truncate">
                          {inv.cardName} · {inv.invoiceMonth} (
                          {inv.status === 'closed' ? 'Fechada' : 'Aberta'})
                        </span>
                        <span className="font-mono tabular-nums font-semibold gf-text">
                          {formatCentsToBRL(inv.totalCents)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-3">
                  {monthBudgets.length === 0 ? (
                    <p className="text-xs gf-text-muted">
                      Nenhum orçamento definido para {formatMonthLabel(targetMonth)}.
                    </p>
                  ) : (
                    monthBudgets.slice(0, 4).map((b) => {
                      const cat = catMap.get(b.categoryId);
                      const spent = spentByCategory.get(b.categoryId) ?? 0;
                      const pct = Math.min(100, Math.round((spent / b.limitCents) * 100));
                      const exceeded = spent > b.limitCents;
                      return (
                        <div key={b.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="gf-text">
                              Orçamento: {cat?.name ?? 'Categoria'}
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                exceeded ? 'gf-text-danger font-semibold' : 'gf-text-muted'
                              }`}
                            >
                              {formatCentsToBRL(spent)} / {formatCentsToBRL(b.limitCents)}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full gf-surface-secondary overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: exceeded
                                  ? designTokens.danger
                                  : pct >= 80
                                    ? designTokens.warning
                                    : designTokens.success,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      {/* Period Selector Bar (Month or Specific Day) */}
      <div className="gf-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs gf-text-muted">
          <Calendar className="w-4 h-4 gf-text-primary shrink-0" />
          <span>
            Visualizando:{' '}
            <strong className="gf-text font-semibold">{periodFullLabel}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 gf-segmented">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'month' ? 'gf-segmented-active' : 'gf-text-muted'
              }`}
            >
              Por mês
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('day');
                if (!selectedDate) setSelectedDate(todayStr);
              }}
              className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'day' ? 'gf-segmented-active' : 'gf-text-muted'
              }`}
            >
              Dia específico
            </button>
          </div>

          {viewMode === 'month' ? (
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={activeMonth}
                onChange={(e) => {
                  if (e.target.value) setActiveMonth(e.target.value);
                }}
                aria-label="Selecionar mês no dashboard"
                className="gf-input px-3 py-1.5 text-xs font-medium tabular-nums"
              />
              {activeMonth !== currentRealMonth && (
                <button
                  type="button"
                  onClick={() => setActiveMonth(currentRealMonth)}
                  className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                >
                  Mês atual
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDate(e.target.value);
                    setActiveMonth(e.target.value.slice(0, 7));
                  }
                }}
                aria-label="Selecionar dia específico no dashboard"
                className="gf-input px-3 py-1.5 text-xs font-medium tabular-nums"
              />
              {selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(todayStr);
                    setActiveMonth(todayStr.slice(0, 7));
                  }}
                  className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                >
                  Hoje
                </button>
              )}
            </div>
          )}

          <div className="flex items-center p-1 gf-segmented" role="group" aria-label="Tema claro ou escuro">
            <button
              type="button"
              onClick={() => setThemeMode('light')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'light' ? 'gf-segmented-active' : 'gf-text-muted hover:gf-text'
              }`}
              aria-pressed={theme === 'light'}
            >
              <Sun className="w-3.5 h-3.5" />
              Claro
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('dark')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'dark' ? 'gf-segmented-active' : 'gf-text-muted hover:gf-text'
              }`}
              aria-pressed={theme === 'dark'}
            >
              <Moon className="w-3.5 h-3.5" />
              Escuro
            </button>
          </div>
        </div>
      </div>

      {visibleWidgets.length === 0 ? (
        <div className="gf-card gf-card-pad text-center py-12 space-y-3">
          <p className="text-sm gf-text-muted">
            Todos os blocos do dashboard estão ocultos nas suas preferências.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('personalization')}
            className="gf-btn-primary px-4 py-2 text-xs font-semibold"
          >
            Configurar blocos em Personalizar aparência
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gf-grid-gap">
          {visibleWidgets.map((wid) => renderWidget(wid))}
        </div>
      )}
    </div>
  );
}
