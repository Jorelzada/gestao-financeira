import React, { useState } from 'react';
import { CheckCircle2, Pencil, Plus, Scale, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  formatCentsToBRL,
  formatCentsToInput,
  getTodayDateStr,
  parseBRLToCents,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  createDebt,
  deleteDebt,
  registerDebtPayment,
  updateDebt,
} from '../services/firestoreService';
import type { Debt } from '../types/finance';

export function DebtsPage() {
  const { user } = useAuth();
  const {
    debts,
    allAccounts,
    categories,
    profiles,
    activeProfileScope,
    defaultWriteProfileId,
  } = useFinanceData();

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const activeAccounts = allAccounts.filter((a) => !a.archived);
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [deleting, setDeleting] = useState<Debt | null>(null);
  const [busy, setBusy] = useState(false);

  const [profileId, setProfileId] = useState(defaultWriteProfileId);
  const [name, setName] = useState('');
  const [creditor, setCreditor] = useState('');
  const [totalText, setTotalText] = useState('');
  const [remainingText, setRemainingText] = useState('');
  const [monthlyText, setMonthlyText] = useState('');
  const [interestRate, setInterestRate] = useState('0');
  const [dueDayText, setDueDayText] = useState('10');

  const parseDueDay = (raw: string, fallback = 10): number => {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(1, Math.min(31, parsed));
  };

  const [payAmountText, setPayAmountText] = useState('');
  const [createTx, setCreateTx] = useState(true);
  const [payAccountId, setPayAccountId] = useState('');
  const [payCategoryId, setPayCategoryId] = useState('');
  const [payDate, setPayDate] = useState(getTodayDateStr());

  const openCreate = () => {
    setEditing(null);
    setProfileId(defaultWriteProfileId);
    setName('');
    setCreditor('');
    setTotalText('');
    setRemainingText('');
    setMonthlyText('');
    setInterestRate('0');
    setDueDayText('10');
    setModalOpen(true);
  };

  const openEdit = (d: Debt) => {
    setEditing(d);
    setProfileId(resolveEntityProfileId(d.profileId, profiles));
    setName(d.name);
    setCreditor(d.creditor);
    setTotalText(formatCentsToInput(d.totalCents));
    setRemainingText(formatCentsToInput(d.remainingCents));
    setMonthlyText(formatCentsToInput(d.monthlyPaymentCents));
    setInterestRate(String(d.interestRatePercent));
    setDueDayText(String(d.dueDay));
    setModalOpen(true);
  };

  const openPayModal = (d: Debt) => {
    const debtPid = resolveEntityProfileId(d.profileId, profiles);
    const profAccounts = activeAccounts.filter(
      (a) => resolveEntityProfileId(a.profileId, profiles) === debtPid
    );
    const preferredAccount = profAccounts[0] || activeAccounts[0];
    setPayingDebt(d);
    setPayAmountText(
      formatCentsToInput(
        d.monthlyPaymentCents > 0
          ? Math.min(d.monthlyPaymentCents, d.remainingCents)
          : d.remainingCents
      )
    );
    setCreateTx(activeAccounts.length > 0 && expenseCategories.length > 0);
    setPayAccountId(preferredAccount?.id || '');
    setPayCategoryId(expenseCategories[0]?.id || '');
    setPayDate(getTodayDateStr());
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !creditor.trim()) return;
    const totalCents = parseBRLToCents(totalText);
    const remainingCents = parseBRLToCents(remainingText || totalText);
    const monthlyPaymentCents = parseBRLToCents(monthlyText);
    if (totalCents <= 0) return;

    setBusy(true);
    try {
      const payload = {
        profileId,
        name: name.trim(),
        creditor: creditor.trim(),
        totalCents,
        remainingCents,
        monthlyPaymentCents,
        interestRatePercent: Math.max(0, Math.min(100, Number.parseFloat(interestRate) || 0)),
        dueDay: parseDueDay(dueDayText, 10),
      };
      if (editing) {
        await updateDebt(user.uid, editing, payload);
      } else {
        await createDebt(user.uid, payload);
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !payingDebt) return;
    const payCents = parseBRLToCents(payAmountText);
    if (payCents <= 0) return;

    setBusy(true);
    try {
      await registerDebtPayment(user.uid, payingDebt, payCents, {
        createTransaction: createTx,
        accountId: payAccountId,
        categoryId: payCategoryId,
        date: payDate,
      });
      setPayingDebt(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setBusy(true);
    try {
      await deleteDebt(user.uid, deleting.id);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const totalRemaining = debts
    .filter((d) => d.status === 'active')
    .reduce((s, d) => s + d.remainingCents, 0);

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs gf-text-muted">
            Saldo Devedor Total ({debts.filter((d) => d.status === 'active').length} ativa(s))
          </p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums gf-text-danger">
            {formatCentsToBRL(totalRemaining)}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Dívida
        </button>
      </div>

      {debts.length === 0 ? (
        <div className="gf-card p-12 text-center space-y-2">
          <p className="text-sm font-medium gf-text">
            Nenhuma dívida ou financiamento cadastrado.
          </p>
          <p className="text-xs gf-text-muted">
            Registre empréstimos ou financiamentos para acompanhar amortizações e impacto no seu patrimônio líquido.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gf-grid-gap">
          {debts.map((d) => {
            const paidCents = Math.max(0, d.totalCents - d.remainingCents);
            const pct =
              d.totalCents > 0 ? Math.min(100, Math.round((paidCents / d.totalCents) * 100)) : 0;

            return (
              <div
                key={d.id}
                className="gf-card gf-card-pad space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg gf-bg-danger-soft gf-text-danger flex items-center justify-center shrink-0">
                      <Scale className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold gf-text truncate">
                        {d.name}
                      </h3>
                      <p className="text-xs gf-text-muted">
                        Credor: {d.creditor} · Vence dia {d.dueDay} · Juros {d.interestRatePercent}% a.m.
                        {activeProfileScope === 'all'
                          ? ` · ${profileMap.get(resolveEntityProfileId(d.profileId, profiles))?.name ?? 'Pessoal'}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(d)}
                      aria-label="Editar dívida"
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-primary hover:bg-[var(--gf-surface-secondary)] transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(d)}
                      aria-label="Excluir dívida"
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:bg-[var(--gf-surface-secondary)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="gf-text-muted">
                      Amortizado: {pct}%
                    </span>
                    <span className="font-mono tabular-nums font-semibold gf-text-danger">
                      Restante: {formatCentsToBRL(d.remainingCents)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full gf-surface-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: 'var(--gf-success)' }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t gf-border-base flex items-center justify-between gap-2">
                  <span className="text-xs gf-text-muted tabular-nums">
                    Parcela prevista: {formatCentsToBRL(d.monthlyPaymentCents)}
                  </span>

                  {d.status === 'paid' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold gf-text-success">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Quitada
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openPayModal(d)}
                      className="gf-btn-soft px-3 py-1.5 text-xs font-semibold"
                    >
                      Registrar Pagamento
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Editar Dívida' : 'Nova Dívida'}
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
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Descrição
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Financiamento Veículo"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Credor
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={creditor}
                onChange={(e) => setCreditor(e.target.value)}
                placeholder="Ex.: Banco X"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Valor Original (R$)
              </label>
              <input
                type="text"
                required
                inputMode="decimal"
                value={totalText}
                onChange={(e) => setTotalText(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Saldo Devedor (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={remainingText}
                onChange={(e) => setRemainingText(e.target.value)}
                placeholder="Igual ao original"
                className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Parcela Mensal (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={monthlyText}
                onChange={(e) => setMonthlyText(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Taxa de Juros (% a.m.)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={100}
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Dia de Vencimento (1-31)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                required
                value={dueDayText}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 2);
                  setDueDayText(digits);
                }}
                onBlur={() => setDueDayText(String(parseDueDay(dueDayText, 10)))}
                className="gf-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <p className="text-[11px] gf-text-muted">
            Em meses com menos de 31 dias, vencimentos nos dias 29, 30 ou 31 consideram o último dia do mês.
          </p>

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
              {busy ? 'Salvando...' : 'Salvar Dívida'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payingDebt)}
        title={`Registrar Amortização — ${payingDebt?.name ?? ''}`}
        onClose={() => setPayingDebt(null)}
      >
        <form onSubmit={(e) => void handlePay(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Valor Pago (R$)
              </label>
              <input
                type="text"
                required
                inputMode="decimal"
                value={payAmountText}
                onChange={(e) => setPayAmountText(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Data
              </label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs gf-text">
            <input
              type="checkbox"
              checked={createTx}
              onChange={(e) => setCreateTx(e.target.checked)}
              disabled={activeAccounts.length === 0 || expenseCategories.length === 0}
            />
            Registrar também como lançamento de despesa na conta
          </label>

          {createTx && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Conta Pagadora
                </label>
                <select
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="gf-input w-full px-3 py-2 text-sm"
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Categoria
                </label>
                <select
                  value={payCategoryId}
                  onChange={(e) => setPayCategoryId(e.target.value)}
                  className="gf-input w-full px-3 py-2 text-sm"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="pt-3 flex justify-end gap-3 border-t gf-border-base">
            <button
              type="button"
              onClick={() => setPayingDebt(null)}
              className="gf-btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold rounded-lg text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--gf-success)' }}
            >
              {busy ? 'Registrando...' : 'Confirmar Pagamento'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir Dívida"
        description={`Deseja excluir a dívida "${deleting?.name ?? ''}"?`}
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
