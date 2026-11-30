import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Info,
  LogOut,
  MailCheck,
  RefreshCw,
  RotateCw,
  X,
} from 'lucide-react';
import { AppShell, type NavSection } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TransactionModal } from './components/TransactionModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { FinanceDataProvider, useFinanceData } from './contexts/FinanceDataContext';
import { AccountsPage } from './pages/AccountsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { CardsPage } from './pages/CardsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DebtsPage } from './pages/DebtsPage';
import { GoalsPage } from './pages/GoalsPage';
import { GuidePage } from './pages/GuidePage';
import { ImportPage } from './pages/ImportPage';
import { InstallmentsPage } from './pages/InstallmentsPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { NetWorthPage } from './pages/NetWorthPage';
import { PersonalizationPage } from './pages/PersonalizationPage';
import { RecurrencesPage } from './pages/RecurrencesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage, type TransactionsFilterPreset } from './pages/TransactionsPage';
import { TransfersPage } from './pages/TransfersPage';

function EmailVerificationGate() {
  const {
    user,
    authBusy,
    authError,
    authNotice,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center gf-canvas p-6">
      <div className="max-w-md w-full gf-card p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg gf-bg-primary-soft gf-text-primary flex items-center justify-center shrink-0">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold gf-text">
              Confirme seu e-mail
            </h1>
            <p className="text-xs gf-text-muted">
              {user?.email}
            </p>
          </div>
        </div>

        <p className="text-sm gf-text-muted leading-relaxed">
          Para proteger seus dados financeiros no Cloud Firestore, clique no link de verificação enviado para o seu e-mail e depois clique em confirmar abaixo.
        </p>

        {authError && (
          <div className="p-3 rounded-lg gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
            {authError}
          </div>
        )}

        {authNotice && (
          <div className="p-3 rounded-lg gf-bg-success-soft border gf-border-base text-xs gf-text-success">
            {authNotice}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void refreshVerificationStatus()}
            className="gf-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
          >
            <RefreshCw className="w-4 h-4" />
            {authBusy ? 'Verificando...' : 'Já verifiquei meu e-mail'}
          </button>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void resendVerificationEmail()}
            className="gf-btn-secondary w-full px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
          >
            Reenviar e-mail de verificação
          </button>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void logout()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium gf-text-muted hover:gf-text-danger"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair e escolher outro método
          </button>
        </div>
      </div>
    </div>
  );
}

type NotificationSeverity = 'info' | 'warning' | 'critical';

interface ParsedNotification {
  severity: NotificationSeverity;
  title: string;
  message: string;
  context?: string;
}

function parseDataError(rawError: string): ParsedNotification {
  let message = rawError;
  let context: string | undefined;

  try {
    const parsed = JSON.parse(rawError) as {
      error?: string;
      path?: string;
      operationType?: string;
    };
    if (parsed.error) {
      message = parsed.error;
      context = parsed.path ? `Recurso: ${parsed.path}` : undefined;
    }
  } catch {
    // Plain text message
  }

  const lower = message.toLowerCase();

  if (lower.startsWith('info:') || lower.includes('sincroniz')) {
    return {
      severity: 'info',
      title: 'Aviso de Sincronização',
      message: message.replace(/^info:\s*/i, ''),
      context,
    };
  }

  if (
    lower.includes('offline') ||
    lower.includes('network') ||
    lower.includes('unavailable') ||
    lower.includes('timeout')
  ) {
    return {
      severity: 'warning',
      title: 'Conexão Instável',
      message:
        'Não foi possível alcançar o servidor no momento. Verifique sua conexão com a internet e tente novamente.',
      context,
    };
  }

  if (lower.includes('quota exceeded')) {
    return {
      severity: 'critical',
      title: 'Limite de Uso Atingido',
      message:
        'A cota gratuita diária do banco de dados foi atingida. O serviço será normalizado na próxima renovação diária.',
      context,
    };
  }

  if (lower.includes('permission') || lower.includes('insufficient')) {
    return {
      severity: 'critical',
      title: 'Permissão Negada',
      message:
        'Sua sessão atual não possui autorização para acessar este recurso. Verifique se sua conta está autenticada e confirmada.',
      context,
    };
  }

  return {
    severity: 'critical',
    title: 'Erro Crítico de Sincronização',
    message,
    context,
  };
}

