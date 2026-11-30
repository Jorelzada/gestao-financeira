import React, { useMemo, useState } from 'react';
import { Briefcase, Check, Layers, Pencil, Plus, Trash2, User, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import { resolveEntityProfileId } from '../lib/financeMath';
import {
  createFinanceProfile,
  deleteFinanceProfile,
  updateFinanceProfile,
} from '../services/firestoreService';
import type { FinanceProfile, ProfileKind } from '../types/finance';
import { Modal } from './ui/Modal';

const PROFILE_COLORS = [
  '#2563EB',
  '#059669',
  '#0284C7',
  '#7C3AED',
  '#D97706',
  '#BE123C',
  '#0F172A',
];

const KIND_LABELS: Record<ProfileKind, string> = {
  personal: 'Pessoal',
  business: 'Profissional',
  custom: 'Personalizado',
};

interface ProfileManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileManagerModal({ open, onClose }: ProfileManagerModalProps) {
  const { user } = useAuth();
  const {
    profiles,
    activeProfileScope,
    setActiveProfileScope,
    allAccounts,
    allCards,
    allTransactions,
    allTransfers,
    allRecurrences,
    allBudgets,
    allGoals,
    allDebts,
    allAssets,
  } = useFinanceData();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editKind, setEditKind] = useState<ProfileKind>('personal');
  const [editColor, setEditColor] = useState('#2563EB');

  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<ProfileKind>('business');
  const [newColor, setNewColor] = useState('#0284C7');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkedCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const allItems: Array<{ profileId?: string }> = [
      ...allAccounts,
      ...allCards,
      ...allTransactions,
      ...allTransfers,
      ...allRecurrences,
      ...allBudgets,
      ...allGoals,
      ...allDebts,
      ...allAssets,
    ];
    for (const item of allItems) {
      const pid = resolveEntityProfileId(item.profileId, profiles);
      counts.set(pid, (counts.get(pid) ?? 0) + 1);
    }
    return counts;
  }, [
    profiles,
    allAccounts,
    allCards,
    allTransactions,
    allTransfers,
    allRecurrences,
    allBudgets,
    allGoals,
    allDebts,
    allAssets,
  ]);

  const startEdit = (profile: FinanceProfile) => {
    setError(null);
    setEditingId(profile.id);
    setEditName(profile.name);
    setEditKind(profile.kind);
    setEditColor(profile.color);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingId || !editName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await updateFinanceProfile(user.uid, editingId, {
        name: editName.trim(),
        kind: editKind,
        color: editColor,
      });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar o perfil.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const createdId = await createFinanceProfile(user.uid, {
        name: newName.trim(),
        kind: newKind,
        color: newColor,
      });
      setNewName('');
      setActiveProfileScope(createdId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o perfil.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (profile: FinanceProfile) => {
    if (!user) return;
    const linked = linkedCounts.get(profile.id) ?? 0;
    if (profiles.length <= 1 || linked > 0) return;

    setError(null);
    setBusy(true);
    try {
      await deleteFinanceProfile(user.uid, profile.id);
      if (activeProfileScope === profile.id) {
        setActiveProfileScope('all');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o perfil.');
    } finally {
      setBusy(false);
    }
  };

  const renderKindIcon = (kind: ProfileKind) => {
    if (kind === 'business') return <Briefcase className="w-3.5 h-3.5" />;
    if (kind === 'personal') return <User className="w-3.5 h-3.5" />;
    return <Layers className="w-3.5 h-3.5" />;
  };

  return (
    <Modal
      open={open}
      title="Perfis Pessoal e Profissional"
      subtitle="Nomeie e organize quantos perfis quiser. Alterne entre controle separado ou conjunto a qualquer momento."
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
            {error}
          </div>
        )}

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold gf-text-muted">
            Perfis da Conta ({profiles.length})
          </h3>

          <div className="space-y-2">
            {profiles.map((profile) => {
              const isEditing = editingId === profile.id;
              const linked = linkedCounts.get(profile.id) ?? 0;
              const canDelete = profiles.length > 1 && linked === 0;

              if (isEditing) {
                return (
                  <form
                    key={profile.id}
                    onSubmit={(e) => void handleSaveEdit(e)}
                    className="p-3.5 rounded-xl border gf-border-base gf-surface-secondary space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium gf-text-muted mb-1">
                          Nome do Perfil
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={40}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Ex.: Pessoal, Minha Empresa..."
                          className="gf-input w-full px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium gf-text-muted mb-1">
                          Natureza
                        </label>
                        <select
                          value={editKind}
                          onChange={(e) => setEditKind(e.target.value as ProfileKind)}
                          className="gf-input w-full px-3 py-1.5 text-sm"
                        >
                          <option value="personal">Pessoal</option>
                          <option value="business">Profissional</option>
                          <option value="custom">Personalizado</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        {PROFILE_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            aria-label={`Selecionar cor ${c}`}
                            className={`w-6 h-6 rounded-md transition-transform ${
                              editColor === c
                                ? 'ring-2 ring-offset-2 ring-current scale-105'
                                : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="gf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium"
                        >
                          <X className="w-3.5 h-3.5" />
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="gf-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Salvar
                        </button>
                      </div>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={profile.id}
                  className="p-3.5 rounded-xl border gf-border-base gf-surface flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: profile.color }}
                    >
                      {renderKindIcon(profile.kind)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold gf-text truncate">
                        {profile.name}
                      </p>
                      <p className="text-xs gf-text-muted">
                        {KIND_LABELS[profile.kind]} · {linked} {linked === 1 ? 'registro vinculado' : 'registros vinculados'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(profile)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg gf-text-muted hover:gf-text hover:gf-surface-secondary"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Renomear
                    </button>
                    <button
                      type="button"
                      disabled={!canDelete || busy}
                      onClick={() => void handleDelete(profile)}
                      title={
                        profiles.length <= 1
                          ? 'Mantenha pelo menos 1 perfil ativo.'
                          : linked > 0
                            ? 'Remova ou mova os registros vinculados antes de excluir.'
                            : 'Excluir perfil'
                      }
                      aria-label={`Excluir perfil ${profile.name}`}
                      className="p-1.5 rounded-lg gf-text-muted hover:gf-text-danger hover:gf-surface-secondary disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] gf-text-muted">
            Para excluir um perfil que possui registros vinculados, edite ou exclua primeiro suas contas, cartões ou lançamentos.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleCreate(e)}
          className="pt-4 border-t gf-border-base space-y-3"
        >
          <h3 className="text-xs font-semibold gf-text">
            Criar Novo Perfil
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium gf-text-muted mb-1">
                Nome livre
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Consultoria, Loja, Família..."
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium gf-text-muted mb-1">
                Tipo de controle
              </label>
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as ProfileKind)}
                className="gf-input w-full px-3 py-2 text-sm"
              >
                <option value="personal">Pessoal</option>
                <option value="business">Profissional</option>
                <option value="custom">Personalizado</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {PROFILE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  aria-label={`Cor ${c}`}
                  className={`w-6 h-6 rounded-md transition-transform ${
                    newColor === c
                      ? 'ring-2 ring-offset-2 ring-current scale-105'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={busy || !newName.trim()}
              className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Perfil
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
