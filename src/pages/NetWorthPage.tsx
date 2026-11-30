import React, { useState } from 'react';
import { Pencil, Plus, Trash2, TrendingUp } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeNetWorth,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLToCents,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  createAsset,
  deleteAsset,
  updateAsset,
} from '../services/firestoreService';
import type { Asset, AssetCategory, AssetLiquidity } from '../types/finance';

const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  fixed_income: 'Renda Fixa',
  equities: 'Renda Variável / Ações',
  real_estate: 'Imóveis',
  vehicle: 'Veículos',
  reserve: 'Reserva / Liquidez',
  other: 'Outros Bens',
};

const ASSET_CATEGORY_COLORS: Record<AssetCategory, string> = {
  fixed_income: '#2563EB',
  equities: '#7C3AED',
  real_estate: '#16A34A',
  vehicle: '#EA580C',
  reserve: '#0284C7',
  other: '#64748B',
};

const LIQUIDITY_LABELS: Record<AssetLiquidity, string> = {
  high: 'Alta Liquidez',
  medium: 'Média Liquidez',
  low: 'Baixa Liquidez',
};

export function NetWorthPage() {
  const { user } = useAuth();
  const {
    accounts,
    assets,
    debts,
    transactions,
    transfers,
    invoicePayments,
    cards,
    profiles,
    activeProfileScope,
    defaultWriteProfileId,
    designTokens,
  } = useFinanceData();

  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const [busy, setBusy] = useState(false);

  const [profileId, setProfileId] = useState(defaultWriteProfileId);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('fixed_income');
  const [valueText, setValueText] = useState('');
  const [liquidity, setLiquidity] = useState<AssetLiquidity>('high');
  const [notes, setNotes] = useState('');

  const netWorth = computeNetWorth(
    accounts,
    assets,
    debts,
    transactions,
    transfers,
    invoicePayments,
    cards
  );

  const chartColorMap: Record<AssetCategory, string> = {
    fixed_income: designTokens.charts[0] ?? ASSET_CATEGORY_COLORS.fixed_income,
    equities: designTokens.charts[4] ?? ASSET_CATEGORY_COLORS.equities,
    real_estate: designTokens.charts[1] ?? ASSET_CATEGORY_COLORS.real_estate,
    vehicle: designTokens.charts[5] ?? ASSET_CATEGORY_COLORS.vehicle,
    reserve: designTokens.charts[3] ?? ASSET_CATEGORY_COLORS.reserve,
    other: designTokens.mutedForeground,
  };

  const allocationData = (() => {
    const map = new Map<string, { name: string; value: number; color: string }>();
    if (netWorth.accountsTotalCents > 0) {
      map.set('accounts', {
        name: 'Saldo em Contas',
        value: netWorth.accountsTotalCents / 100,
        color: designTokens.primary,
      });
    }
    for (const a of assets) {
      if (a.valueCents <= 0) continue;
      const prev = map.get(a.category);
      map.set(a.category, {
        name: ASSET_CATEGORY_LABELS[a.category],
        value: (prev?.value ?? 0) + a.valueCents / 100,
        color: chartColorMap[a.category],
      });
    }
    return Array.from(map.values());
  })();

  const openCreate = () => {
    setEditing(null);
    setProfileId(defaultWriteProfileId);
    setName('');
    setCategory('fixed_income');
    setValueText('');
    setLiquidity('high');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (a: Asset) => {
    setEditing(a);
    setProfileId(resolveEntityProfileId(a.profileId, profiles));
    setName(a.name);
    setCategory(a.category);
    setValueText(formatCentsToInput(a.valueCents));
    setLiquidity(a.liquidity);
    setNotes(a.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    const valueCents = parseBRLToCents(valueText);
    setBusy(true);
    try {
      if (editing) {
        await updateAsset(user.uid, editing.id, {
          profileId,
          name: name.trim(),
          category,
          valueCents,
          liquidity,
          notes,
        });
      } else {
        await createAsset(user.uid, {
          profileId,
          name: name.trim(),
          category,
          valueCents,
          liquidity,
          notes,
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
      await deleteAsset(user.uid, deleting.id);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      {/* Consolidated Net Worth KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gf-grid-gap">
        <div className="gf-card gf-card-pad">
          <p className="text-xs gf-text-muted">Ativos Brutos</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums gf-text-success">
            {formatCentsToBRL(netWorth.grossAssetsCents)}
          </p>
          <p className="mt-1 text-xs gf-text-muted tabular-nums">
            Contas: {formatCentsToBRL(netWorth.accountsTotalCents)} · Bens: {formatCentsToBRL(netWorth.assetsTotalCents)}
          </p>
        </div>

        <div className="gf-card gf-card-pad">
          <p className="text-xs gf-text-muted">Passivos Totais</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums gf-text-danger">
            {formatCentsToBRL(netWorth.totalLiabilitiesCents)}
          </p>
          <p className="mt-1 text-xs gf-text-muted tabular-nums">
            Dívidas: {formatCentsToBRL(netWorth.debtsTotalCents)} · Faturas: {formatCentsToBRL(netWorth.unpaidInvoicesCents)}
          </p>
        </div>

        <div className="gf-card gf-card-pad">
          <p className="text-xs gf-text-muted">Patrimônio Líquido</p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              netWorth.netWorthCents >= 0
                ? 'gf-text'
                : 'gf-text-danger'
            }`}
          >
            {formatCentsToBRL(netWorth.netWorthCents)}
          </p>
          <p className="mt-1 text-xs gf-text-muted">
            Ativos Brutos menos Passivos Totais
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gf-grid-gap">
        <div className="lg:col-span-5 gf-card gf-card-pad">
          <h2 className="text-sm font-semibold gf-text mb-4">
            Distribuição de Ativos
          </h2>
          {allocationData.length === 0 ? (
            <p className="text-xs gf-text-muted py-10 text-center">
              Cadastre bens, investimentos ou saldos positivos para visualizar a alocação patrimonial.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={allocationData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {allocationData.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: designTokens.surface,
                        borderColor: designTokens.border,
                        borderRadius: '10px',
                        color: designTokens.foreground,
                        fontSize: '12px',
                      }}
                      formatter={(value) =>
                        new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        }).format(Number(value ?? 0))
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {allocationData.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="gf-text">{item.name}</span>
                    </div>
                    <span className="font-mono tabular-nums font-medium gf-text">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 gf-card gf-card-pad space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold gf-text">
              Bens e Investimentos ({assets.length})
            </h2>
            <button
              type="button"
              onClick={openCreate}
              className="gf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Ativo
            </button>
          </div>

          {assets.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm gf-text">
                Nenhum bem ou investimento cadastrado.
              </p>
              <p className="text-xs gf-text-muted">
                Adicione CDBs, ações, imóveis, veículos ou reservas de valor.
              </p>
            </div>
          ) : (
            <div className="divide-y gf-border-base">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: chartColorMap[asset.category] }}
                    >
                      <TrendingUp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold gf-text truncate">
                        {asset.name}
                      </p>
                      <p className="text-xs gf-text-muted">
                        {ASSET_CATEGORY_LABELS[asset.category]} · {LIQUIDITY_LABELS[asset.liquidity]}
                        {activeProfileScope === 'all'
                          ? ` · ${profileMap.get(resolveEntityProfileId(asset.profileId, profiles))?.name ?? 'Pessoal'}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-sm font-bold gf-text">
                      {formatCentsToBRL(asset.valueCents)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit(asset)}
                      aria-label="Editar ativo"
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-primary hover:bg-[var(--gf-surface-secondary)] transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(asset)}
                      aria-label="Excluir ativo"
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:bg-[var(--gf-surface-secondary)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? 'Editar Ativo Patrimonial' : 'Novo Ativo Patrimonial'}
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
              Nome do Ativo / Bem
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Tesouro Selic, Apartamento, ETF..."
              className="gf-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Classe
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AssetCategory)}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                <option value="fixed_income">Renda Fixa</option>
                <option value="equities">Renda Variável</option>
                <option value="reserve">Reserva</option>
                <option value="real_estate">Imóveis</option>
                <option value="vehicle">Veículos</option>
                <option value="other">Outros</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Liquidez
              </label>
              <select
                value={liquidity}
                onChange={(e) => setLiquidity(e.target.value as AssetLiquidity)}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                <option value="high">Alta</option>
                <option value="medium">Média</option>
                <option value="low">Baixa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Valor Atual (R$)
              </label>
              <input
                type="text"
                required
                inputMode="decimal"
                value={valueText}
                onChange={(e) => setValueText(e.target.value)}
                className="gf-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Observações (opcional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm"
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
              {busy ? 'Salvando...' : 'Salvar Ativo'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir Ativo"
        description={`Deseja excluir "${deleting?.name ?? ''}" do seu patrimônio?`}
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