const SEVERITY_CONFIG: Record<
  NotificationSeverity,
  {
    label: string;
    containerClass: string;
    iconClass: string;
    titleClass: string;
    bodyClass: string;
    Icon: typeof Info;
  }
> = {
  info: {
    label: 'Informação',
    containerClass: 'gf-bg-primary-soft gf-border-base',
    iconClass: 'gf-text-primary',
    titleClass: 'gf-text',
    bodyClass: 'gf-text-muted',
    Icon: Info,
  },
  warning: {
    label: 'Alerta',
    containerClass: 'gf-bg-warning-soft gf-border-base',
    iconClass: 'gf-text-warning',
    titleClass: 'gf-text',
    bodyClass: 'gf-text-muted',
    Icon: AlertTriangle,
  },
  critical: {
    label: 'Erro Crítico',
    containerClass: 'gf-bg-danger-soft gf-border-base',
    iconClass: 'gf-text-danger',
    titleClass: 'gf-text',
    bodyClass: 'gf-text-muted',
    Icon: AlertOctagon,
  },
};

function NotificationAlert({
  rawError,
  onDismiss,
}: {
  rawError: string;
  onDismiss: () => void;
}) {
  const parsed = parseDataError(rawError);
  const config = SEVERITY_CONFIG[parsed.severity];
  const Icon = config.Icon;

  return (
    <div
      role="alert"
      className={`mb-6 p-4 rounded-xl border ${config.containerClass} flex items-start justify-between gap-4`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${config.iconClass}`} />
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`font-semibold ${config.iconClass}`}>
              {config.label}
            </span>
            <span className="gf-text-muted" aria-hidden="true">
              ·
            </span>
            <h2 className={`text-sm font-semibold ${config.titleClass}`}>
              {parsed.title}
            </h2>
          </div>
          <p className={`text-xs leading-relaxed break-words ${config.bodyClass}`}>
            {parsed.message}
          </p>
          {parsed.context && (
            <p className="text-[11px] font-mono gf-text-muted">
              {parsed.context}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {parsed.severity !== 'info' && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="gf-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Recarregar
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dispensar notificação"
          className="p-1.5 rounded-lg gf-text-muted hover:gf-text hover:gf-surface transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function AuthenticatedWorkspace() {
  const { user, emailVerified, authReady } = useAuth();
  const { dataError, clearDataError } = useFinanceData();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [transactionsPreset, setTransactionsPreset] =
    useState<TransactionsFilterPreset | null>(null);

  const navigateToTransactionsWithPreset = (preset: TransactionsFilterPreset) => {
    setTransactionsPreset(preset);
    setActiveSection('transactions');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center gf-canvas">
        <div className="text-sm font-medium gf-text-muted">
          Carregando Gestão Financeira...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.isAnonymous && !emailVerified) {
    return <EmailVerificationGate />;
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={setActiveSection}
            onNavigateToTransactions={navigateToTransactionsWithPreset}
            onNewTransaction={() => setQuickModalOpen(true)}
          />
        );
      case 'transactions':
        return (
          <TransactionsPage
            initialFilter={transactionsPreset}
            onConsumeInitialFilter={() => setTransactionsPreset(null)}
          />
        );
      case 'transfers':
        return <TransfersPage />;
      case 'import':
        return <ImportPage onNavigate={setActiveSection} />;
      case 'cards':
        return <CardsPage />;
      case 'invoices':
        return <InvoicesPage />;
      case 'installments':
        return <InstallmentsPage />;
      case 'recurrences':
        return <RecurrencesPage />;
      case 'budgets':
        return <BudgetsPage />;
      case 'goals':
        return <GoalsPage />;
      case 'accounts':
        return <AccountsPage />;
      case 'categories':
        return <CategoriesPage />;
      case 'debts':
        return <DebtsPage />;
      case 'networth':
        return <NetWorthPage />;
      case 'reports':
        return <ReportsPage />;
      case 'personalization':
        return <PersonalizationPage />;
      case 'settings':
        return <SettingsPage />;
      case 'guide':
        return (
          <GuidePage
            onNavigate={setActiveSection}
            onNewTransaction={() => setQuickModalOpen(true)}
          />
        );
    }
  };

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
    >
      {dataError && (
        <NotificationAlert rawError={dataError} onDismiss={clearDataError} />
      )}
      {renderSection()}

      <TransactionModal
        open={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <FinanceDataProvider>
          <AuthenticatedWorkspace />
        </FinanceDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
