import React, { useMemo, useState } from 'react';
import { CreditCard as CardIcon, Layers, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { ColorPickerField } from '../components/ui/ColorPickerField';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { MonthNavigator } from '../components/ui/MonthNavigator';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeCardInvoices,
  computeCardLimitBreakdown,
  formatCentsToBRL,
  formatCentsToInput,
  formatMonthLabel,
  formatShortMonth,
  parseBRLToCents,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  createCard,
  deleteCard,
  recordCardTotalSpend,
  updateCard,
} from '../services/firestoreService';
import type { CreditCard } from '../types/finance';

export function CardsPage() {
  const { user } = useAuth();
  const {
    activeMonth,
    cards,
    transactions,
    invoicePayments,
    categories,
    profiles,
    activeProfileScope,
    defaultWriteProfileId,
  } = useFinanceData();

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [deleting, setDeleting] = useState<CreditCard | null>(null);
  const [busy, setBusy] = useState(false);

  // Card create/edit form state
  const [profileId, setProfileId] = useState(defaultWriteProfileId);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('Mastercard');
  const [limitText, setLimitText] = useState('3000,00');
  const [initialSpendText, setInitialSpendText] = useState('0,00');
  const [initialAvailableText, setInitialAvailableText] = useState('3000,00');
  const [closingDayText, setClosingDayText] = useState('10');
  const [dueDayText, setDueDayText] = useState('17');
  const [color, setColor] = useState('#0F172A');

  const parseDayOfMonth = (raw: string, fallback: number): number => {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(1, Math.min(31, parsed));
  };

  // Individual card spend & limit modal state
  const [spendCard, setSpendCard] = useState<CreditCard | null>(null);
  const [spendMode, setSpendMode] = useState<'set_total' | 'add'>('set_total');
  const [spendMonth, setSpendMonth] = useState(activeMonth);
  const [spendLimitText, setSpendLimitText] = useState('');
  const [spendMonthlyText, setSpendMonthlyText] = useState('');
  const [spendAvailableText, setSpendAvailableText] = useState('');
  const [spendAddAmountText, setSpendAddAmountText] = useState('');
  const [spendCategoryId, setSpendCategoryId] = useState('');
  const [spendDescription, setSpendDescription] = useState('');
  const [spendError, setSpendError] = useState<string | null>(null);

  const invoices = useMemo(
    () => computeCardInvoices(cards, transactions, invoicePayments),
    [cards, transactions, invoicePayments]
  );

  const cardBreakdowns = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeCardLimitBreakdown>>();
    for (const card of cards) {
      map.set(card.id, computeCardLimitBreakdown(card, activeMonth, transactions, invoices));
    }
    return map;
  }, [cards, activeMonth, transactions, invoices]);

  const defaultExpenseCategoryId =
    expenseCategories.find((c) => c.name.toLowerCase().includes('compra'))?.id ||
    expenseCategories[0]?.id ||
    '';

  const openCreate = () => {
    setEditing(null);
    setProfileId(defaultWriteProfileId);
    setName('');
    setBrand('Mastercard');
    setLimitText('3000,00');
    setInitialSpendText('0,00');
    setInitialAvailableText('3000,00');
    setClosingDayText('10');
    setDueDayText('17');
    setColor('#0F172A');
    setModalOpen(true);
  };

  const openEdit = (card: CreditCard) => {
    setEditing(card);
    setProfileId(resolveEntityProfileId(card.profileId, profiles));
    setName(card.name);
    setBrand(card.brand);
    setLimitText(formatCentsToInput(card.limitCents));
    setInitialSpendText('');
    setInitialAvailableText('');
    setClosingDayText(String(card.closingDay));
    setDueDayText(String(card.dueDay));
    setColor(card.color);
    setModalOpen(true);
  };

  // Create-modal 3-field sync handlers (for new card with 0 active installments)
  const handleCreateLimitChange = (val: string) => {
    setLimitText(val);
    if (editing) return;
    const limitCents = Math.max(0, parseBRLToCents(val));
    const spendCents = Math.max(0, parseBRLToCents(initialSpendText));
    setInitialAvailableText(formatCentsToInput(Math.max(0, limitCents - spendCents)));
  };

  const handleCreateSpendChange = (val: string) => {
    setInitialSpendText(val);
    const limitCents = Math.max(0, parseBRLToCents(limitText));
    const spendCents = Math.max(0, parseBRLToCents(val));
    setInitialAvailableText(formatCentsToInput(Math.max(0, limitCents - spendCents)));
  };

  const handleCreateAvailableChange = (val: string) => {
    setInitialAvailableText(val);
    const limitCents = Math.max(0, parseBRLToCents(limitText));
    const availCents = Math.max(0, parseBRLToCents(val));
    setInitialSpendText(formatCentsToInput(Math.max(0, limitCents - availCents)));
  };

  const openSpendModal = (card: CreditCard) => {
    const breakdown = computeCardLimitBreakdown(card, activeMonth, transactions, invoices);
    setSpendCard(card);
    setSpendMode('set_total');
    setSpendMonth(activeMonth);
    setSpendLimitText(formatCentsToInput(breakdown.limitCents));
    setSpendMonthlyText(formatCentsToInput(breakdown.monthlySpendCents));
    setSpendAvailableText(formatCentsToInput(breakdown.availableLimitCents));
    setSpendAddAmountText('');
    setSpendCategoryId(defaultExpenseCategoryId);
    setSpendDescription(`Gasto Total — ${card.name}`);
    setSpendError(null);
  };

  const spendBreakdown = useMemo(() => {
    if (!spendCard) return null;
    return computeCardLimitBreakdown(spendCard, spendMonth, transactions, invoices);
  }, [spendCard, spendMonth, transactions, invoices]);

  const handleSpendMonthChange = (nextMonth: string) => {
    if (!/^\d{4}-\d{2}$/.test(nextMonth)) return;
    setSpendMonth(nextMonth);
    setSpendError(null);
    if (!spendCard) return;
    const nextBreakdown = computeCardLimitBreakdown(spendCard, nextMonth, transactions, invoices);
    if (spendMode === 'set_total') {
      const currentLimitCents = Math.max(0, parseBRLToCents(spendLimitText));
      const committedWithoutMonthSpend =
        nextBreakdown.activeInstallmentsCents + nextBreakdown.otherMonthsNonInstallmentCents;
      const nextAvail = Math.max(
        0,
        currentLimitCents - nextBreakdown.monthlySpendCents - committedWithoutMonthSpend
      );
      setSpendMonthlyText(formatCentsToInput(nextBreakdown.monthlySpendCents));
      setSpendAvailableText(formatCentsToInput(nextAvail));
    }
  };

  // Spend-modal 3-field sync handlers (taking activeInstallments + otherMonths into account)
  const committedOutsideMonthlyCents = spendBreakdown
    ? spendBreakdown.activeInstallmentsCents + spendBreakdown.otherMonthsNonInstallmentCents
    : 0;

  const handleSpendLimitChange = (val: string) => {
    setSpendLimitText(val);
    setSpendError(null);
    const newLimit = Math.max(0, parseBRLToCents(val));
    const curMonthly = Math.max(0, parseBRLToCents(spendMonthlyText));
    const nextAvail = Math.max(0, newLimit - curMonthly - committedOutsideMonthlyCents);
    setSpendAvailableText(formatCentsToInput(nextAvail));
  };

  const handleSpendMonthlyChange = (val: string) => {
    setSpendMonthlyText(val);
    setSpendError(null);
    const curLimit = Math.max(0, parseBRLToCents(spendLimitText));
    const newMonthly = Math.max(0, parseBRLToCents(val));
    const nextAvail = Math.max(0, curLimit - newMonthly - committedOutsideMonthlyCents);
    setSpendAvailableText(formatCentsToInput(nextAvail));
  };

  const handleSpendAvailableChange = (val: string) => {
    setSpendAvailableText(val);
    setSpendError(null);
    const curLimit = Math.max(0, parseBRLToCents(spendLimitText));
    const newAvail = Math.max(0, parseBRLToCents(val));
    const derivedMonthly = Math.max(0, curLimit - newAvail - committedOutsideMonthlyCents);
    setSpendMonthlyText(formatCentsToInput(derivedMonthly));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    setBusy(true);
    try {
      const limitCents = Math.max(0, parseBRLToCents(limitText));
      const safeName = name.trim();
      const safeBrand = brand.trim() || 'Virtual';
      const closingDay = parseDayOfMonth(closingDayText, 10);
      const dueDay = parseDayOfMonth(dueDayText, 17);
      if (editing) {
        await updateCard(user.uid, editing.id, {
          profileId,
          name: safeName,
          brand: safeBrand,
          limitCents,
          closingDay,
          dueDay,
          color,
        });
      } else {
        const createdId = await createCard(user.uid, {
          profileId,
          name: safeName,
          brand: safeBrand,
          limitCents,
          closingDay,
          dueDay,
          color,
        });

        const initialSpendCents = Math.max(0, parseBRLToCents(initialSpendText));
        if (initialSpendCents > 0 && defaultExpenseCategoryId) {
          await recordCardTotalSpend(user.uid, {
            card: {
              id: createdId,
              userId: user.uid,
              profileId,
              name: safeName,
              brand: safeBrand,
              limitCents,
              closingDay,
              dueDay,
              color,
              archived: false,
            },
            invoiceMonth: activeMonth,
            categoryId: defaultExpenseCategoryId,
            description: `Gasto Total — ${safeName}`,
            amountCents: initialSpendCents,
            mode: 'set_total',
            itemizedTotalCents: 0,
          });
        }
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !spendCard || !spendBreakdown) return;
    setSpendError(null);

    if (!spendCategoryId) {
      setSpendError('Crie ou selecione uma categoria de despesa antes de registrar.');
      return;
    }

    if (spendMode === 'add') {
      const addCents = parseBRLToCents(spendAddAmountText);
      if (addCents <= 0) {
        setSpendError('Informe um valor maior que zero para adicionar.');
        return;
      }

      setBusy(true);
      try {
        await recordCardTotalSpend(user.uid, {
          card: spendCard,
          invoiceMonth: spendMonth,
          categoryId: spendCategoryId,
          description: spendDescription.trim() || `Gasto Avulso — ${spendCard.name}`,
          amountCents: addCents,
          mode: 'add',
        });
        setSpendCard(null);
      } finally {
        setBusy(false);
      }
      return;
    }

    const nextLimitCents = parseBRLToCents(spendLimitText);
    const nextMonthlySpendCents = parseBRLToCents(spendMonthlyText);

    if (nextLimitCents <= 0) {
      setSpendError('Informe um Limite Total maior que zero para o cartão.');
      return;
    }

    if (nextMonthlySpendCents < 0) {
      setSpendError('O Gasto Mensal não pode ser negativo.');
      return;
    }

    if (nextMonthlySpendCents < spendBreakdown.itemizedMonthlySpendCents) {
      setSpendError(
        `Já existem ${formatCentsToBRL(spendBreakdown.itemizedMonthlySpendCents)} em compras avulsas/detalhadas nesta fatura. Informe um Gasto Mensal igual ou maior, ou ajuste os lançamentos individuais.`
      );
      return;
    }

    setBusy(true);
    try {
      if (nextLimitCents !== spendCard.limitCents) {
        await updateCard(user.uid, spendCard.id, {
          name: spendCard.name,
          brand: spendCard.brand,
          limitCents: nextLimitCents,
          closingDay: spendCard.closingDay,
          dueDay: spendCard.dueDay,
          color: spendCard.color,
        });
      }

      await recordCardTotalSpend(user.uid, {
        card: { ...spendCard, limitCents: nextLimitCents },
        invoiceMonth: spendMonth,
        categoryId: spendCategoryId,
        description: spendDescription.trim() || `Gasto Total — ${spendCard.name}`,
        amountCents: nextMonthlySpendCents,
        mode: 'set_total',
        existingConsolidatedTxId: spendBreakdown.consolidatedMonthlyTxId,
        itemizedTotalCents: spendBreakdown.itemizedMonthlySpendCents,
      });

      setSpendCard(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setBusy(true);
    try {
      await deleteCard(user.uid, deleting.id);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const totalMonthCardSpendCents = cards.reduce((sum, card) => {
    const bd = cardBreakdowns.get(card.id);
    return sum + (bd?.targetMonthTotalInvoiceCents ?? 0);
  }, 0);

  const totalActiveInstallmentsCents = cards.reduce((sum, card) => {
    const bd = cardBreakdowns.get(card.id);
    return sum + (bd?.activeInstallmentsCents ?? 0);
  }, 0);

  const totalActiveInstallmentCount = cards.reduce((sum, card) => {
    const bd = cardBreakdowns.get(card.id);
    return sum + (bd?.activeInstallmentGroups.length ?? 0);
  }, 0);

  const totalAvailableAcrossCardsCents = cards.reduce((sum, card) => {
    const bd = cardBreakdowns.get(card.id);
    return sum + (bd?.availableLimitCents ?? card.limitCents);
  }, 0);

  const totalLimitAcrossCardsCents = cards.reduce((sum, card) => sum + card.limitCents, 0);

  const previewAddCents = Math.max(0, parseBRLToCents(spendAddAmountText));
  const previewAddMonthlyCents = (spendBreakdown?.monthlySpendCents ?? 0) + previewAddCents;
  const previewAddAvailableCents = spendBreakdown
    ? Math.max(
        0,
        spendBreakdown.limitCents -
          previewAddMonthlyCents -
          spendBreakdown.activeInstallmentsCents -
          spendBreakdown.otherMonthsNonInstallmentCents
      )
    : 0;

  return (
    <div className="gf-stack-gap gf-page-enter">
      <div className="gf-card gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold gf-text">
            Cartões Fictícios de Controle
          </h2>
          <p className="text-xs gf-text-muted mt-0.5">
            Preencha limite total, gasto mensal ou limite disponível e acompanhe automaticamente o impacto de cada parcelamento ativo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <MonthNavigator />
          <button
            type="button"
            onClick={openCreate}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Cartão
          </button>
        </div>
      </div>

      {cards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gf-grid-gap">
          <div className="gf-card gf-card-pad">
            <p className="text-xs gf-text-muted">
              Fatura dos Cartões ({formatShortMonth(activeMonth)})
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text">
              {formatCentsToBRL(totalMonthCardSpendCents)}
            </p>
          </div>
          <div className="gf-card gf-card-pad">
            <p className="text-xs gf-text-muted">
              Parcelamentos Ativos ({totalActiveInstallmentCount})
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-warning">
              {formatCentsToBRL(totalActiveInstallmentsCents)}
            </p>
          </div>
          <div className="gf-card gf-card-pad">
            <p className="text-xs gf-text-muted">
              Limite Disponível Total (de {formatCentsToBRL(totalLimitAcrossCardsCents)})
            </p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums gf-text-success">
              {formatCentsToBRL(totalAvailableAcrossCardsCents)}
            </p>
          </div>
        </div>
      )}

      {cards.length === 0 ? (
        <div className="gf-card p-12 text-center space-y-3">
          <p className="text-sm font-medium gf-text">
            Nenhum cartão cadastrado.
          </p>
          <p className="text-xs gf-text-muted">
            Adicione um cartão fictício para controlar limite total, gasto mensal, limite disponível e parcelamentos ativos.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Cadastrar primeiro cartão
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gf-grid-gap">
          {cards.map((card) => {
            const breakdown =
              cardBreakdowns.get(card.id) ??
              computeCardLimitBreakdown(card, activeMonth, transactions, invoices);

            return (
              <div
                key={card.id}
                className="gf-card gf-card-pad flex flex-col justify-between space-y-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: card.color }}
                      >
                        <CardIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold gf-text truncate">
                          {card.name}
                        </h3>
                        <p className="text-xs gf-text-muted">
                          {card.brand} · Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                          {activeProfileScope === 'all'
                            ? ` · ${profileMap.get(resolveEntityProfileId(card.profileId, profiles))?.name ?? 'Pessoal'}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(card)}
                        aria-label="Editar cartão"
                        className="p-1.5 rounded-lg gf-text-muted hover:gf-text-primary hover:bg-[var(--gf-surface-secondary)] transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(card)}
                        aria-label="Excluir cartão"
                        className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:bg-[var(--gf-surface-secondary)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="gf-text-muted">
                        Limite comprometido ({breakdown.usedPercent}%)
                      </span>
                      <span className="font-mono tabular-nums font-medium gf-text">
                        {formatCentsToBRL(breakdown.totalCommittedCents)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full gf-surface-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${breakdown.usedPercent}%`,
                          backgroundColor:
                            breakdown.usedPercent >= 90
                              ? 'var(--gf-danger)'
                              : breakdown.usedPercent >= 70
                                ? 'var(--gf-warning)'
                                : 'var(--gf-primary)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 p-3 rounded-lg gf-surface-secondary border gf-border-base">
                    <div>
                      <p className="text-[11px] gf-text-muted">
                        Limite Total
                      </p>
                      <p className="text-sm font-bold font-mono tabular-nums gf-text mt-0.5">
                        {formatCentsToBRL(breakdown.limitCents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] gf-text-muted">
                        Gasto Mensal ({formatShortMonth(activeMonth)})
                      </p>
                      <p className="text-sm font-bold font-mono tabular-nums gf-text mt-0.5">
                        {formatCentsToBRL(breakdown.monthlySpendCents)}
                      </p>
                      {breakdown.targetMonthInstallmentsCents > 0 && (
                        <p className="text-[10px] gf-text-muted tabular-nums">
                          + {formatCentsToBRL(breakdown.targetMonthInstallmentsCents)} parcela
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] gf-text-muted">
                        Parcelamento Ativo
                      </p>
                      <p className="text-sm font-bold font-mono tabular-nums gf-text-warning mt-0.5">
                        {formatCentsToBRL(breakdown.activeInstallmentsCents)}
                      </p>
                      <p className="text-[10px] gf-text-muted">
                        {breakdown.activeInstallmentGroups.length > 0
                          ? `${breakdown.activeInstallmentGroups.length} ${
                              breakdown.activeInstallmentGroups.length === 1
                                ? 'compra ativa'
                                : 'compras ativas'
                            }`
                          : 'Nenhum ativo'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] gf-text-muted">
                        Limite Disponível
                      </p>
                      <p
                        className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
                          breakdown.availableLimitCents > 0
                            ? 'gf-text-success'
                            : 'gf-text-danger'
                        }`}
                      >
                        {formatCentsToBRL(breakdown.availableLimitCents)}
                      </p>
                    </div>
                  </div>

                  {breakdown.activeInstallmentGroups.length > 0 && (
                    <div className="p-3 rounded-lg border gf-border-base gf-bg-warning-soft space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold gf-text-warning">
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>Parcelamentos Ativos Identificados</span>
                      </div>
                      <ul className="space-y-1">
                        {breakdown.activeInstallmentGroups.slice(0, 3).map((g) => (
                          <li
                            key={g.groupId}
                            className="flex items-center justify-between gap-2 text-[11px] gf-text"
                          >
                            <span className="truncate">
                              {g.description} ({g.paidCount}/{g.totalInstallments})
                            </span>
                            <span className="font-mono tabular-nums font-semibold shrink-0">
                              {formatCentsToBRL(g.remainingCents)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {breakdown.activeInstallmentGroups.length > 3 && (
                        <p className="text-[10px] gf-text-warning">
                          +{breakdown.activeInstallmentGroups.length - 3} parcelamento(s) ativo(s)
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openSpendModal(card)}
                  className="gf-btn-secondary w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold gf-text-primary"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Gastos e Limite do Cartão
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Card Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Editar Cartão Fictício' : 'Novo Cartão Fictício'}
        subtitle="Apenas dados de planejamento. Não insira números reais de cartão ou CVV."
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
                Apelido do Cartão
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Cartão Roxo"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Bandeira / Rótulo
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ex.: Mastercard, Visa"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          {!editing ? (
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium gf-text-muted mb-1">
                    Limite Total (R$)
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={limitText}
                    onChange={(e) => handleCreateLimitChange(e.target.value)}
                    className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium gf-text-muted mb-1">
                    Gasto Mensal ({formatShortMonth(activeMonth)})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={initialSpendText}
                    onChange={(e) => handleCreateSpendChange(e.target.value)}
                    placeholder="0,00"
                    className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium gf-text-muted mb-1">
                    Limite Disponível (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={initialAvailableText}
                    onChange={(e) => handleCreateAvailableChange(e.target.value)}
                    placeholder="0,00"
                    className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[11px] gf-text-muted">
                Os três campos se ajustam automaticamente entre si. Se houver gasto mensal, ele será lançado na fatura de {formatMonthLabel(activeMonth)}.
              </p>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Limite Total (R$)
              </label>
              <input
                type="text"
                required
                inputMode="decimal"
                value={limitText}
                onChange={(e) => setLimitText(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Dia Fechamento (1-31)
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  required
                  value={closingDayText}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 2);
                    setClosingDayText(digits);
                  }}
                  onBlur={() =>
                    setClosingDayText(String(parseDayOfMonth(closingDayText, 10)))
                  }
                  className="gf-input w-full px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Dia Vencimento (1-31)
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
                  onBlur={() =>
                    setDueDayText(String(parseDayOfMonth(dueDayText, 17)))
                  }
                  className="gf-input w-full px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <p className="text-[11px] gf-text-muted">
              Em meses com menos dias (28, 29 ou 30), datas de fechamento/vencimento entre 29 e 31 são ajustadas automaticamente para o último dia do mês.
            </p>
          </div>

          <ColorPickerField
            label="Cor de identificação"
            value={color}
            onChange={setColor}
          />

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
              {busy ? 'Salvando...' : 'Salvar Cartão'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Card Spend & Limit 3-Field Modal */}
      <Modal
        open={Boolean(spendCard)}
        title={`Gastos e Limite — ${spendCard?.name ?? ''}`}
        subtitle="Preencha limite total, gasto mensal ou limite disponível; o sistema desconta automaticamente os parcelamentos ativos."
        onClose={() => setSpendCard(null)}
      >
        <form onSubmit={(e) => void handleSaveSpend(e)} className="space-y-4">
          {spendError && (
            <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
              {spendError}
            </div>
          )}

          <div className="gf-segmented grid grid-cols-2 gap-1 p-1">
            <button
              type="button"
              onClick={() => {
                setSpendMode('set_total');
                setSpendError(null);
                if (spendBreakdown) {
                  setSpendLimitText(formatCentsToInput(spendBreakdown.limitCents));
                  setSpendMonthlyText(formatCentsToInput(spendBreakdown.monthlySpendCents));
                  setSpendAvailableText(formatCentsToInput(spendBreakdown.availableLimitCents));
                }
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                spendMode === 'set_total'
                  ? 'gf-segmented-active gf-text-primary'
                  : 'gf-text-muted'
              }`}
            >
              Definir gastos e limite
            </button>
            <button
              type="button"
              onClick={() => {
                setSpendMode('add');
                setSpendError(null);
                setSpendAddAmountText('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                spendMode === 'add'
                  ? 'gf-segmented-active gf-text-primary'
                  : 'gf-text-muted'
              }`}
            >
              Adicionar gasto avulso
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Mês da Fatura
              </label>
              <input
                type="month"
                required
                value={spendMonth}
                onChange={(e) => handleSpendMonthChange(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>

            {spendMode === 'add' && (
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Valor a Adicionar (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={spendAddAmountText}
                  onChange={(e) => setSpendAddAmountText(e.target.value)}
                  placeholder="0,00"
                  className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            )}
          </div>

          {spendMode === 'set_total' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Limite Total (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={spendLimitText}
                  onChange={(e) => handleSpendLimitChange(e.target.value)}
                  placeholder="0,00"
                  className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Gasto Mensal (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={spendMonthlyText}
                  onChange={(e) => handleSpendMonthlyChange(e.target.value)}
                  placeholder="0,00"
                  className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium gf-text-muted mb-1">
                  Limite Disponível (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={spendAvailableText}
                  onChange={(e) => handleSpendAvailableChange(e.target.value)}
                  placeholder="0,00"
                  className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          ) : (
            spendBreakdown && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg gf-surface-secondary border gf-border-base text-xs">
                <div>
                  <span className="gf-text-muted">Limite Total</span>
                  <p className="font-mono tabular-nums font-semibold gf-text mt-0.5">
                    {formatCentsToBRL(spendBreakdown.limitCents)}
                  </p>
                </div>
                <div>
                  <span className="gf-text-muted">Novo Gasto Mensal</span>
                  <p className="font-mono tabular-nums font-semibold gf-text mt-0.5">
                    {formatCentsToBRL(previewAddMonthlyCents)}
                  </p>
                </div>
                <div>
                  <span className="gf-text-muted">Novo Limite Disponível</span>
                  <p className="font-mono tabular-nums font-semibold gf-text-success mt-0.5">
                    {formatCentsToBRL(previewAddAvailableCents)}
                  </p>
                </div>
              </div>
            )
          )}

          {spendBreakdown && (
            <div className="p-3.5 rounded-lg gf-surface-secondary border gf-border-base space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold gf-text">
                  <Layers className="w-3.5 h-3.5 gf-text-warning" />
                  <span>Parcelamento Ativo Identificado</span>
                </div>
                <span className="font-mono tabular-nums font-bold gf-text-warning">
                  {formatCentsToBRL(spendBreakdown.activeInstallmentsCents)}
                </span>
              </div>

              {spendBreakdown.activeInstallmentGroups.length > 0 ? (
                <ul className="space-y-1.5 pt-1 border-t gf-border-base">
                  {spendBreakdown.activeInstallmentGroups.map((g) => (
                    <li
                      key={g.groupId}
                      className="flex items-center justify-between gap-2 gf-text"
                    >
                      <span className="truncate">
                        {g.description} ({g.paidCount}/{g.totalInstallments} pagas · {formatCentsToBRL(g.installmentCents)}/mês)
                      </span>
                      <span className="font-mono tabular-nums font-medium shrink-0">
                        {formatCentsToBRL(g.remainingCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="gf-text-muted">
                  Nenhum parcelamento ativo identificado neste cartão.
                </p>
              )}

              {spendMode === 'set_total' && (
                <div className="space-y-1 pt-2 border-t gf-border-base">
                  <div className="flex items-center justify-between gf-text-muted">
                    <span>Compras avulsas já lançadas em {spendMonth}:</span>
                    <span className="font-mono tabular-nums font-medium gf-text">
                      {formatCentsToBRL(spendBreakdown.itemizedMonthlySpendCents)}
                    </span>
                  </div>
                  {spendBreakdown.otherMonthsNonInstallmentCents > 0 && (
                    <div className="flex items-center justify-between gf-text-muted">
                      <span>Gastos à vista em aberto (outros meses):</span>
                      <span className="font-mono tabular-nums font-medium gf-text">
                        {formatCentsToBRL(spendBreakdown.otherMonthsNonInstallmentCents)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gf-text font-semibold pt-1">
                    <span>Limite Disponível calculado:</span>
                    <span className="font-mono tabular-nums gf-text-success">
                      {formatCentsToBRL(
                        Math.max(
                          0,
                          parseBRLToCents(spendLimitText) -
                            Math.max(0, parseBRLToCents(spendMonthlyText)) -
                            spendBreakdown.activeInstallmentsCents -
                            spendBreakdown.otherMonthsNonInstallmentCents
                        )
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] gf-text-muted">
                    Baseado em: Limite Total − Gasto Mensal − Parcelamento Ativo
                    {spendBreakdown.otherMonthsNonInstallmentCents > 0 ? ' − Outros meses' : ''}.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Descrição
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={spendDescription}
                onChange={(e) => setSpendDescription(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Categoria
              </label>
              <select
                value={spendCategoryId}
                onChange={(e) => setSpendCategoryId(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-3 border-t gf-border-base">
            <button
              type="button"
              onClick={() => setSpendCard(null)}
              className="gf-btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="gf-btn-primary px-4 py-2 text-sm font-semibold"
            >
              {busy ? 'Salvando...' : 'Salvar Gastos e Limite'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir Cartão"
        description={`Deseja excluir o cartão "${deleting?.name ?? ''}"? Os lançamentos, parcelamentos, faturas e recorrências vinculados a ele também serão removidos.`}
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
