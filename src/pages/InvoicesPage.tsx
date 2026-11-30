import React, { useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, RotateCcw } from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeCardInvoices,
  formatCentsToBRL,
  formatDateBR,
  formatMonthLabel,
  getTodayDateStr,
} from '../lib/financeMath';
import { payCardInvoice, revertInvoicePayment } from '../services/firestoreService';
import type { CardInvoiceSummary } from '../types/finance';

export function InvoicesPage() {
  const { user } = useAuth();
  const { cards, transactions, invoicePayments, accounts, categories } =
    useFinanceData();

  const [selectedCardId, setSelectedCardId] = useState('all');
  const [payingInvoice, setPayingInvoice] = useState<CardInvoiceSummary | null>(null);
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(getTodayDateStr());
  const [busy, setBusy] = useState(false);

  const activeAccounts = accounts.filter((a) => !a.archived);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const invoices = useMemo(() => {
    const all = computeCardInvoices(cards, transactions, invoicePayments);
    if (selectedCardId === 'all') return all;
    return all.filter((inv) => inv.cardId === selectedCardId);
  }, [cards, transactions, invoicePayments, selectedCardId]);

  const openPayModal = (inv: CardInvoiceSummary) => {
    setPayingInvoice(inv);
    setPayAccountId(activeAccounts[0]?.id || '');
    setPayDate(getTodayDateStr());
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

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold gf-text">
            Faturas de Cartão de Crédito
          </h2>
          <p className="text-xs gf-text-muted mt-0.5">
            Ao pagar uma fatura, o saldo da conta escolhida é debitado sem duplicar as compras nos relatórios de despesas.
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
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b gf-border-base">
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
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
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
                        disabled={activeAccounts.length === 0}
                        onClick={() => openPayModal(inv)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-50 whitespace-nowrap"
                        style={{ backgroundColor: 'var(--gf-success)' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Pagar Fatura
                      </button>
                    )}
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
                          <td className="px-5 text-right font-mono tabular-nums font-medium gf-text whitespace-nowrap">
                            {formatCentsToBRL(tx.amountCents)}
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
              {activeAccounts.map((acc) => (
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
    </div>
  );
}
