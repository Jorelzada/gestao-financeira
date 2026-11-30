import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { TransactionModal } from '../components/TransactionModal';
import { ConfirmDialog } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeMonthlySummary,
  formatCentsToBRL,
  formatDateBR,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayDateStr,
  getTransactionMonthKey,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  deleteTransaction,
  toggleTransactionStatus,
} from '../services/firestoreService';
import type { Transaction } from '../types/finance';

type PeriodFilterMode =
  | 'active_month'
  | 'current_month'
  | 'all'
  | 'custom_month'
  | 'custom_date'
  | 'custom_range';

export function TransactionsPage() {
  const { user } = useAuth();
  const {
    activeMonth,
    transactions,
    categories,
    accounts,
    cards,
    profiles,
    activeProfileScope,
  } = useFinanceData();

  const currentMonth = getCurrentMonthKey();
  const todayDate = getTodayDateStr();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>('active_month');
  const [customMonth, setCustomMonth] = useState(activeMonth);
  const [customDate, setCustomDate] = useState(todayDate);
  const [rangeStart, setRangeStart] = useState(`${activeMonth}-01`);
  const [rangeEnd, setRangeEnd] = useState(todayDate);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles]
  );
  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const accMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const cardMap = useMemo(
    () => new Map(cards.map((c) => [c.id, c])),
    [cards]
  );

  const periodTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (periodMode === 'all') return true;
      if (periodMode === 'active_month') {
        return getTransactionMonthKey(tx) === activeMonth;
      }
      if (periodMode === 'current_month') {
        return getTransactionMonthKey(tx) === currentMonth;
      }
      if (periodMode === 'custom_month') {
        return customMonth ? getTransactionMonthKey(tx) === customMonth : true;
      }
      if (periodMode === 'custom_date') {
        return customDate ? tx.date === customDate : true;
      }
      if (periodMode === 'custom_range') {
        if (rangeStart && tx.date < rangeStart) return false;
        if (rangeEnd && tx.date > rangeEnd) return false;
        return true;
      }
      return true;
    });
  }, [
    transactions,
    periodMode,
    activeMonth,
    currentMonth,
    customMonth,
    customDate,
    rangeStart,
    rangeEnd,
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodTransactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
        if (q && !tx.description.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    periodTransactions,
    typeFilter,
    statusFilter,
    categoryFilter,
    search,
  ]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'active_month') return formatMonthLabel(activeMonth);
    if (periodMode === 'current_month') return formatMonthLabel(currentMonth);
    if (periodMode === 'custom_month') {
      return customMonth ? formatMonthLabel(customMonth) : 'Mês escolhido';
    }
    if (periodMode === 'custom_date') {
      return customDate ? formatDateBR(customDate) : 'Data escolhida';
    }
    if (periodMode === 'custom_range') {
      const startLabel = rangeStart ? formatDateBR(rangeStart) : 'Início';
      const endLabel = rangeEnd ? formatDateBR(rangeEnd) : 'Hoje';
      return `${startLabel} – ${endLabel}`;
    }
    return 'Todos os meses';
  }, [periodMode, activeMonth, currentMonth, customMonth, customDate, rangeStart, rangeEnd]);

  const periodSummary = useMemo(() => {
    if (periodMode === 'active_month') {
      return computeMonthlySummary(activeMonth, transactions);
    }
    if (periodMode === 'current_month') {
      return computeMonthlySummary(currentMonth, transactions);
    }
    if (periodMode === 'custom_month' && customMonth) {
      return computeMonthlySummary(customMonth, transactions);
    }

    let incomeCents = 0;
    let paidIncomeCents = 0;
    let pendingIncomeCents = 0;
    let expenseCents = 0;
    let paidExpenseCents = 0;
    let pendingExpenseCents = 0;

    for (const tx of periodTransactions) {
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
    };
  }, [periodMode, activeMonth, currentMonth, customMonth, transactions, periodTransactions]);

  const handleToggleStatus = async (tx: Transaction) => {
    if (!user) return;
    const nextStatus = tx.status === 'paid' ? 'pending' : 'paid';
    await toggleTransactionStatus(user.uid, tx.id, nextStatus);
  };

  const handleConfirmDelete = async () => {
    if (!user || !deletingTx) return;
    setBusyDelete(true);
    try {
      await deleteTransaction(user.uid, deletingTx.id);
      setDeletingTx(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      {/* Period KPI Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gf-grid-gap">
        <button
          type="button"
          onClick={() => {
            setTypeFilter('income');
            setStatusFilter('paid');
          }}
          className={`gf-card p-4 text-left transition-colors ${
            typeFilter === 'income' && statusFilter === 'paid'
              ? 'gf-accent-border ring-1 ring-current'
              : ''
          }`}
        >
          <p className="text-xs gf-text-muted">
            Receitas Recebidas ({periodLabel})
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-success">
            {formatCentsToBRL(periodSummary.paidIncomeCents)}
          </p>
          <p className="mt-1 text-[11px] gf-text-muted">
            Confirmadas no saldo · clique para filtrar
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTypeFilter('income');
            setStatusFilter('pending');
          }}
          className={`gf-card p-4 text-left transition-colors ${
            typeFilter === 'income' && statusFilter === 'pending'
              ? 'gf-accent-border ring-1 ring-current'
              : ''
          }`}
        >
          <p className="text-xs gf-text-muted">
            Receitas Pendentes ({periodLabel})
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-warning">
            {formatCentsToBRL(periodSummary.pendingIncomeCents)}
          </p>
          <p className="mt-1 text-[11px] gf-text-muted tabular-nums">
            A receber · Previsto total: {formatCentsToBRL(periodSummary.incomeCents)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTypeFilter('expense');
            setStatusFilter('all');
          }}
          className={`gf-card p-4 text-left transition-colors ${
            typeFilter === 'expense' && statusFilter === 'all'
              ? 'gf-accent-border ring-1 ring-current'
              : ''
          }`}
        >
          <p className="text-xs gf-text-muted">
            Despesas ({periodLabel})
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-danger">
            {formatCentsToBRL(periodSummary.expenseCents)}
          </p>
          <p className="mt-1 text-[11px] gf-text-muted tabular-nums">
            Pagas: {formatCentsToBRL(periodSummary.paidExpenseCents)} · A pagar:{' '}
            {formatCentsToBRL(periodSummary.pendingExpenseCents)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTypeFilter('all');
            setStatusFilter('all');
          }}
          className="gf-card p-4 text-left transition-colors"
        >
          <p className="text-xs gf-text-muted">
            Resultado Previsto ({periodLabel})
          </p>
          <p
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              periodSummary.netCents >= 0 ? 'gf-text' : 'gf-text-danger'
            }`}
          >
            {formatCentsToBRL(periodSummary.netCents)}
          </p>
          <p className="mt-1 text-[11px] gf-text-muted tabular-nums">
            Realizado (recebido - pago):{' '}
            {formatCentsToBRL(periodSummary.paidIncomeCents - periodSummary.paidExpenseCents)}
          </p>
        </button>
      </div>

      {/* Filters & Action Bar */}
      <div className="gf-card p-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 gf-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar descrição..."
                className="gf-input w-full pl-9 pr-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center p-1 gf-segmented">
              {(['all', 'income', 'expense'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTypeFilter(val)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    typeFilter === val ? 'gf-segmented-active' : 'gf-text-muted'
                  }`}
                >
                  {val === 'all' ? 'Todos' : val === 'income' ? 'Receitas' : 'Despesas'}
                </button>
              ))}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'paid' | 'pending')}
              aria-label="Filtrar por status"
              className="gf-input px-3 py-2 text-xs font-medium"
            >
              <option value="all">Todos os status</option>
              <option value="paid">Recebida / Paga</option>
              <option value="pending">Pendente (A receber / A pagar)</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="gf-input px-3 py-2 text-xs font-medium"
            >
              <option value="all">Todas categorias</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative inline-flex items-center">
                <Calendar className="w-3.5 h-3.5 gf-text-muted absolute left-3 pointer-events-none" />
                <select
                  value={periodMode}
                  onChange={(e) => setPeriodMode(e.target.value as PeriodFilterMode)}
                  aria-label="Selecionar período de visualização"
                  className="gf-input pl-8 pr-3 py-2 text-xs font-medium"
                >
                  <option value="active_month">
                    {activeMonth === currentMonth
                      ? `Somente o mês atual (${formatMonthLabel(activeMonth)})`
                      : `Mês do painel (${formatMonthLabel(activeMonth)})`}
                  </option>
                  {activeMonth !== currentMonth && (
                    <option value="current_month">
                      Somente o mês atual ({formatMonthLabel(currentMonth)})
                    </option>
                  )}
                  <option value="all">Todos os meses</option>
                  <option value="custom_month">Escolher mês específico</option>
                  <option value="custom_date">Escolher data específica</option>
                  <option value="custom_range">Escolher período (De / Até)</option>
                </select>
              </div>

              {periodMode === 'custom_month' && (
                <input
                  type="month"
                  value={customMonth}
                  onChange={(e) => setCustomMonth(e.target.value)}
                  aria-label="Escolher mês"
                  className="gf-input px-3 py-1.5 text-xs font-medium tabular-nums"
                />
              )}

              {periodMode === 'custom_date' && (
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  aria-label="Escolher data"
                  className="gf-input px-3 py-1.5 text-xs font-medium tabular-nums"
                />
              )}

              {periodMode === 'custom_range' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="date"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    aria-label="Data inicial"
                    className="gf-input px-2.5 py-1.5 text-xs font-medium tabular-nums"
                  />
                  <span className="text-xs gf-text-muted">até</span>
                  <input
                    type="date"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    aria-label="Data final"
                    className="gf-input px-2.5 py-1.5 text-xs font-medium tabular-nums"
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
            className="gf-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Lançamento
          </button>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="gf-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium gf-text">
              Nenhum lançamento encontrado para os filtros atuais.
            </p>
            <p className="text-xs gf-text-muted">
              Registre receitas, despesas à vista ou compras parceladas no cartão.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar lançamento
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="gf-table text-sm">
              <thead>
                <tr className="text-xs">
                  <th className="px-4">Data</th>
                  <th className="px-4">Descrição</th>
                  <th className="px-4">Categoria</th>
                  <th className="px-4">Origem</th>
                  <th className="px-4">Status</th>
                  <th className="px-4 text-right">Valor</th>
                  <th className="px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tx) => {
                  const cat = catMap.get(tx.categoryId);
                  const originLabel =
                    tx.paymentMethod === 'account'
                      ? accMap.get(tx.accountId)?.name ?? 'Conta'
                      : `${cardMap.get(tx.cardId)?.name ?? 'Cartão'} (${tx.invoiceMonth})`;

                  return (
                    <tr key={tx.id}>
                      <td className="px-4 text-xs gf-text-muted tabular-nums whitespace-nowrap">
                        {formatDateBR(tx.date)}
                      </td>
                      <td className="px-4">
                        <p className="font-medium gf-text">
                          {tx.description}
                        </p>
                        {tx.notes && (
                          <p className="text-xs gf-text-muted truncate max-w-xs">
                            {tx.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 text-xs gf-text-muted whitespace-nowrap">
                        {cat?.name ?? 'Outros'}
                      </td>
                      <td className="px-4 text-xs gf-text-muted whitespace-nowrap">
                        {originLabel}
                        {activeProfileScope === 'all' && (
                          <span className="gf-text-muted opacity-80">
                            {' '}
                            · {profileMap.get(resolveEntityProfileId(tx.profileId, profiles))?.name ?? 'Pessoal'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(tx)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            tx.status === 'paid' ? 'gf-text-success' : 'gf-text-warning'
                          }`}
                          title="Alternar status"
                        >
                          {tx.status === 'paid' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {tx.type === 'income' ? 'Recebida' : 'Paga'}
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              {tx.type === 'income' ? 'A receber' : 'A pagar'}
                            </>
                          )}
                        </button>
                      </td>
                      <td
                        className={`px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.type === 'income' ? 'gf-text-success' : 'gf-text-danger'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCentsToBRL(tx.amountCents)}
                      </td>
                      <td className="px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setModalOpen(true);
                            }}
                            aria-label="Editar lançamento"
                            className="p-1.5 rounded-lg gf-text-muted hover:gf-text-primary hover:gf-surface-secondary"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            aria-label="Excluir lançamento"
                            className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:gf-surface-secondary"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TransactionModal
        open={modalOpen}
        editingTransaction={editingTx}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTx)}
        title="Excluir Lançamento"
        description={`Tem certeza que deseja excluir "${deletingTx?.description ?? ''}"? Esta ação atualiza seus saldos imediatamente.`}
        confirmLabel="Excluir"
        danger
        busy={busyDelete}
        onCancel={() => setDeletingTx(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
