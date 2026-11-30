import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  Scale,
  Settings,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import { formatMonthLabel, shiftMonth } from '../lib/financeMath';
import { ProfileManagerModal } from './ProfileManagerModal';

export type NavSection =
  | 'dashboard'
  | 'transactions'
  | 'transfers'
  | 'import'
  | 'cards'
  | 'invoices'
  | 'installments'
  | 'recurrences'
  | 'budgets'
  | 'goals'
  | 'accounts'
  | 'categories'
  | 'debts'
  | 'networth'
  | 'reports'
  | 'personalization'
  | 'settings'
  | 'guide';

interface NavGroup {
  label: string;
  items: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Visão Geral',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'transactions', label: 'Lançamentos', icon: Receipt },
      { id: 'transfers', label: 'Transferências', icon: ArrowLeftRight },
      { id: 'import', label: 'Importar Extrato / Fatura', icon: Upload },
    ],
  },
  {
    label: 'Crédito e Compromissos',
    items: [
      { id: 'cards', label: 'Cartões', icon: CreditCard },
      { id: 'invoices', label: 'Faturas', icon: FileText },
      { id: 'installments', label: 'Parcelamentos', icon: Layers },
      { id: 'recurrences', label: 'Recorrências', icon: Repeat },
    ],
  },
  {
    label: 'Planejamento',
    items: [
      { id: 'budgets', label: 'Orçamentos', icon: PiggyBank },
      { id: 'goals', label: 'Metas', icon: Target },
      { id: 'debts', label: 'Dívidas', icon: Scale },
      { id: 'networth', label: 'Patrimônio', icon: TrendingUp },
    ],
  },
  {
    label: 'Estrutura e Sistema',
    items: [
      { id: 'accounts', label: 'Contas', icon: Landmark },
      { id: 'categories', label: 'Categorias', icon: Tag },
      { id: 'reports', label: 'Relatórios e Exportação', icon: BarChart3 },
      { id: 'personalization', label: 'Personalizar aparência', icon: Palette },
      { id: 'settings', label: 'Configurações', icon: Settings },
      { id: 'guide', label: 'Guia de Uso', icon: BookOpen },
    ],
  },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard Financeiro',
  transactions: 'Receitas e Despesas',
  transfers: 'Transferências entre Contas',
  import: 'Importar Extrato ou Fatura',
  cards: 'Cartões de Crédito',
  invoices: 'Faturas Mensais',
  installments: 'Compras Parceladas',
  recurrences: 'Despesas e Receitas Recorrentes',
  budgets: 'Orçamentos por Categoria',
  goals: 'Metas Financeiras',
  accounts: 'Contas Financeiras',
  categories: 'Categorias',
  debts: 'Gestão de Dívidas',
  networth: 'Patrimônio Líquido',
  reports: 'Relatórios e Exportação',
  personalization: 'Personalizar aparência',
  settings: 'Configurações da Conta',
  guide: 'Guia de Uso do Sistema',
};

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onQuickNewTransaction: () => void;
  children: React.ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  onQuickNewTransaction,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const {
    activeMonth,
    setActiveMonth,
    theme,
    toggleTheme,
    settings,
    profiles,
    activeProfileScope,
    activeProfile,
    setActiveProfileScope,
    studioPrefs,
    hasUnsavedStudioChanges,
    commitStudioPrefs,
    discardStudioPreview,
  } = useFinanceData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const navConfig = studioPrefs.navigation;
  const isTopbarLayout = navConfig.layoutMode === 'topbar';
  const sidebarMode = navConfig.sidebarMode;
  const isCollapsed = !isTopbarLayout && sidebarMode === 'collapsed';
  const isCompact = !isTopbarLayout && sidebarMode === 'compact';

  const sidebarWidthClass =
    sidebarMode === 'collapsed'
      ? navConfig.showCollapsedLabels
        ? 'w-24'
        : 'w-[76px]'
      : sidebarMode === 'compact'
        ? 'w-56'
        : 'w-64';

  const displayName =
    settings?.displayAlias ||
    (user?.isAnonymous ? 'Modo Anônimo' : user?.displayName || 'Minha Conta');

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

  const renderSidebar = (forceExpanded = false) => {
    const collapsed = forceExpanded ? false : isCollapsed;
    const compact = forceExpanded ? false : isCompact;

    return (
      <div className="flex flex-col h-full gf-sidebar-bar">
        <div
          className={`h-16 flex items-center border-b gf-border-base shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg gf-btn-primary flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            {!collapsed && (
              <span className="text-base font-bold tracking-tight gf-text whitespace-nowrap truncate">
                Gestão Financeira
              </span>
            )}
          </div>
          {forceExpanded && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg gf-text-muted hover:gf-surface-secondary"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Profile Scope Switcher */}
        {!collapsed ? (
          <div className="px-3 py-3 border-b gf-border-base space-y-2 shrink-0">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold tracking-wider gf-text-muted">
                Controle de Perfil
              </span>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-medium gf-text-primary hover:underline"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Gerenciar
              </button>
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveProfileScope('all')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-lg transition-colors text-left ${
                  activeProfileScope === 'all'
                    ? 'gf-accent-soft-active font-semibold'
                    : 'gf-text-muted hover:gf-surface-secondary hover:gf-text font-medium'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-2 h-2 rounded-full bg-current opacity-60 shrink-0" />
                  <span className="truncate">Conjunto (Todos)</span>
                </span>
              </button>

              {profiles.map((prof) => {
                const isSelected = activeProfileScope === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setActiveProfileScope(prof.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-lg transition-colors text-left ${
                      isSelected
                        ? 'gf-accent-soft-active font-semibold'
                        : 'gf-text-muted hover:gf-surface-secondary hover:gf-text font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: prof.color }}
                      />
                      <span className="truncate">{prof.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="px-2 py-2.5 border-b gf-border-base flex flex-col items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              title="Gerenciar Perfis"
              className="w-10 h-9 rounded-lg gf-surface-secondary border gf-border-base flex items-center justify-center gf-text-primary"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            {navConfig.showCollapsedLabels && (
              <span className="text-[10px] gf-text-muted truncate max-w-full">
                {activeProfile ? activeProfile.name : 'Todos'}
              </span>
            )}
          </div>
        )}

        <nav
          className={`flex-1 overflow-y-auto ${
            collapsed ? 'px-1.5 py-3 space-y-2' : compact ? 'px-2.5 py-3 space-y-3.5' : 'px-3 py-4 space-y-5'
          }`}
          aria-label="Menu principal"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!collapsed && (
                <p className="px-3 text-[11px] font-semibold tracking-wider gf-text-muted">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;

                if (collapsed) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-label={item.label}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg transition-colors ${
                        isActive
                          ? 'gf-accent-soft-active font-semibold'
                          : 'gf-text-muted hover:gf-surface-secondary hover:gf-text'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {navConfig.showCollapsedLabels && (
                        <span className="text-[10px] leading-tight text-center line-clamp-1 max-w-full">
                          {item.label.split(' ')[0]}
                        </span>
                      )}
                    </button>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-2.5 rounded-lg transition-colors text-left ${
                      compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
                    } ${
                      isActive
                        ? 'gf-accent-soft-active font-semibold'
                        : 'gf-text-muted hover:gf-surface-secondary hover:gf-text font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-2.5 border-t gf-border-base space-y-2 shrink-0">
          {!collapsed && (
            <div className="px-3 py-2 rounded-lg gf-surface-secondary">
              <p className="text-xs font-semibold gf-text truncate">{displayName}</p>
              <p className="text-[11px] gf-text-muted truncate">
                {user?.isAnonymous ? 'Sessão anônima local' : user?.email || 'Conta sincronizada'}
              </p>
            </div>
          )}
          <button
            type="button"
            title="Encerrar sessão"
            onClick={() => void logout()}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'gap-2 px-3'
            } py-2 text-xs font-medium gf-text-muted hover:gf-text-danger hover:gf-surface-secondary rounded-lg transition-colors`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Encerrar sessão</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen gf-canvas flex">
      {/* Desktop Sidebar (when layoutMode === 'sidebar') */}
      {!isTopbarLayout && (
        <aside className={`hidden lg:block ${sidebarWidthClass} shrink-0 sticky top-0 h-screen transition-[width]`}>
          {renderSidebar(false)}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 gf-header-bar backdrop-blur-md">
          <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg gf-text-muted hover:gf-surface-secondary"
                aria-label="Abrir navegação"
              >
                <Menu className="w-5 h-5" />
              </button>

              {isTopbarLayout && (
                <div className="hidden lg:flex items-center gap-2.5 pr-3 mr-1 border-r gf-border-base shrink-0">
                  <div className="w-8 h-8 rounded-lg gf-btn-primary flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-bold tracking-tight gf-text whitespace-nowrap">
                    Gestão Financeira
                  </span>
                </div>
              )}

              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold gf-text truncate leading-tight">
                  {SECTION_TITLES[activeSection]}
                </h1>
                <p className="text-[11px] gf-text-muted truncate">
                  {activeProfile
                    ? `Perfil: ${activeProfile.name}`
                    : 'Controle conjunto (todos os perfis)'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {isTopbarLayout && (
                <div className="hidden lg:flex items-center gap-1.5">
                  <select
                    value={activeProfileScope}
                    onChange={(e) => setActiveProfileScope(e.target.value)}
                    aria-label="Selecionar perfil financeiro"
                    className="gf-input px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="all">Conjunto (Todos)</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setProfileModalOpen(true)}
                    title="Gerenciar perfis"
                    className="gf-btn-secondary p-2"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Month Navigator */}
              <div className="flex items-center rounded-lg border gf-border-base gf-surface-secondary">
                <button
                  type="button"
                  onClick={() => setActiveMonth(shiftMonth(activeMonth, -1))}
                  aria-label="Mês anterior"
                  className="p-2 gf-text-muted hover:gf-text transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 sm:px-3 text-xs sm:text-sm font-medium gf-text whitespace-nowrap tabular-nums">
                  {formatMonthLabel(activeMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveMonth(shiftMonth(activeMonth, 1))}
                  aria-label="Próximo mês"
                  className="p-2 gf-text-muted hover:gf-text transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
                className="gf-btn-secondary p-2"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onQuickNewTransaction}
                className="gf-btn-primary inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Novo Lançamento</span>
                <span className="sm:hidden">Novo</span>
              </button>
            </div>
          </div>

          {/* Compact Desktop Topbar Navigation Strip */}
          {isTopbarLayout && (
            <nav
              aria-label="Navegação superior"
              className="hidden lg:flex items-center gap-1 px-6 py-2 border-t gf-border-base overflow-x-auto"
            >
              {NAV_GROUPS.flatMap((g) => g.items).map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap transition-colors shrink-0 ${
                      isActive
                        ? 'gf-accent-soft-active font-semibold'
                        : 'gf-text-muted hover:gf-surface-secondary hover:gf-text font-medium'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => void logout()}
                className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs gf-text-muted hover:gf-text-danger whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </nav>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {hasUnsavedStudioChanges && activeSection !== 'personalization' && (
            <div className="mb-5 gf-card p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Palette className="w-4 h-4 gf-text-primary shrink-0" />
                <p className="text-xs gf-text">
                  Você está visualizando alterações de aparência ainda não confirmadas.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectSection('personalization')}
                  className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium"
                >
                  Voltar à personalização
                </button>
                <button
                  type="button"
                  onClick={discardStudioPreview}
                  className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => commitStudioPrefs()}
                  className="gf-btn-primary px-3 py-1.5 text-xs font-semibold"
                >
                  Aplicar alterações
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      <ProfileManagerModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}
