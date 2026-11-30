import React, { useEffect, useState } from 'react';
import { Monitor, Moon, ShieldCheck, Sun, Trash2, UserCheck, UserX } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  resetUserWorkspace,
  updateUserProfileAlias,
} from '../services/firestoreService';

export function SettingsPage() {
  const {
    user,
    upgradeGuestWithEmail,
    deleteAccount,
    authError,
    clearAuthMessages,
    authBusy,
  } = useAuth();
  const { theme, studioPrefs, commitStudioPrefs, settings } = useFinanceData();

  const [alias, setAlias] = useState(settings?.displayAlias || '');
  const [savingAlias, setSavingAlias] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLocalError, setDeleteLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (settings?.displayAlias) {
      setAlias(settings.displayAlias);
    }
  }, [settings?.displayAlias]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingAlias(true);
    setSavedFeedback(false);
    try {
      await updateUserProfileAlias(user.uid, alias.trim() || 'Minha Conta', theme);
      setSavedFeedback(true);
    } finally {
      setSavingAlias(false);
    }
  };

  const handleResetAll = async () => {
    if (!user) return;
    setResetBusy(true);
    try {
      await resetUserWorkspace(user.uid);
      setConfirmReset(false);
    } finally {
      setResetBusy(false);
    }
  };

  const handleLinkEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    clearAuthMessages();
    if (!linkEmail.trim()) {
      setLinkError('Informe um e-mail válido.');
      return;
    }
    if (linkPassword.length < 6) {
      setLinkError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    await upgradeGuestWithEmail(linkEmail, linkPassword);
  };

  const openDeleteModal = () => {
    setDeletePassword('');
    setDeleteConfirmText('');
    setDeleteLocalError(null);
    clearAuthMessages();
    setDeleteModalOpen(true);
  };

  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setDeleteLocalError(null);
    clearAuthMessages();

    if (user.isAnonymous) {
      if (deleteConfirmText.trim().toUpperCase() !== 'EXCLUIR') {
        setDeleteLocalError('Digite EXCLUIR em letras maiúsculas para confirmar.');
        return;
      }
      const ok = await deleteAccount();
      if (ok) setDeleteModalOpen(false);
      return;
    }

    if (!deletePassword) {
      setDeleteLocalError('Informe sua senha atual para confirmar a exclusão.');
      return;
    }
    const ok = await deleteAccount(deletePassword);
    if (ok) setDeleteModalOpen(false);
  };

  return (
    <div className="max-w-3xl gf-stack-gap gf-page-enter">
      {/* Profile & Theme */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="gf-card gf-card-pad space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold gf-text">
            Preferências do Espaço Financeiro
          </h2>
          <p className="text-xs gf-text-muted mt-0.5">
            Personalize seu apelido de exibição e modo de aparência. Nenhum dado pessoal sensível é armazenado.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Apelido do Espaço
            </label>
            <input
              type="text"
              maxLength={60}
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="Ex.: Finanças Pessoais"
              className="gf-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1">
              Modo de Aparência
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  commitStudioPrefs({ ...studioPrefs, appearanceMode: 'light' })
                }
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  studioPrefs.appearanceMode === 'light'
                    ? 'gf-accent-border gf-accent-soft-active'
                    : 'gf-border-base gf-text-muted hover:gf-text'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Claro
              </button>
              <button
                type="button"
                onClick={() =>
                  commitStudioPrefs({ ...studioPrefs, appearanceMode: 'dark' })
                }
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  studioPrefs.appearanceMode === 'dark'
                    ? 'gf-accent-border gf-accent-soft-active'
                    : 'gf-border-base gf-text-muted hover:gf-text'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Escuro
              </button>
              <button
                type="button"
                onClick={() =>
                  commitStudioPrefs({ ...studioPrefs, appearanceMode: 'auto' })
                }
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  studioPrefs.appearanceMode === 'auto'
                    ? 'gf-accent-border gf-accent-soft-active'
                    : 'gf-border-base gf-text-muted hover:gf-text'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Auto
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs gf-text-success">
            {savedFeedback ? 'Preferências salvas com sucesso.' : ''}
          </span>
          <button
            type="submit"
            disabled={savingAlias}
            className="gf-btn-primary px-4 py-2 text-sm font-semibold"
          >
            {savingAlias ? 'Salvando...' : 'Salvar Preferências'}
          </button>
        </div>
      </form>

      {/* Anonymous Account Upgrade */}
      {user?.isAnonymous && (
        <form
          onSubmit={(e) => void handleLinkEmail(e)}
          className="gf-card gf-card-pad space-y-4"
        >
          <div className="flex items-start gap-3">
            <UserCheck className="w-5 h-5 gf-text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold gf-text">
                Vincular Sessão Anônima a E-mail e Senha
              </h3>
              <p className="text-xs gf-text-muted mt-1 leading-relaxed">
                Você está usando uma sessão anônima. Vincule um e-mail verdadeiro para confirmação de conta e crie uma senha exclusiva (não utilize e-mail e senha idênticos aos seus acessos pessoais).
              </p>
            </div>
          </div>

          {(linkError || authError) && (
            <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger flex items-center justify-between gap-2">
              <span>{linkError || authError}</span>
              <button
                type="button"
                onClick={() => {
                  setLinkError(null);
                  clearAuthMessages();
                }}
                className="underline"
              >
                Fechar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                E-mail
              </label>
              <input
                type="email"
                required
                value={linkEmail}
                onChange={(e) => setLinkEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Senha (mín. 6 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                placeholder="Crie uma senha"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={authBusy}
            className="gf-btn-primary px-4 py-2 text-xs font-semibold disabled:opacity-60"
          >
            {authBusy ? 'Vinculando...' : 'Vincular E-mail e Senha'}
          </button>
        </form>
      )}

      {/* Privacy & Security */}
      <div className="gf-card gf-card-pad space-y-3">
        <div className="flex items-center gap-2 gf-text-success">
          <ShieldCheck className="w-5 h-5" />
          <h3 className="text-sm font-semibold gf-text">
            Privacidade e Isolamento de Dados
          </h3>
        </div>
        <ul className="text-xs gf-text-muted space-y-1.5 list-disc pl-5 leading-relaxed">
          <li>
            O Gestão Financeira não coleta CPF, RG, endereço, número real de cartão, validade, CVV ou senhas bancárias.
          </li>
          <li>
            Todos os registros financeiros são isolados por usuário autenticado (`users/{'{uid}'}`) e protegidos por regras rigorosas no Cloud Firestore.
          </li>
          <li>
            Todos os cálculos monetários utilizam valores inteiros em centavos para eliminar erros de arredondamento.
          </li>
        </ul>
      </div>

      {/* Danger Zone */}
      <div
        className="gf-card divide-y gf-border-base"
        style={{ borderColor: 'color-mix(in srgb, var(--gf-danger) 40%, var(--gf-border))' }}
      >
        <div className="gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold gf-text-danger">
              Limpar Dados Financeiros
            </h3>
            <p className="text-xs gf-text-muted mt-0.5">
              Remove todas as contas, lançamentos, faturas, metas, dívidas e ativos do seu espaço e restaura categorias padrão.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="gf-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold gf-text-danger whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Resetar Espaço
          </button>
        </div>

        <div className="gf-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold gf-text-danger">
              Excluir Conta Permanentemente
            </h3>
            <p className="text-xs gf-text-muted mt-0.5">
              Apaga definitivamente todos os seus dados financeiros e encerra o seu cadastro de acesso. Esta ação não pode ser desfeita.
            </p>
          </div>
          <button
            type="button"
            onClick={openDeleteModal}
            className="gf-btn-danger inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <UserX className="w-3.5 h-3.5" />
            Excluir Conta
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Resetar Todos os Dados"
        description="Esta ação apagará permanentemente todos os seus lançamentos, contas, cartões, faturas, orçamentos, metas, dívidas e bens no Firestore. Deseja continuar?"
        confirmLabel="Apagar Tudo"
        danger
        busy={resetBusy}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => void handleResetAll()}
      />

      <Modal
        open={deleteModalOpen}
        title="Excluir Conta Permanentemente"
        subtitle="Todos os seus dados no banco de dados, credenciais de acesso e preferências salvas localmente serão removidos de forma irreversível."
        maxWidthClass="max-w-md"
        onClose={() => !authBusy && setDeleteModalOpen(false)}
      >
        <form onSubmit={(e) => void handleDeleteAccountSubmit(e)} className="space-y-4">
          <div className="p-3.5 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger leading-relaxed">
            Atenção: todas as informações (contas, cartões, faturas, lançamentos, transferências, recorrências, orçamentos, metas, dívidas, patrimônio, cadastro e dados locais) serão excluídas completamente e não poderão ser recuperadas.
          </div>

          {(deleteLocalError || authError) && (
            <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
              {deleteLocalError || authError}
            </div>
          )}

          {user?.isAnonymous ? (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Digite <span className="font-bold">EXCLUIR</span> para confirmar
              </label>
              <input
                type="text"
                required
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="EXCLUIR"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1">
                Confirme sua senha atual ({user?.email})
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Digite sua senha atual"
                className="gf-input w-full px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => setDeleteModalOpen(false)}
              className="gf-btn-secondary px-4 py-2 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={authBusy}
              className="gf-btn-danger px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {authBusy ? 'Excluindo...' : 'Excluir Minha Conta'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
