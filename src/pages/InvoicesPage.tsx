import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { TransactionModal, type SavedTransactionInfo } from '../components/TransactionModal';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeCardInvoices,
  formatCentsToBRL,
  formatDateBR,
  formatMonthLabel,
  getTodayDateStr,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  deleteCardInvoice,
  deleteInvoiceTransaction,
  payCardInvoice,
  revertInvoicePayment,
  syncPaidInvoicePayment,
  updateCardInvoice,
} from '../services/firestoreService';
import type { CardInvoiceSummary, Transaction } from '../types/finance';

export function InvoicesPage() {
  const { user } = useAuth();
  const {
    cards,
    transactions,
    invoicePayments,
    accounts,
    categories,
    allCards,
    allAccounts,
    allTransactions,
    allInvoicePayments,
    profiles,
  } = useFinanceData();

  const [selectedCardId, setSelectedCardId] = useState('all');

  // Pay invoice state
  const [payingInvoice, setPayingInvoice] = useState<CardInvoiceSummary | null>(null);
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(getTodayDateStr());

  // Edit entire invoice state
  const [editingInvoice, setEditingInvoice] = useState<CardInvoiceSummary | null>(null);
  const [editCardId, setEditCardId] = useState('');
  const [editInvoiceMonth, setEditInvoiceMonth] = useState('');
  const [editPayAccountId, setEditPayAccountId] = useState('');
  const [editPayDate, setEditPayDate] = useState(getTodayDateStr());
  const [editError, setEditError] = useState<string | null>(null);

  // Delete entire invoice state
  const [deletingInvoice, setDeletingInvoice] = useState<CardInvoiceSummary | null>(null);

  // Edit / delete individual item inside an invoice
  const [editingItem, setEditingItem] = useState<{
    invoice: CardInvoiceSummary;
    tx: Transaction;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState<{
    invoice: CardInvoiceSummary;
    tx: Transaction;
  } | null>(null);

  const [busy, setBusy] = useState(false);

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const allActiveAccounts = useMemo(
    () => allAccounts.filter((a) => !a.archived),
    [allAccounts]
  );
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const invoices = useMemo(() => {
    const all = computeCardInvoices(cards, transactions, invoicePayments);
    if (selectedCardId === 'all') return all;
    return all.filter((inv) => inv.cardId === selectedCardId);
  }, [cards, transactions, invoicePayments, selectedCardId]);

  // All invoices across all profiles (for accurate merge detection when moving a fatura)
  const allInvoicesMap = useMemo(() => {
    const list = computeCardInvoices(allCards, allTransactions, allInvoicePayments);
    return new Map(list.map((inv) => [inv.key, inv]));
  }, [allCards, allTransactions, allInvoicePayments]);

  // Cards selectable in Edit Invoice modal (all active cards + current card if archived)
  const selectableCards = useMemo(() => {
    const active = allCards.filter((c) => !c.archived);
    if (editingInvoice && !active.some((c) => c.id === editingInvoice.cardId)) {
      const current = allCards.find((c) => c.id === editingInvoice.cardId);
      if (current) return [current, ...active];
    }
    return active;
  }, [allCards, editingInvoice]);

  // Accounts selectable when editing a paid invoice's payment account
  const editPaymentAccounts = useMemo(() => {
    if (
      editingInvoice?.payment &&
      !allActiveAccounts.some((a) => a.id === editingInvoice.payment?.accountId)
    ) {
      const existingAcc = allAccounts.find(
        (a) => a.id === editingInvoice.payment?.accountId
      );
      if (existingAcc) return [existingAcc, ...allActiveAccounts];
    }
    return allActiveAccounts;
  }, [allActiveAccounts, allAccounts, editingInvoice]);

  const targetMergeInvoice = useMemo(() => {
    if (!editingInvoice || !editCardId || !/^\d{4}-\d{2}$/.test(editInvoiceMonth)) {
      return null;
    }
    const targetKey = `${editCardId}__${editInvoiceMonth}`;
    if (targetKey === editingInvoice.key) return null;
    return allInvoicesMap.get(targetKey) ?? null;
  }, [editingInvoice, editCardId, editInvoiceMonth, allInvoicesMap]);

  const openPayModal = (inv: CardInvoiceSummary) => {
    setPayingInvoice(inv);
    setPayAccountId(activeAccounts[0]?.id || allActiveAccounts[0]?.id || '');
    setPayDate(getTodayDateStr());
  };

  const openEditInvoiceModal = (inv: CardInvoiceSummary) => {
    setEditingInvoice(inv);
    setEditCardId(inv.cardId);
    setEditInvoiceMonth(inv.invoiceMonth);
    setEditPayAccountId(
      inv.payment?.accountId || activeAccounts[0]?.id || allActiveAccounts[0]?.id || ''
    );
    setEditPayDate(inv.payment?.paidDate || getTodayDateStr());
    setEditError(null);
  };

  const handleConfirmPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !payingInvoice || !payAccountId) return;
    setBusy(true);
    try {
      await payCardInvoice(user.uid, payingInvoice, payAccountId, payDate);
      setPayingInvoice(null);
    } finally {
      setBusy(false);
    }
  };

  const handleRevert = async (inv: CardInvoiceSummary) => {
    if (!user) return;
    setBusy(true);
    try {
      await revertInvoicePayment(user.uid, inv);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEditInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingInvoice) return;
    setEditError(null);

    if (!editCardId) {
      setEditError('Selecione um cartão de crédito.');
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(editInvoiceMonth)) {
      setEditError('Informe um mês de fatura válido.');
      return;
    }
    if (editingInvoice.payment && !editPayAccountId) {
      setEditError('Selecione a conta pagadora da fatura.');
      return;
    }

    const targetCard = allCards.find((c) => c.id === editCardId);
    if (!targetCard) {
      setEditError('Cartão selecionado não encontrado.');
      return;
    }
    const targetProfileId = resolveEntityProfileId(targetCard.profileId, profiles);

    setBusy(true);
    try {
      const targetUnpaidTxs =
        targetMergeInvoice && !targetMergeInvoice.payment
          ? targetMergeInvoice.transactions
          : [];
      await updateCardInvoice(user.uid, editingInvoice, {
        targetCardId: editCardId,
        targetProfileId,
        targetInvoiceMonth: editInvoiceMonth,
        paymentAccountId: editingInvoice.payment ? editPayAccountId : undefined,
        paymentDate: editingInvoice.payment ? editPayDate : undefined,
        targetExistingUnpaidCents: targetUnpaidTxs.reduce(
          (sum, t) => sum + t.amountCents,
          0
        ),
        targetExistingUnpaidTxIds: targetUnpaidTxs.map((t) => t.id),
      });
      setEditingInvoice(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Não foi possível salvar as alterações da fatura.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteInvoice = async () => {
    if (!user || !deletingInvoice) return;
    setBusy(true);
    try {
      await deleteCardInvoice(user.uid, deletingInvoice);
      setDeletingInvoice(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!user || !deletingItem) return;
    setBusy(true);
    try {
      await deleteInvoiceTransaction(user.uid, deletingItem.invoice, deletingItem.tx);
      setDeletingItem(null);
    } finally {
      setBusy(false);
    }
  };

  const handleItemSaved = async (info: SavedTransactionInfo) => {
    if (!user || !editingItem) return;
    const { invoice, tx } = editingItem;

    const stayedInSameInvoice =
      info.paymentMethod === 'card' &&
      info.type === 'expense' &&
      info.cardId === invoice.cardId &&
      info.invoiceMonth === invoice.invoiceMonth;

    // 1. Keep source paid invoice payment total in sync
    if (invoice.payment) {
      if (stayedInSameInvoice) {
        const nextAmount = info.amountCents ?? tx.amountCents;
        if (nextAmount !== tx.amountCents) {
          const updatedTotal = invoice.totalCents - tx.amountCents + nextAmount;
          await syncPaidInvoicePayment(user.uid, invoice.payment, updatedTotal);
        }
      } else {
        // Launch moved to another invoice or switched to account/income
        const remainingTotal = invoice.totalCents - tx.amountCents;
        await syncPaidInvoicePayment(user.uid, invoice.payment, remainingTotal);
      }
    }

    // 2. If moved into another already-paid invoice, update its payment total too
    if (
      !stayedInSameInvoice &&
      info.paymentMethod === 'card' &&
      info.type === 'expense' &&
      info.cardId &&
      info.invoiceMonth
    ) {
      const targetInv = allInvoicesMap.get(`${info.cardId}__${info.invoiceMonth}`);
      if (targetInv?.payment) {
        const addedAmount = info.amountCents ?? tx.amountCents;
        await syncPaidInvoicePayment(
          user.uid,
          targetInv.payment,
          targetInv.totalCents + addedAmount
        );
      }
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold gf-text">
            Faturas de Cartão de Crédito
          </h2>
          <p className="text-xs gf-text-muted mt-0.5">
            Ao pagar uma fatura, o saldo da conta escolhida é debitado sem duplicar as compras nos relatórios de despesas. Você também pode editar ou apagar faturas e seus lançamentos abaixo.
          </p>
        </div>

        <select
          value={selectedCardId}
          onChange={(e) => setSelectedCardId(e.target.value)}
          className="gf-input px-3 py-2 text-sm"
        >
          <option value="all">Todos os cartões</option>
          {cards.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {invoices.length === 0 ? (
        <div className="gf-card p-12 text-center space-y-2">
          <p className="text-sm font-medium gf-text">
            Nenhuma fatura gerada até o momento.
          </p>
          <p className="text-xs gf-text-muted">
            Registre despesas utilizando um cartão de crédito para visualizar os ciclos de fatura aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {invoices.map((inv) => {
            const statusLabel =
              inv.status === 'paid'
                ? 'Fatura Paga'
                : inv.status === 'closed'
                  ? 'Fatura Fechada'
                  : 'Fatura Aberta';
            const statusColor =
              inv.status === 'paid'
                ? 'gf-text-success'
                : inv.status === 'closed'
                  ? 'gf-text-danger'
                  : 'gf-text-primary';

            return (
              <div key={inv.key} className="gf-card overflow-hidden">
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b gf-border-base">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: inv.cardColor }}
                    >
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold gf-text">
                        {inv.cardName} · {formatMonthLabel(inv.invoiceMonth)}
                      </h3>
                      <p className="text-xs gf-text-muted">
                        <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                        {' · '}
                        Fecha dia {inv.closingDay} · Vence dia {inv.dueDay}
                        {' · '}
                        {inv.transactions.length} lançamento(s)
                        {inv.payment && (
                          <>
                            {' · '}
                            Pago em {formatDateBR(inv.payment.paidDate)}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-left sm:text-right mr-1">
                      <p className="text-xs gf-text-muted">Total da Fatura</p>
                      <p className="text-lg font-bold font-mono tabular-nums gf-text">
                        {formatCentsToBRL(inv.totalCents)}
                      </p>
                    </div>

                    {inv.status === 'paid' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevert(inv)}
                        className="gf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Estornar Pagamento
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={activeAccounts.length === 0 && allActiveAccounts.length === 0}
                        onClick={() => openPayModal(inv)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-50 whitespace-nowrap"
                        style={{ backgroundColor: 'var(--gf-success)' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Pagar Fatura
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditInvoiceModal(inv)}
                      title="Editar fatura"
                      className="gf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDeletingInvoice(inv)}
                      title="Apagar fatura"
                      className="gf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap gf-text-danger hover:gf-bg-danger-soft"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Apagar
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="gf-table text-sm">
                    <tbody>
                      {inv.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="px-5 text-xs gf-text-muted tabular-nums whitespace-nowrap">
                            {formatDateBR(tx.date)}
                          </td>
                          <td className="px-4 font-medium gf-text">
                            {tx.description}
                          </td>
                          <td className="px-4 text-xs gf-text-muted whitespace-nowrap">
                            {catMap.get(tx.categoryId)?.name ?? 'Outros'}
                          </td>
                          <td className="px-4 text-right font-mono tabular-nums font-medium gf-text whitespace-nowrap">
                            {formatCentsToBRL(tx.amountCents)}
                          </td>
                          <td className="px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setEditingItem({ invoice: inv, tx })}
                                title="Editar lançamento da fatura"
                                aria-label={`Editar ${tx.description}`}
                                className="p-1.5 rounded-lg gf-text-muted hover:gf-text hover:gf-surface-secondary transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeletingItem({ invoice: inv, tx })}
                                title="Apagar lançamento da fatura"
                                aria-label={`Apagar ${tx.description}`}
                                className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:gf-bg-danger-soft transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pay Invoice Modal */}
      <Modal
        open={Boolean(payingInvoice)}
        title="Pagar Fatura do Cartão"
        subtitle={
          payingInvoice
            ? `${payingInvoice.cardName} · ${formatMonthLabel(payingInvoice.invoiceMonth)}`
            : undefined
        }
        onClose={() => setPayingInvoice(null)}
      >
        <form onSubmit={(e) => void handleConfirmPay(e)} className="space-y-4">
          <div className="p-4 rounded-lg gf-surface-secondary border gf-border-base flex items-center justify-between">
            <span className="text-xs gf-text-muted">Valor a debitar</span>
            <span className="text-lg font-bold font-mono tabular-nums gf-text">
              {formatCentsToBRL(payingInvoice?.totalCents ?? 0)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Conta Pagadora
            </label>
            <select
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {(activeAccounts.length > 0 ? activeAccounts : allActiveAccounts).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Data do Pagamento
            </label>
            <input
              type="date"
              required
              value={payDate}
              onChange={(e) => setPayDate(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div className="pt-3 flex justify-end gap-3 border-t gf-border-base">
            <button
              type="button"
              onClick={() => setPayingInvoice(null)}
              className="gf-btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold rounded-lg text-white"
              style={{ backgroundColor: 'var(--gf-success)' }}
            >
              {busy ? 'Quitando...' : 'Confirmar Pagamento'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Invoice Modal */}
      <Modal
        open={Boolean(editingInvoice)}
        title="Editar Fatura"
        subtitle={
          editingInvoice
            ? `${editingInvoice.cardName} · ${formatMonthLabel(editingInvoice.invoiceMonth)} (${editingInvoice.transactions.length} lançamento(s))`
            : undefined
        }
        onClose={() => {
          if (!busy) setEditingInvoice(null);
        }}
      >
        <form onSubmit={(e) => void handleConfirmEditInvoice(e)} className="space-y-4">
          {editError && (
            <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
              {editError}
            </div>
          )}

          <div className="p-4 rounded-lg gf-surface-secondary border gf-border-base flex items-center justify-between">
            <div>
              <p className="text-xs gf-text-muted">Resumo da Fatura</p>
              <p className="text-xs gf-text mt-0.5">
                {editingInvoice?.transactions.length ?? 0} lançamento(s) serão atualizados
              </p>
            </div>
            <span className="text-lg font-bold font-mono tabular-nums gf-text">
              {formatCentsToBRL(editingInvoice?.totalCents ?? 0)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Cartão de Crédito
            </label>
            <select
              value={editCardId}
              onChange={(e) => setEditCardId(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {selectableCards.map((card) => {
                const prof = profileMap.get(
                  resolveEntityProfileId(card.profileId, profiles)
                );
                return (
                  <option key={card.id} value={card.id}>
                    {card.name}
                    {profiles.length > 1 && prof ? ` (${prof.name})` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Mês da Fatura
            </label>
            <input
              type="month"
              required
              value={editInvoiceMonth}
              onChange={(e) => setEditInvoiceMonth(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm tabular-nums"
            />
          </div>

          {targetMergeInvoice && (
            <div className="p-3 rounded-lg gf-surface-secondary border gf-border-base text-xs gf-text-muted">
              Já existe uma fatura em{' '}
              <span className="font-semibold gf-text">
                {targetMergeInvoice.cardName} · {formatMonthLabel(targetMergeInvoice.invoiceMonth)}
              </span>{' '}
              ({targetMergeInvoice.transactions.length} lançamento(s),{' '}
              {formatCentsToBRL(targetMergeInvoice.totalCents)}). Ao salvar, os lançamentos serão unificados nessa fatura.
            </div>
          )}

          {editingInvoice?.payment && (
            <div className="pt-3 border-t gf-border-base space-y-3">
              <p className="text-xs font-semibold gf-text">
                Dados do Pagamento (Fatura Paga)
              </p>

              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Conta Pagadora
                </label>
                <select
                  value={editPayAccountId}
                  onChange={(e) => setEditPayAccountId(e.target.value)}
                  className="gf-input w-full px-3 py-2 text-sm"
                >
                  {editPaymentAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Data do Pagamento
                </label>
                <input
                  type="date"
                  required
                  value={editPayDate}
                  onChange={(e) => setEditPayDate(e.target.value)}
                  className="gf-input w-full px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          )}

          <p className="text-xs gf-text-muted">
            Para alterar descrição, categoria ou valor de uma compra específica, clique no ícone de lápis na linha do lançamento.
          </p>

          <div className="pt-3 flex justify-end gap-3 border-t gf-border-base">
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditingInvoice(null)}
              className="gf-btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="gf-btn-primary px-4 py-2 text-sm font-semibold"
            >
              {busy ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Entire Invoice Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingInvoice)}
        title="Apagar fatura inteira?"
        description={
          deletingInvoice
            ? `Tem certeza que deseja apagar a fatura de ${formatMonthLabel(
                deletingInvoice.invoiceMonth
              )} do cartão "${deletingInvoice.cardName}"? Todos os ${
                deletingInvoice.transactions.length
              } lançamento(s) totalizando ${formatCentsToBRL(
                deletingInvoice.totalCents
              )} serão excluídos permanentemente.${
                deletingInvoice.payment
                  ? ' O registro de pagamento desta fatura também será removido e o valor voltará para o saldo da conta pagadora.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Apagar Fatura"
        danger
        busy={busy}
        onCancel={() => setDeletingInvoice(null)}
        onConfirm={() => void handleConfirmDeleteInvoice()}
      />

      {/* Delete Single Invoice Item Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Apagar lançamento da fatura?"
        description={
          deletingItem
            ? `Deseja excluir "${deletingItem.tx.description}" (${formatCentsToBRL(
                deletingItem.tx.amountCents
              )}) da fatura de ${formatMonthLabel(deletingItem.invoice.invoiceMonth)}?${
                deletingItem.invoice.payment
                  ? ' Como esta fatura já está paga, o valor pago registrado será ajustado automaticamente.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Apagar Lançamento"
        danger
        busy={busy}
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => void handleConfirmDeleteItem()}
      />

      {/* Edit Single Invoice Item Modal */}
      <TransactionModal
        open={Boolean(editingItem)}
        editingTransaction={editingItem?.tx ?? null}
        defaultType="expense"
        defaultPaymentMethod="card"
        onSaved={(info) => void handleItemSaved(info)}
        onClose={() => setEditingItem(null)}
      />
    </div>
  );
}

