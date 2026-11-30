import React, { useMemo, useState } from 'react';
import { Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  formatCentsToBRL,
  formatCentsToInput,
  formatMonthLabel,
  getTransactionMonthKey,
  parseBRLToCents,
  resolveEntityProfileId,
} from '../lib/financeMath';
import { deleteBudget, upsertBudget } from '../services/firestoreService';
import type { Budget } from '../types/finance';

export function BudgetsPage() {
  const { user } = useAuth();
  const {
    activeMonth,
    budgets,
    categories,
    transactions,
    profiles,
    activeProfileScope,
    defaultWriteProfileId,
  } = useFinanceData();

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);
  const [busy, setBusy] = useState(false);

  const [profileId, setProfileId] = useState(defaultWriteProfileId);
  const [categoryId, setCategoryId] = useState('');
  const [limitText, setLimitText] = useState('');

  const monthBudgets = budgets.filter((b) => b.month === activeMonth);

  const spentByProfileAndCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && getTransactionMonthKey(tx) === activeMonth) {
        const pid = resolveEntityProfileId(tx.profileId, profiles);
        const key = `${pid}__${tx.categoryId}`;
        map.set(key, (map.get(key) ?? 0) + tx.amountCents);
      }
    }
    return map;
  }, [transactions, activeMonth, profiles]);

  const totalBudgeted = monthBudgets.reduce((s, b) => s + b.limitCents, 0);
  const totalSpentBudgeted = monthBudgets.reduce((s, b) => {
    const pid = resolveEntityProfileId(b.profileId, profiles);
    return s + (spentByProfileAndCat.get(`${pid}__${b.categoryId}`) ?? 0);
  }, 0);

  const openCreate = () => {
    setEditing(null);
    setProfileId(defaultWriteProfileId);
    setCategoryId(expenseCategories[0]?.id || '');
    setLimitText('');
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setProfileId(resolveEntityProfileId(b.profileId, profiles));
    setCategoryId(b.categoryId);
    setLimitText(formatCentsToInput(b.limitCents));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !categoryId) return;
    const limitCents = parseBRLToCents(limitText);
    if (limitCents <= 0) return;

    setBusy(true);
    try {
      await upsertBudget(user.uid, {
        id: editing?.id,
        profileId,
        categoryId,
        month: activeMonth,
        limitCents,
      });
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setBusy(true);
    try {
      await deleteBudget(user.uid, deleting.id);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs gf-text-muted">
            Orçamentos de {formatMonthLabel(activeMonth)}
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text">
            {formatCentsToBRL(totalSpentBudgeted)} gastos de {formatCentsToBRL(totalBudgeted)} planejados
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <MonthNavigator />
          <button
            type="button"
            onClick={openCreate}
            disabled={expenseCategories.length === 0}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Definir Orçamento
          </button>
        </div>
      </div>

      {monthBudgets.length === 0 ? (
        <div className="gf-card p-12 text-center space-y-3">
          <p className="text-sm font-medium gf-text">
            Nenhum orçamento definido para {formatMonthLabel(activeMonth)}.
          </p>
          <p className="text-xs gf-text-muted">
            Estabeleça tetos mensais por categoria para receber alertas visuais ao se aproximar do limite.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Criar primeiro orçamento
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gf-grid-gap">
          {monthBudgets.map((b) => {
            const cat = catMap.get(b.categoryId);
            const pid = resolveEntityProfileId(b.profileId, profiles);
            const spent = spentByProfileAndCat.get(`${pid}__${b.categoryId}`) ?? 0;
            const rawPct = b.limitCents > 0 ? Math.round((spent / b.limitCents) * 100) : 0;
            const barPct = Math.min(100, rawPct);
            const remaining = b.limitCents - spent;
            const statusText =
              rawPct > 100
                ? 'Limite excedido'
                : rawPct >= 80
                  ? 'Atenção ao limite'
                  : 'Dentro do orçamento';
            const statusColor =
              rawPct > 100
                ? 'gf-text-danger'
                : rawPct >= 80
                  ? 'gf-text-warning'
                  : 'gf-text-success';

            return (
              <div
                key={b.id}
                className="gf-card gf-card-pad space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: cat?.color ?? 'var(--gf-primary)' }}
                    >
                      <PiggyBank className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold gf-text">
                        {cat?.name ?? 'Categoria'}
                        {activeProfileScope === 'all' && (
                          <span className="text-xs font-normal gf-text-muted">
                            {' '}
                            · {profileMap.get(pid)?.name ?? 'Pessoal'}
                          </span>
                        )}
                      </h3>
                      <p className={`text-xs font-medium ${statusColor}`}>
                        {statusText} · {rawPct}% utilizado
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      aria-label="Editar orçamento"
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-primary hover:bg-[var(--gf-surface-secondary)] transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(b)}
                      aria-label="Excluir orçamento"
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:bg-[var(--gf-surface-secondary)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="h-2 rounded-full gf-surface-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${barPct}%`,
                      backgroundColor:
                        rawPct > 100
                          ? 'var(--gf-danger)'
                          : rawPct >= 80
                            ? 'var(--gf-warning)'
                            : 'var(--gf-success)',
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="gf-text font-mono">
                    Gasto: {formatCentsToBRL(spent)}
                  </span>
                  <span className="gf-text-muted font-mono">
                    {remaining >= 0
                      ? `Disponível: ${formatCentsToBRL(remaining)}`
                      : `Excesso: ${formatCentsToBRL(Math.abs(remaining))}`}{' '}
                    / Limite: {formatCentsToBRL(b.limitCents)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Editar Orçamento' : 'Definir Orçamento Mensal'}
        subtitle={`Referência: ${formatMonthLabel(activeMonth)}`}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Perfil
            </label>
            <select
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              disabled={Boolean(editing)}
              className="gf-input w-full px-3 py-2 text-sm disabled:opacity-60"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Categoria de Despesa
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={Boolean(editing)}
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Limite Mensal (R$)
            </label>
            <input
              type="text"
              required
              inputMode="decimal"
              value={limitText}
              onChange={(e) => setLimitText(e.target.value)}
              placeholder="0,00"
              className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>

          <div className="pt-3 flex justify-end gap-3 border-t gf-border-base">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="gf-btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="gf-btn-primary px-4 py-2 text-sm font-semibold"
            >
              {busy ? 'Salvando...' : 'Salvar Orçamento'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir Orçamento"
        description="Deseja remover este limite de orçamento?"
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
