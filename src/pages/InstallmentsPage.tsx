import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Plus, Trash2 } from 'lucide-react';
import { TransactionModal } from '../components/TransactionModal';
import { ConfirmDialog } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeInstallmentGroups,
  formatCentsToBRL,
  formatDateBR,
} from '../lib/financeMath';
import {
  deleteInstallmentGroup,
  toggleTransactionStatus,
} from '../services/firestoreService';
import type { InstallmentGroupSummary } from '../types/finance';

export function InstallmentsPage() {
  const { user } = useAuth();
  const { transactions, categories, accounts, cards } = useFinanceData();

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState<InstallmentGroupSummary | null>(null);
  const [busy, setBusy] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const groups = useMemo(
    () => computeInstallmentGroups(transactions),
    [transactions]
  );

  const totalRemainingCents = groups.reduce((s, g) => s + g.remainingCents, 0);

  const handleDeleteGroup = async () => {
    if (!user || !deletingGroup) return;
    setBusy(true);
    try {
      await deleteInstallmentGroup(
        user.uid,
        deletingGroup.items.map((i) => i.id)
      );
      setDeletingGroup(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs gf-text-muted">
            Saldo Total a Pagar em Parcelamentos ({groups.length} compra(s))
          </p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums gf-text">
            {formatCentsToBRL(totalRemainingCents)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Compra Parcelada
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="gf-card p-12 text-center space-y-3">
          <p className="text-sm font-medium gf-text">
            Nenhuma compra parcelada registrada.
          </p>
          <p className="text-xs gf-text-muted">
            Ao registrar uma despesa com 2 ou mais parcelas, todas as parcelas mensais são criadas automaticamente em centavos exatos.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Registrar Parcelamento
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isExpanded = expandedId === group.groupId;
            const pct = Math.round((group.paidCount / group.totalInstallments) * 100);
            const origin =
              group.paymentMethod === 'card'
                ? cardMap.get(group.cardId)?.name ?? 'Cartão'
                : accMap.get(group.accountId)?.name ?? 'Conta';

            return (
              <div key={group.groupId} className="gf-card overflow-hidden">
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg gf-bg-primary-soft gf-text-primary flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold gf-text truncate">
                        {group.description}
                      </h3>
                      <p className="text-xs gf-text-muted">
                        {catMap.get(group.categoryId)?.name ?? 'Outros'} · {origin} ·{' '}
                        {group.paidCount}/{group.totalInstallments} pagas ({pct}%)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs gf-text-muted">
                        Restante de {formatCentsToBRL(group.totalCents)}
                      </p>
                      <p className="text-base font-bold font-mono tabular-nums gf-text">
                        {formatCentsToBRL(group.remainingCents)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : group.groupId)
                        }
                        className="gf-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium"
                      >
                        {isExpanded ? (
                          <>
                            Ocultar <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Parcelas <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingGroup(group)}
                        aria-label="Excluir parcelamento completo"
                        className="p-2 rounded-lg gf-text-muted hover:gf-text-danger hover:gf-surface-secondary"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t gf-border-base overflow-x-auto">
                    <table className="gf-table text-xs">
                      <thead>
                        <tr>
                          <th className="px-5">Parcela</th>
                          <th className="px-4">Vencimento / Data</th>
                          <th className="px-4">Status</th>
                          <th className="px-5 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((item) => (
                          <tr key={item.id}>
                            <td className="px-5 font-medium gf-text tabular-nums">
                              {item.installmentNumber}/{item.totalInstallments}
                            </td>
                            <td className="px-4 gf-text-muted tabular-nums">
                              {formatDateBR(item.date)}
                              {item.invoiceMonth ? ` · Fatura ${item.invoiceMonth}` : ''}
                            </td>
                            <td className="px-4">
                              <button
                                type="button"
                                onClick={() =>
                                  user &&
                                  void toggleTransactionStatus(
                                    user.uid,
                                    item.id,
                                    item.status === 'paid' ? 'pending' : 'paid'
                                  )
                                }
                                className={`font-medium ${
                                  item.status === 'paid' ? 'gf-text-success' : 'gf-text-warning'
                                }`}
                              >
                                {item.status === 'paid' ? 'Pago' : 'Pendente'}
                              </button>
                            </td>
                            <td className="px-5 text-right font-mono tabular-nums font-medium gf-text">
                              {formatCentsToBRL(item.amountCents)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <TransactionModal
        open={modalOpen}
        defaultType="expense"
        defaultPaymentMethod={cards.length > 0 ? 'card' : 'account'}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingGroup)}
        title="Excluir Parcelamento Completo"
        description={`Deseja excluir todas as ${deletingGroup?.totalInstallments ?? 0} parcelas de "${deletingGroup?.description ?? ''}"?`}
        confirmLabel="Excluir Todas"
        danger
        busy={busy}
        onCancel={() => setDeletingGroup(null)}
        onConfirm={() => void handleDeleteGroup()}
      />
    </div>
  );
}
