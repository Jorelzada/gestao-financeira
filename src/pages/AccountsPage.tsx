import React, { useState } from 'react';
import { Archive, Landmark, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeAccountBalanceCents,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLToCents,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  createAccount,
  deleteAccount,
  toggleAccountArchived,
  updateAccount,
} from '../services/firestoreService';
import type { Account, AccountType } from '../types/finance';

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta Corrente',
  savings: 'Poupança',
  wallet: 'Carteira / Dinheiro',
  investment: 'Conta Investimento',
};

const COLOR_OPTIONS = ['#2563EB', '#16A34A', '#0F172A', '#7C3AED', '#EA580C', '#0284C7'];

export function AccountsPage() {
  const { user } = useAuth();
  const {
    accounts,
    transactions,
    transfers,
    invoicePayments,
    profiles,
    activeProfileScope,
    defaultWriteProfileId,
  } = useFinanceData();

  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);

  const [profileId, setProfileId] = useState(defaultWriteProfileId);
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [initialBalanceText, setInitialBalanceText] = useState('0,00');
  const [color, setColor] = useState('#2563EB');

  const openCreate = () => {
    setEditing(null);
    setProfileId(defaultWriteProfileId);
    setName('');
    setInstitution('');
    setType('checking');
    setInitialBalanceText('0,00');
    setColor('#2563EB');
    setModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setProfileId(resolveEntityProfileId(acc.profileId, profiles));
    setName(acc.name);
    setInstitution(acc.institution);
    setType(acc.type);
    setInitialBalanceText(formatCentsToInput(acc.initialBalanceCents));
    setColor(acc.color);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    setBusy(true);
    try {
      const initialBalanceCents = parseBRLToCents(initialBalanceText);
      if (editing) {
        await updateAccount(user.uid, editing.id, {
          profileId,
          name: name.trim(),
          institution: institution.trim(),
          type,
          initialBalanceCents,
          color,
        });
      } else {
        await createAccount(user.uid, {
          profileId,
          name: name.trim(),
          institution: institution.trim(),
          type,
          initialBalanceCents,
          color,
        });
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setBusy(true);
    try {
      await deleteAccount(user.uid, deleting.id);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const activeAccounts = accounts.filter((a) => !a.archived);
  const archivedAccounts = accounts.filter((a) => a.archived);
  const totalBalance = activeAccounts.reduce(
    (sum, a) => sum + computeAccountBalanceCents(a, transactions, transfers, invoicePayments),
    0
  );

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs gf-text-muted">
            Saldo Total Consolidado ({activeAccounts.length} contas ativas)
          </p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums gf-text">
            {formatCentsToBRL(totalBalance)}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Conta
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gf-grid-gap">
        {activeAccounts.map((acc) => {
          const currentBalance = computeAccountBalanceCents(
            acc,
            transactions,
            transfers,
            invoicePayments
          );
          return (
            <div
              key={acc.id}
              className="gf-card gf-card-pad flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: acc.color }}
                  >
                    <Landmark className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold gf-text truncate">
                      {acc.name}
                    </h3>
                    <p className="text-xs gf-text-muted truncate">
                      {ACCOUNT_TYPE_LABELS[acc.type]}
                      {acc.institution ? ` · ${acc.institution}` : ''}
                      {activeProfileScope === 'all'
                        ? ` · ${profileMap.get(resolveEntityProfileId(acc.profileId, profiles))?.name ?? 'Pessoal'}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    aria-label="Editar conta"
                    className="p-1.5 rounded-lg gf-text-muted hover:gf-text-primary hover:bg-[var(--gf-surface-secondary)] transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => user && void toggleAccountArchived(user.uid, acc.id, true)}
                    aria-label="Arquivar conta"
                    title="Arquivar conta"
                    className="p-1.5 rounded-lg gf-text-muted hover:gf-text-warning hover:bg-[var(--gf-surface-secondary)] transition-colors"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(acc)}
                    aria-label="Excluir conta"
                    className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:bg-[var(--gf-surface-secondary)] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t gf-border-base flex items-baseline justify-between">
                <span className="text-xs gf-text-muted">
                  Saldo Atual
                </span>
                <span
                  className={`text-lg font-bold font-mono tabular-nums ${
                    currentBalance >= 0
                      ? 'gf-text'
                      : 'gf-text-danger'
                  }`}
                >
                  {formatCentsToBRL(currentBalance)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {archivedAccounts.length > 0 && (
        <div className="gf-card gf-card-pad space-y-3">
          <h3 className="text-xs font-semibold gf-text-muted">
            Contas Arquivadas ({archivedAccounts.length})
          </h3>
          <div className="divide-y gf-border-base">
            {archivedAccounts.map((acc) => (
              <div
                key={acc.id}
                className="py-2.5 flex items-center justify-between gap-4 text-sm"
              >
                <span className="gf-text">
                  {acc.name} · {ACCOUNT_TYPE_LABELS[acc.type]}
                </span>
                <button
                  type="button"
                  onClick={() => user && void toggleAccountArchived(user.uid, acc.id, false)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium gf-text-primary hover:underline"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reativar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Editar Conta Financeira' : 'Nova Conta Financeira'}
        subtitle="Informe apenas um apelido identificador. Nunca solicitamos agência ou número bancário."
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

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Nome da Conta
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Conta Corrente Principal"
              className="gf-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Tipo
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                <option value="checking">Conta Corrente</option>
                <option value="savings">Poupança</option>
                <option value="wallet">Carteira / Dinheiro</option>
                <option value="investment">Conta Investimento</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Instituição (opcional)
              </label>
              <input
                type="text"
                maxLength={60}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex.: Banco Digital"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Saldo Inicial (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={initialBalanceText}
              onChange={(e) => setInitialBalanceText(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-2">
              Cor de identificação
            </label>
            <div className="flex items-center gap-2">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-lg transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-[var(--gf-focus)] scale-105' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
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
              {busy ? 'Salvando...' : 'Salvar Conta'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir Conta"
        description={`Deseja excluir a conta "${deleting?.name ?? ''}"? Os lançamentos, transferências e recorrências vinculados a ela também serão removidos (para manter o histórico, use a opção Arquivar).`}
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
