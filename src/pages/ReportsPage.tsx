import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileJson } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  buildCashflowSeries,
  buildCategoryBreakdown,
  computeMonthlySummary,
  formatCentsToBRL,
  formatMonthLabel,
  generateTransactionsCSV,
  getTransactionMonthKey,
} from '../lib/financeMath';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const {
    activeMonth,
    transactions,
    categories,
    accounts,
    cards,
    transfers,
    invoicePayments,
    budgets,
    goals,
    debts,
    assets,
    recurrences,
    studioPrefs,
    designTokens,
  } = useFinanceData();

  const [monthsRange, setMonthsRange] = useState<6 | 12>(12);

  const summary = computeMonthlySummary(activeMonth, transactions);
  const series = buildCashflowSeries(monthsRange, activeMonth, transactions);
  const expenseCategories = buildCategoryBreakdown(
    activeMonth,
    'expense',
    transactions,
    categories
  );
  const incomeCategories = buildCategoryBreakdown(
    activeMonth,
    'income',
    transactions,
    categories
  );

  const cardExpenseCents = transactions
    .filter(
      (tx) =>
        getTransactionMonthKey(tx) === activeMonth &&
        tx.type === 'expense' &&
        tx.paymentMethod === 'card'
    )
    .reduce((s, t) => s + t.amountCents, 0);

  const accountExpenseCents = transactions
    .filter(
      (tx) =>
        getTransactionMonthKey(tx) === activeMonth &&
        tx.type === 'expense' &&
        tx.paymentMethod === 'account'
    )
    .reduce((s, t) => s + t.amountCents, 0);

  const allPendingIncomes = transactions.filter(
    (tx) => tx.type === 'income' && tx.status === 'pending'
  );
  const totalPendingIncomeCents = allPendingIncomes.reduce(
    (sum, t) => sum + t.amountCents,
    0
  );

  const handleExportCSV = () => {
    const csv = generateTransactionsCSV(transactions, categories, accounts, cards);
    triggerDownload(`gestao-financeira-lancamentos-${activeMonth}.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const handleExportJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      currency: 'BRL',
      accounts,
      categories,
      cards,
      transactions,
      transfers,
      invoicePayments,
      recurrences,
      budgets,
      goals,
      debts,
      assets,
    };
    triggerDownload(
      `gestao-financeira-backup-${activeMonth}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
  };

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: designTokens.surface,
    borderColor: designTokens.border,
    color: designTokens.foreground,
    borderRadius: 'var(--gf-radius-control)',
    fontSize: '12px',
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      {/* Export Bar */}
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold gf-text">
            Exportação de Dados Financeiros
          </h2>
          <p className="text-xs gf-text-muted mt-0.5">
            Exporte seus lançamentos para planilhas (CSV compatível com Excel) ou gere um backup completo em JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <MonthNavigator />
          <button
            type="button"
            onClick={handleExportCSV}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Exportar CSV ({transactions.length})
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            className="gf-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <FileJson className="w-4 h-4" />
            Backup JSON
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gf-grid-gap">
        <div className="gf-card p-4">
          <p className="text-xs gf-text-muted">
            Receitas Recebidas ({formatMonthLabel(activeMonth)})
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-success">
            {formatCentsToBRL(summary.paidIncomeCents)}
          </p>
        </div>
        <div className="gf-card p-4">
          <p className="text-xs gf-text-muted">
            Receitas Pendentes (A receber)
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-warning">
            {formatCentsToBRL(summary.pendingIncomeCents)}
          </p>
          {totalPendingIncomeCents > summary.pendingIncomeCents && (
            <p className="mt-1 text-[11px] gf-text-warning tabular-nums">
              Total geral (todos os meses): {formatCentsToBRL(totalPendingIncomeCents)} ({allPendingIncomes.length})
            </p>
          )}
        </div>
        <div className="gf-card p-4">
          <p className="text-xs gf-text-muted">
            Taxa de Poupança ({formatMonthLabel(activeMonth)})
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text">
            {summary.savingsRatePercent}%
          </p>
        </div>
        <div className="gf-card p-4">
          <p className="text-xs gf-text-muted">
            Despesas em Conta / Débito
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text">
            {formatCentsToBRL(accountExpenseCents)}
          </p>
        </div>
        <div className="gf-card p-4">
          <p className="text-xs gf-text-muted">
            Despesas no Cartão de Crédito
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text">
            {formatCentsToBRL(cardExpenseCents)}
          </p>
        </div>
      </div>

      {/* Multi-month Trend Chart */}
      <div className="gf-card gf-card-pad space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold gf-text">
              Evolução Mensal (Receitas, Despesas e Saldo)
            </h2>
            <p className="text-xs gf-text-muted">
              Comparativo histórico encerrando em {formatMonthLabel(activeMonth)}
            </p>
          </div>
          <div className="flex items-center p-1 gf-segmented self-start">
            <button
              type="button"
              onClick={() => setMonthsRange(6)}
              className={`px-3 py-1 text-xs font-medium ${
                monthsRange === 6 ? 'gf-segmented-active' : 'gf-text-muted'
              }`}
            >
              6 meses
            </button>
            <button
              type="button"
              onClick={() => setMonthsRange(12)}
              className={`px-3 py-1 text-xs font-medium ${
                monthsRange === 12 ? 'gf-segmented-active' : 'gf-text-muted'
              }`}
            >
              12 meses
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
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
              <Line
                type="monotone"
                dataKey="receitas"
                name="Receitas"
                stroke={designTokens.incomeColor}
                strokeWidth={studioPrefs.charts.lineWidth}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="despesas"
                name="Despesas"
                stroke={designTokens.expenseColor}
                strokeWidth={studioPrefs.charts.lineWidth}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="saldo"
                name="Resultado Líquido"
                stroke={designTokens.netColor}
                strokeWidth={studioPrefs.charts.lineWidth}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Rankings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gf-grid-gap">
        <div className="gf-card gf-card-pad space-y-3">
          <h3 className="text-sm font-semibold gf-text">
            Ranking de Despesas — {formatMonthLabel(activeMonth)}
          </h3>
          {expenseCategories.length === 0 ? (
            <p className="text-xs gf-text-muted py-6 text-center">
              Nenhuma despesa registrada neste mês.
            </p>
          ) : (
            <div className="divide-y gf-border-base">
              {expenseCategories.map((item, idx) => (
                <div
                  key={item.categoryId}
                  className="py-2.5 flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{
                        backgroundColor:
                          studioPrefs.charts.palette === 'financial'
                            ? item.color
                            : designTokens.charts[idx % designTokens.charts.length],
                      }}
                    />
                    <span className="gf-text">{item.name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold gf-text">
                    {item.percentage}% · {formatCentsToBRL(item.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gf-card gf-card-pad space-y-3">
          <h3 className="text-sm font-semibold gf-text">
            Fontes de Receita — {formatMonthLabel(activeMonth)}
          </h3>
          {incomeCategories.length === 0 ? (
            <p className="text-xs gf-text-muted py-6 text-center">
              Nenhuma receita registrada neste mês.
            </p>
          ) : (
            <div className="divide-y gf-border-base">
              {incomeCategories.map((item, idx) => (
                <div
                  key={item.categoryId}
                  className="py-2.5 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{
                          backgroundColor:
                            studioPrefs.charts.palette === 'financial'
                              ? item.color
                              : designTokens.charts[idx % designTokens.charts.length],
                        }}
                      />
                      <span className="gf-text truncate">{item.name}</span>
                    </div>
                    <p className="text-[11px] gf-text-muted pl-5 tabular-nums">
                      Recebida: {formatCentsToBRL(item.paidAmountCents)} · Pendente:{' '}
                      {formatCentsToBRL(item.pendingAmountCents)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold gf-text-success shrink-0">
                    {item.percentage}% · {formatCentsToBRL(item.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="hidden" aria-hidden="true">
        <Download className="w-3 h-3" />
      </div>
    </div>
  );
}
