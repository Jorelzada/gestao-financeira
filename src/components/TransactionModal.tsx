import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, CreditCard as CardIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeInvoiceMonth,
  formatCentsToBRL,
  formatCentsToInput,
  formatMonthLabel,
  getTodayDateStr,
  parseBRLToCents,
  resolveEntityProfileId,
  splitInstallmentsInCents,
} from '../lib/financeMath';
import {
  createTransactionOrInstallments,
  updateTransaction,
} from '../services/firestoreService';
import type {
  PaymentMethod,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { Modal } from './ui/Modal';

export interface SavedTransactionInfo {
  action: 'create' | 'update';
  type: TransactionType;
  status: TransactionStatus;
  date: string;
  invoiceMonth: string;
  paymentMethod: PaymentMethod;
  profileId: string;
  description: string;
  amountCents?: number;
  cardId?: string;
}

interface TransactionModalProps {
  open: boolean;
  editingTransaction?: Transaction | null;
  defaultType?: TransactionType;
  defaultPaymentMethod?: PaymentMethod;
  onSaved?: (info: SavedTransactionInfo) => void;
  onClose: () => void;
}

export function TransactionModal({
  open,
  editingTransaction,
  defaultType = 'expense',
  defaultPaymentMethod = 'account',
  onSaved,
  onClose,
}: TransactionModalProps) {
  const { user } = useAuth();
  const {
    profiles,
    defaultWriteProfileId,
    allAccounts,
    allCards,
    categories,
  } = useFinanceData();

  const [profileId, setProfileId] = useState(defaultWriteProfileId);
  const [type, setType] = useState<TransactionType>(defaultType);
  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(getTodayDateStr());
  const [categoryId, setCategoryId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(defaultPaymentMethod);
  const [accountId, setAccountId] = useState('');
  const [cardId, setCardId] = useState('');
  const [invoiceMonth, setInvoiceMonth] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [installmentsCount, setInstallmentsCount] = useState(1);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statusManuallySetRef = useRef(false);
  const invoiceMonthManuallySetRef = useRef(false);

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles]
  );

  // All non-archived accounts; current profile first, plus currently edited archived/other account if any
  const selectableAccounts = useMemo(() => {
    const active = allAccounts.filter((a) => !a.archived);
    const inProfile = active.filter(
      (a) => resolveEntityProfileId(a.profileId, profiles) === profileId
    );
    const otherProfiles = active.filter(
      (a) => resolveEntityProfileId(a.profileId, profiles) !== profileId
    );
    const ordered = [...inProfile, ...otherProfiles];

    if (
      editingTransaction?.accountId &&
      !ordered.some((a) => a.id === editingTransaction.accountId)
    ) {
      const existingAcc = allAccounts.find((a) => a.id === editingTransaction.accountId);
      if (existingAcc) ordered.unshift(existingAcc);
    }
    return ordered;
  }, [allAccounts, profiles, profileId, editingTransaction]);

  // All non-archived cards across profiles; current profile first, plus currently edited archived card if any
  const selectableCards = useMemo(() => {
    const active = allCards.filter((c) => !c.archived);
    const inProfile = active.filter(
      (c) => resolveEntityProfileId(c.profileId, profiles) === profileId
    );
    const otherProfiles = active.filter(
      (c) => resolveEntityProfileId(c.profileId, profiles) !== profileId
    );
    const ordered = [...inProfile, ...otherProfiles];

    if (
      editingTransaction?.cardId &&
      !ordered.some((c) => c.id === editingTransaction.cardId)
    ) {
      const existingCard = allCards.find((c) => c.id === editingTransaction.cardId);
      if (existingCard) ordered.unshift(existingCard);
    }
    return ordered;
  }, [allCards, profiles, profileId, editingTransaction]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const selectedCard = useMemo(
    () => allCards.find((c) => c.id === cardId) ?? null,
    [allCards, cardId]
  );

  const selectedAccount = useMemo(
    () => allAccounts.find((a) => a.id === accountId) ?? null,
    [allAccounts, accountId]
  );

  // Single atomic initialization effect when the modal opens or target editingTransaction changes.
  // Avoids secondary effects clobbering editing state on the first render pass.
  useEffect(() => {
    if (!open) return;
    setError(null);
    statusManuallySetRef.current = false;
    invoiceMonthManuallySetRef.current = false;

    const today = getTodayDateStr();
    const allActiveAccs = allAccounts.filter((a) => !a.archived);
    const allActiveCards = allCards.filter((c) => !c.archived);

    if (editingTransaction) {
      const editPid = resolveEntityProfileId(editingTransaction.profileId, profiles);
      const profAccs = allActiveAccs.filter(
        (a) => resolveEntityProfileId(a.profileId, profiles) === editPid
      );
      const profCards = allActiveCards.filter(
        (c) => resolveEntityProfileId(c.profileId, profiles) === editPid
      );
      const resolvedAccId =
        editingTransaction.accountId || profAccs[0]?.id || allActiveAccs[0]?.id || '';
      const resolvedCardId =
        editingTransaction.cardId || profCards[0]?.id || allActiveCards[0]?.id || '';
      const resolvedCard = allCards.find((c) => c.id === resolvedCardId);
      const resolvedInvoiceMonth =
        editingTransaction.paymentMethod === 'card' && editingTransaction.invoiceMonth
          ? editingTransaction.invoiceMonth
          : computeInvoiceMonth(editingTransaction.date, resolvedCard?.closingDay ?? 10);

      setProfileId(editPid);
      setType(editingTransaction.type);
      setDescription(editingTransaction.description);
      setAmountText(formatCentsToInput(editingTransaction.amountCents));
      setDate(editingTransaction.date);
      setCategoryId(
        editingTransaction.categoryId ||
          categories.find((c) => c.type === editingTransaction.type)?.id ||
          ''
      );
      setPaymentMethod(
        editingTransaction.type === 'income' ? 'account' : editingTransaction.paymentMethod
      );
      setAccountId(resolvedAccId);
      setCardId(resolvedCardId);
      setInvoiceMonth(resolvedInvoiceMonth);
      setStatus(editingTransaction.status);
      setInstallmentsCount(1);
      setNotes(editingTransaction.notes ?? '');
      statusManuallySetRef.current = true;
    } else {
      const initPid = defaultWriteProfileId;
      const profAccs = allActiveAccs.filter(
        (a) => resolveEntityProfileId(a.profileId, profiles) === initPid
      );
      const profCards = allActiveCards.filter(
        (c) => resolveEntityProfileId(c.profileId, profiles) === initPid
      );
      const defaultAcc = profAccs[0] ?? allActiveAccs[0] ?? null;
      const defaultCard = profCards[0] ?? allActiveCards[0] ?? null;
      const initMethod: PaymentMethod =
        defaultType === 'income'
          ? 'account'
          : defaultPaymentMethod === 'card' && defaultCard
            ? 'card'
            : 'account';

      const effectivePid =
        initMethod === 'card' && defaultCard
          ? resolveEntityProfileId(defaultCard.profileId, profiles)
          : defaultAcc
            ? resolveEntityProfileId(defaultAcc.profileId, profiles)
            : initPid;

      setProfileId(effectivePid);
      setType(defaultType);
      setDescription('');
      setAmountText('');
      setDate(today);
      const firstCat = categories.find((c) => c.type === defaultType);
      setCategoryId(firstCat?.id || '');
      setPaymentMethod(initMethod);
      setAccountId(defaultAcc?.id || '');
      setCardId(defaultCard?.id || '');
      setInvoiceMonth(computeInvoiceMonth(today, defaultCard?.closingDay ?? 10));
      setStatus('paid');
      setInstallmentsCount(1);
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingTransaction?.id, defaultType, defaultPaymentMethod, defaultWriteProfileId]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const validCats = categories.filter((c) => c.type === nextType);
    if (validCats.length > 0 && !validCats.some((c) => c.id === categoryId)) {
      setCategoryId(validCats[0].id);
    }
    if (nextType === 'income') {
      setPaymentMethod('account');
      if (!accountId && selectableAccounts.length > 0) {
        const nextAcc = selectableAccounts[0];
        setAccountId(nextAcc.id);
        setProfileId(resolveEntityProfileId(nextAcc.profileId, profiles));
      }
    }
  };

  const handleProfileChange = (nextPid: string) => {
    setProfileId(nextPid);
    const activeAccs = allAccounts.filter(
      (a) => !a.archived && resolveEntityProfileId(a.profileId, profiles) === nextPid
    );
    const activeCrds = allCards.filter(
      (c) => !c.archived && resolveEntityProfileId(c.profileId, profiles) === nextPid
    );

    if (paymentMethod === 'account') {
      if (activeAccs.length > 0 && !activeAccs.some((a) => a.id === accountId)) {
        setAccountId(activeAccs[0].id);
      }
    } else if (activeCrds.length > 0 && !activeCrds.some((c) => c.id === cardId)) {
      const nextCard = activeCrds[0];
      setCardId(nextCard.id);
      if (!invoiceMonthManuallySetRef.current) {
        setInvoiceMonth(computeInvoiceMonth(date, nextCard.closingDay));
      }
    }
  };

  const handlePaymentMethodChange = (nextMethod: PaymentMethod) => {
    setPaymentMethod(nextMethod);
    if (nextMethod === 'card') {
      const currentValid = selectableCards.find((c) => c.id === cardId);
      const targetCard = currentValid ?? selectableCards[0] ?? null;
      if (targetCard) {
        setCardId(targetCard.id);
        const cardPid = resolveEntityProfileId(targetCard.profileId, profiles);
        if (cardPid !== profileId) {
          setProfileId(cardPid);
        }
        if (!invoiceMonthManuallySetRef.current) {
          setInvoiceMonth(computeInvoiceMonth(date, targetCard.closingDay));
        }
      }
    } else {
      const currentValid = selectableAccounts.find((a) => a.id === accountId);
      const targetAcc = currentValid ?? selectableAccounts[0] ?? null;
      if (targetAcc) {
        setAccountId(targetAcc.id);
        const accPid = resolveEntityProfileId(targetAcc.profileId, profiles);
        if (accPid !== profileId) {
          setProfileId(accPid);
        }
      }
    }
  };

  const handleCardChange = (nextCardId: string) => {
    setCardId(nextCardId);
    const chosen = allCards.find((c) => c.id === nextCardId);
    if (chosen) {
      const cardPid = resolveEntityProfileId(chosen.profileId, profiles);
      if (cardPid !== profileId) {
        setProfileId(cardPid);
      }
      if (!invoiceMonthManuallySetRef.current) {
        setInvoiceMonth(computeInvoiceMonth(date, chosen.closingDay));
      }
    }
  };

  const handleAccountChange = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    const chosen = allAccounts.find((a) => a.id === nextAccountId);
    if (chosen) {
      const accPid = resolveEntityProfileId(chosen.profileId, profiles);
      if (accPid !== profileId) {
        setProfileId(accPid);
      }
    }
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    const today = getTodayDateStr();

    if (!editingTransaction && !statusManuallySetRef.current && nextDate) {
      setStatus(nextDate > today ? 'pending' : 'paid');
    }

    if (paymentMethod === 'card' && nextDate && !invoiceMonthManuallySetRef.current) {
      setInvoiceMonth(computeInvoiceMonth(nextDate, selectedCard?.closingDay ?? 10));
    }
  };

  const totalCents = parseBRLToCents(amountText);
  const perInstallmentPreview =
    installmentsCount > 1 && totalCents > 0
      ? splitInstallmentsInCents(totalCents, installmentsCount)[0]
      : 0;

  const isCardExpense = type === 'expense' && paymentMethod === 'card';
  const effectiveInvoiceMonth = isCardExpense
    ? /^\d{4}-\d{2}$/.test(invoiceMonth)
      ? invoiceMonth
      : computeInvoiceMonth(date, selectedCard?.closingDay ?? 10)
    : '';
  const todayStr = getTodayDateStr();
  const isFutureDate = Boolean(date && date > todayStr);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (!description.trim()) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }
    if (totalCents <= 0) {
      setError('O valor deve ser maior que zero.');
      return;
    }

    const resolvedCategoryId =
      categoryId && categories.some((c) => c.id === categoryId)
        ? categoryId
        : filteredCategories[0]?.id || '';
    if (!resolvedCategoryId) {
      setError('Selecione ou crie uma categoria primeiro.');
      return;
    }

    const finalMethod: PaymentMethod = type === 'income' ? 'account' : paymentMethod;

    if (finalMethod === 'account' && !accountId) {
      setError('Selecione ou cadastre uma conta financeira antes de salvar.');
      return;
    }
    if (finalMethod === 'card' && !cardId) {
      setError('Selecione ou cadastre um cartão de crédito antes de salvar.');
      return;
    }

    const chosenCard = finalMethod === 'card' ? allCards.find((c) => c.id === cardId) : null;
    const chosenAcc = finalMethod === 'account' ? allAccounts.find((a) => a.id === accountId) : null;
    if (finalMethod === 'card' && !chosenCard) {
      setError('O cartão selecionado não foi encontrado. Escolha outro cartão.');
      return;
    }
    if (finalMethod === 'account' && !chosenAcc) {
      setError('A conta selecionada não foi encontrada. Escolha outra conta.');
      return;
    }

    // Keep transaction profile aligned with its card/account when those exist
    const finalProfileId =
      finalMethod === 'card' && chosenCard
        ? resolveEntityProfileId(chosenCard.profileId, profiles)
        : profileId;

    const finalInvoiceMonth =
      finalMethod === 'card'
        ? /^\d{4}-\d{2}$/.test(effectiveInvoiceMonth)
          ? effectiveInvoiceMonth
          : computeInvoiceMonth(date, chosenCard?.closingDay ?? 10)
        : '';

    const finalStatus: TransactionStatus =
      finalMethod === 'card'
        ? editingTransaction && editingTransaction.paymentMethod === 'card'
          ? editingTransaction.status
          : 'pending'
        : status;

    setSaving(true);
    try {
      if (editingTransaction) {
        await updateTransaction(user.uid, editingTransaction.id, {
          profileId: finalProfileId,
          type,
          description: description.trim(),
          amountCents: totalCents,
          date,
          categoryId: resolvedCategoryId,
          paymentMethod: finalMethod,
          accountId: finalMethod === 'account' ? accountId : '',
          cardId: finalMethod === 'card' ? cardId : '',
          cardClosingDay: chosenCard?.closingDay ?? 10,
          invoiceMonthOverride: finalMethod === 'card' ? finalInvoiceMonth : undefined,
          status: finalStatus,
          notes,
        });
      } else {
        await createTransactionOrInstallments(user.uid, {
          profileId: finalProfileId,
          type,
          description: description.trim(),
          totalAmountCents: totalCents,
          date,
          categoryId: resolvedCategoryId,
          paymentMethod: finalMethod,
          accountId: finalMethod === 'account' ? accountId : '',
          cardId: finalMethod === 'card' ? cardId : '',
          cardClosingDay: chosenCard?.closingDay ?? 10,
          invoiceMonthOverride: finalMethod === 'card' ? finalInvoiceMonth : undefined,
          status: finalStatus,
          installmentsCount,
          notes,
        });
      }

      onSaved?.({
        action: editingTransaction ? 'update' : 'create',
        type,
        status: finalStatus,
        date,
        invoiceMonth: finalInvoiceMonth,
        paymentMethod: finalMethod,
        profileId: finalProfileId,
        description: description.trim(),
        amountCents: totalCents,
        cardId: finalMethod === 'card' ? cardId : '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar lançamento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={editingTransaction ? 'Editar Lançamento' : 'Novo Lançamento'}
      subtitle="Valores armazenados em centavos exatos para precisão financeira."
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
            {error}
          </div>
        )}

        {/* Type Segmented Control */}
        <div>
          <label className="block text-xs font-medium gf-text-muted mb-1.5">
            Tipo de Lançamento (Receita ou Despesa)
          </label>
          <div className="grid grid-cols-2 gap-1 p-1 gf-segmented">
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              className={`py-2 text-xs font-semibold transition-colors ${
                type === 'expense'
                  ? 'gf-segmented-active gf-text-danger'
                  : 'gf-text-muted hover:gf-text'
              }`}
            >
              Despesa (Saída)
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              className={`py-2 text-xs font-semibold transition-colors ${
                type === 'income'
                  ? 'gf-segmented-active gf-text-success'
                  : 'gf-text-muted hover:gf-text'
              }`}
            >
              Receita (Entrada)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Perfil
            </label>
            <select
              value={profileId}
              onChange={(e) => handleProfileChange(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {profiles.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Descrição
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Supermercado, Salário, Notebook..."
              className="gf-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              {installmentsCount > 1 ? 'Valor Total (R$)' : 'Valor (R$)'}
            </label>
            <input
              type="text"
              required
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="0,00"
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
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Categoria
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {type === 'expense' && (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Forma de Pagamento
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => handlePaymentMethodChange(e.target.value as PaymentMethod)}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                <option value="account">Conta / Saldo</option>
                <option value="card" disabled={selectableCards.length === 0}>
                  {selectableCards.length === 0
                    ? 'Cartão (cadastre um cartão primeiro)'
                    : 'Cartão de Crédito'}
                </option>
              </select>
            </div>
          )}

          {!isCardExpense ? (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Conta Financeira
              </label>
              <select
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
                disabled={selectableAccounts.length === 0}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                {selectableAccounts.length === 0 ? (
                  <option value="">Cadastre uma conta primeiro</option>
                ) : (
                  selectableAccounts.map((acc) => {
                    const accPid = resolveEntityProfileId(acc.profileId, profiles);
                    const accProfName = profileMap.get(accPid)?.name;
                    const suffixParts: string[] = [];
                    if (accPid !== profileId && accProfName) suffixParts.push(accProfName);
                    if (acc.archived) suffixParts.push('Arquivada');
                    const suffix = suffixParts.length > 0 ? ` (${suffixParts.join(' · ')})` : '';
                    return (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                        {suffix}
                      </option>
                    );
                  })
                )}
              </select>
              {selectedAccount &&
                resolveEntityProfileId(selectedAccount.profileId, profiles) !== profileId && (
                  <p className="text-[11px] gf-text-muted mt-1">
                    Esta conta pertence ao perfil{' '}
                    {profileMap.get(resolveEntityProfileId(selectedAccount.profileId, profiles))?.name}.
                  </p>
                )}
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Cartão de Crédito
                </label>
                <select
                  value={cardId}
                  onChange={(e) => handleCardChange(e.target.value)}
                  className="gf-input w-full px-3 py-2 text-sm"
                >
                  {selectableCards.map((card) => {
                    const cardPid = resolveEntityProfileId(card.profileId, profiles);
                    const cardProfName = profileMap.get(cardPid)?.name;
                    const suffixParts = [card.brand];
                    if (cardPid !== profileId && cardProfName) suffixParts.push(cardProfName);
                    if (card.archived) suffixParts.push('Arquivado');
                    return (
                      <option key={card.id} value={card.id}>
                        {card.name} ({suffixParts.join(' · ')})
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
                  value={effectiveInvoiceMonth}
                  onChange={(e) => {
                    invoiceMonthManuallySetRef.current = true;
                    setInvoiceMonth(e.target.value);
                  }}
                  className="gf-input w-full px-3 py-2 text-sm tabular-nums"
                />
              </div>

              {selectedCard && effectiveInvoiceMonth && (
                <div className="sm:col-span-2 p-2.5 rounded-lg gf-surface-secondary border gf-border-base flex items-start gap-2 text-xs gf-text-muted">
                  <CardIcon className="w-4 h-4 gf-text-primary shrink-0 mt-0.5" />
                  <span className="leading-relaxed">
                    Entrará na fatura de{' '}
                    <strong className="gf-text">
                      {formatMonthLabel(effectiveInvoiceMonth)}
                    </strong>{' '}
                    do cartão <strong className="gf-text">{selectedCard.name}</strong> (fechamento dia{' '}
                    {selectedCard.closingDay}).
                    {date && effectiveInvoiceMonth !== date.slice(0, 7)
                      ? ' Como a data é igual ou posterior ao fechamento, a cobrança vai para a próxima fatura — você pode alterar o mês da fatura acima.'
                      : ''}
                  </span>
                </div>
              )}
            </>
          )}

          {!isCardExpense && (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => {
                  statusManuallySetRef.current = true;
                  setStatus(e.target.value as TransactionStatus);
                }}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                <option value="paid">
                  {type === 'income' ? 'Recebida (já entrou na conta)' : 'Paga'}
                </option>
                <option value="pending">
                  {type === 'income' ? 'Pendente (a receber)' : 'Pendente (a pagar)'}
                </option>
              </select>
            </div>
          )}

          {!isCardExpense && type === 'income' && status === 'pending' && (
            <div className="sm:col-span-2 p-2.5 rounded-lg gf-bg-warning-soft border gf-border-base flex items-start gap-2 text-xs">
              <Clock className="w-4 h-4 gf-text-warning shrink-0 mt-0.5" />
              <span className="gf-text leading-relaxed">
                <strong className="gf-text-warning">Receita pendente (A receber):</strong>{' '}
                {isFutureDate
                  ? 'Data futura detectada automaticamente. '
                  : ''}
                Ela será exibida em <strong>Receitas Pendentes</strong> no painel e nos lançamentos, e só somará no saldo da conta quando você confirmar o recebimento.
              </span>
            </div>
          )}

          {!editingTransaction && type === 'expense' && (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Parcelas
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={installmentsCount}
                onChange={(e) =>
                  setInstallmentsCount(Math.max(1, Math.min(72, Number(e.target.value) || 1)))
                }
                className="gf-input w-full px-3 py-2 text-sm tabular-nums"
              />
              {installmentsCount > 1 && totalCents > 0 && (
                <p className="text-[11px] gf-text-muted mt-1 tabular-nums">
                  {installmentsCount}x de {formatCentsToBRL(perInstallmentPreview)}
                </p>
              )}
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Observações (opcional)
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes adicionais..."
              className="gf-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="pt-3 flex items-center justify-end gap-3 border-t gf-border-base">
          <button
            type="button"
            onClick={onClose}
            className="gf-btn-secondary px-4 py-2 text-sm font-medium"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="gf-btn-primary px-5 py-2 text-sm font-semibold disabled:opacity-60"
          >
            {saving
              ? 'Salvando...'
              : editingTransaction
                ? 'Salvar Alterações'
                : 'Registrar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
