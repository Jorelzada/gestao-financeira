import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import {
  applyStudioAppearanceToDocument,
  DEFAULT_STUDIO_APPEARANCE,
  hydrateStudioFromFirestoreCore,
  mapStudioToFirestoreCore,
  readStoredAppearance,
  readStoredStudioAppearance,
  resolveDesignTokens,
  resolveEffectiveThemeMode,
  sanitizeAppearance,
  sanitizeStudioAppearance,
  writeStoredAppearance,
  writeStoredStudioAppearance,
  type ResolvedDesignTokens,
} from '../lib/appearance';
import {
  DEFAULT_BUSINESS_PROFILE_ID,
  DEFAULT_PERSONAL_PROFILE_ID,
  filterActiveInvoicePayments,
  filterActiveRecurrences,
  filterActiveTransactions,
  filterActiveTransfers,
  filterByProfileScope,
  getCurrentMonthKey,
  resolveEntityProfileId,
  shiftMonth,
} from '../lib/financeMath';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  cleanupOrphanedRecords,
  ensureUserWorkspace,
  syncRecurrencesThroughNextMonth,
  updateUserActiveProfileScope,
  updateUserAppearance,
  updateUserTheme,
} from '../services/firestoreService';
import type {
  Account,
  AppearanceSettings,
  Asset,
  Budget,
  Category,
  CreditCard,
  Debt,
  FinanceProfile,
  Goal,
  InvoicePayment,
  Recurrence,
  StudioAppearancePreferences,
  ThemeMode,
  Transaction,
  Transfer,
  UserSettings,
} from '../types/finance';
import { useAuth } from './AuthContext';

const FALLBACK_PROFILES: FinanceProfile[] = [
  {
    id: DEFAULT_PERSONAL_PROFILE_ID,
    userId: '',
    name: 'Pessoal',
    kind: 'personal',
    color: '#2563EB',
  },
  {
    id: DEFAULT_BUSINESS_PROFILE_ID,
    userId: '',
    name: 'Profissional',
    kind: 'business',
    color: '#059669',
  },
];

interface FinanceDataContextValue {
  loading: boolean;
  dataError: string | null;
  clearDataError: () => void;
  activeMonth: string;
  setActiveMonth: (month: string) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  appearance: AppearanceSettings;
  updateAppearance: (next: AppearanceSettings, nextTheme?: ThemeMode) => void;
  resetAppearance: () => void;
  studioPrefs: StudioAppearancePreferences;
  savedStudioPrefs: StudioAppearancePreferences;
  hasUnsavedStudioChanges: boolean;
  osPrefersDark: boolean;
  designTokens: ResolvedDesignTokens;
  setPreviewStudioPrefs: (next: StudioAppearancePreferences | null) => void;
  commitStudioPrefs: (next?: StudioAppearancePreferences) => void;
  discardStudioPreview: () => void;
  resetStudioPrefs: () => void;
  profiles: FinanceProfile[];
  activeProfileScope: string;
  activeProfile: FinanceProfile | null;
  defaultWriteProfileId: string;
  setActiveProfileScope: (scope: string) => void;
  settings: UserSettings | null;
  accounts: Account[];
  categories: Category[];
  cards: CreditCard[];
  transactions: Transaction[];
  transfers: Transfer[];
  invoicePayments: InvoicePayment[];
  recurrences: Recurrence[];
  budgets: Budget[];
  goals: Goal[];
  debts: Debt[];
  assets: Asset[];
  // Unfiltered lists for profile deletion checks and duplicate detection
  allAccounts: Account[];
  allCards: CreditCard[];
  allTransactions: Transaction[];
  allTransfers: Transfer[];
  allInvoicePayments: InvoicePayment[];
  allRecurrences: Recurrence[];
  allBudgets: Budget[];
  allGoals: Goal[];
  allDebts: Debt[];
  allAssets: Asset[];
}

const FinanceDataContext = createContext<FinanceDataContextValue | null>(null);

const THEME_STORAGE_KEY = 'financeflow_theme';

function readInitialOsDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

function readInitialStudio(): StudioAppearancePreferences {
  const stored = readStoredStudioAppearance();
  if (stored) return stored;
  const legacyAppearance = readStoredAppearance();
  const legacyTheme = readInitialTheme();
  return hydrateStudioFromFirestoreCore(legacyAppearance, legacyTheme);
}

export function FinanceDataProvider({ children }: { children: React.ReactNode }) {
  const { user, emailVerified, authReady } = useAuth();

  const [osPrefersDark, setOsPrefersDark] = useState<boolean>(readInitialOsDark);
  const [savedStudioPrefs, setSavedStudioPrefs] =
    useState<StudioAppearancePreferences>(readInitialStudio);
  const [previewStudioPrefs, setPreviewStudioPrefs] =
    useState<StudioAppearancePreferences | null>(null);

  const studioPrefs = previewStudioPrefs ?? savedStudioPrefs;
  const hasUnsavedStudioChanges = previewStudioPrefs !== null;

  const theme = useMemo<ThemeMode>(
    () => resolveEffectiveThemeMode(studioPrefs.appearanceMode, osPrefersDark),
    [studioPrefs.appearanceMode, osPrefersDark]
  );

  const designTokens = useMemo(
    () => resolveDesignTokens(studioPrefs, osPrefersDark),
    [studioPrefs, osPrefersDark]
  );

  const appearance = useMemo<AppearanceSettings>(
    () => mapStudioToFirestoreCore(studioPrefs, theme).appearance,
    [studioPrefs, theme]
  );

  const [activeMonth, setActiveMonth] = useState<string>(getCurrentMonthKey);
  const [activeProfileScope, setActiveProfileScopeState] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [rawProfiles, setRawProfiles] = useState<FinanceProfile[]>([]);
  const [rawAccounts, setRawAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rawCards, setRawCards] = useState<CreditCard[]>([]);
  const [rawTransactions, setRawTransactions] = useState<Transaction[]>([]);
  const [rawTransfers, setRawTransfers] = useState<Transfer[]>([]);
  const [rawInvoicePayments, setRawInvoicePayments] = useState<InvoicePayment[]>([]);
  const [rawRecurrences, setRawRecurrences] = useState<Recurrence[]>([]);
  const [rawBudgets, setRawBudgets] = useState<Budget[]>([]);
  const [rawGoals, setRawGoals] = useState<Goal[]>([]);
  const [rawDebts, setRawDebts] = useState<Debt[]>([]);
  const [rawAssets, setRawAssets] = useState<Asset[]>([]);

  // Track OS prefers-color-scheme changes for "Automático" mode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setOsPrefersDark(e.matches);
    setOsPrefersDark(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Synchronize <html> .dark class + all design system CSS variables on every change (including live preview)
  useEffect(() => {
    applyStudioAppearanceToDocument(studioPrefs, osPrefersDark);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  }, [studioPrefs, osPrefersDark, theme]);

  // Persist saved studio preferences to localStorage whenever committed
  useEffect(() => {
    writeStoredStudioAppearance(savedStudioPrefs, user?.uid);
    const core = mapStudioToFirestoreCore(
      savedStudioPrefs,
      resolveEffectiveThemeMode(savedStudioPrefs.appearanceMode, osPrefersDark)
    );
    writeStoredAppearance(core.appearance);
  }, [savedStudioPrefs, user?.uid, osPrefersDark]);

  // When authenticated user changes, load that user's saved studio profile if available
  useEffect(() => {
    if (!authReady) return;
    setPreviewStudioPrefs(null);
    if (user?.uid) {
      const perUser = readStoredStudioAppearance(user.uid);
      if (perUser) {
        setSavedStudioPrefs(perUser);
      }
    }
  }, [authReady, user?.uid]);

  const commitStudioPrefs = (next?: StudioAppearancePreferences) => {
    const target = sanitizeStudioAppearance(next ?? previewStudioPrefs ?? savedStudioPrefs);
    setSavedStudioPrefs(target);
    setPreviewStudioPrefs(null);
    writeStoredStudioAppearance(target, user?.uid);
    const resolvedTheme = resolveEffectiveThemeMode(target.appearanceMode, osPrefersDark);
    const core = mapStudioToFirestoreCore(target, resolvedTheme);
    writeStoredAppearance(core.appearance);
    if (user && (user.isAnonymous || emailVerified)) {
      void updateUserAppearance(user.uid, core.appearance, core.theme);
    }
  };

  const discardStudioPreview = () => {
    setPreviewStudioPrefs(null);
  };

  const resetStudioPrefs = () => {
    commitStudioPrefs(DEFAULT_STUDIO_APPEARANCE);
  };

  const setThemeMode = (mode: ThemeMode) => {
    const nextStudio = sanitizeStudioAppearance({
      ...savedStudioPrefs,
      appearanceMode: mode,
    });
    commitStudioPrefs(nextStudio);
    if (user && (user.isAnonymous || emailVerified)) {
      void updateUserTheme(user.uid, mode);
    }
  };

  const toggleTheme = () => {
    setThemeMode(theme === 'dark' ? 'light' : 'dark');
  };

  const updateAppearance = (next: AppearanceSettings, nextTheme?: ThemeMode) => {
    const sanitized = sanitizeAppearance(next);
    const hydrated = hydrateStudioFromFirestoreCore(sanitized, nextTheme ?? theme);
    commitStudioPrefs({
      ...savedStudioPrefs,
      ...hydrated,
      navigation: savedStudioPrefs.navigation,
      dashboard: savedStudioPrefs.dashboard,
      charts: savedStudioPrefs.charts,
      tables: savedStudioPrefs.tables,
      accessibility: savedStudioPrefs.accessibility,
    });
  };

  const resetAppearance = () => {
    resetStudioPrefs();
  };

  const setActiveProfileScope = (scope: string) => {
    setActiveProfileScopeState(scope);
    if (user && (user.isAnonymous || emailVerified)) {
      void updateUserActiveProfileScope(user.uid, scope);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    if (!user || (!user.isAnonymous && !emailVerified)) {
      syncedBatchKeysRef.current.clear();
      setSettings(null);
      setRawProfiles([]);
      setRawAccounts([]);
      setCategories([]);
      setRawCards([]);
      setRawTransactions([]);
      setRawTransfers([]);
      setRawInvoicePayments([]);
      setRawRecurrences([]);
      setRawBudgets([]);
      setRawGoals([]);
      setRawDebts([]);
      setRawAssets([]);
      setActiveProfileScopeState('all');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setDataError(null);

    const uid = user.uid;
    const alias = user.isAnonymous
      ? 'Visitante'
      : user.displayName || 'Minha Conta';

    void ensureUserWorkspace(uid, alias, theme).catch((err) => {
      if (!cancelled) {
        setDataError(err instanceof Error ? err.message : 'Erro ao inicializar espaço de trabalho.');
      }
    });

    const loadedFlags = new Set<string>();
    const expectedStreams = [
      'settings',
      'profiles',
      'accounts',
      'categories',
      'cards',
      'transactions',
      'transfers',
      'invoicePayments',
      'recurrences',
      'budgets',
      'goals',
      'debts',
      'assets',
    ];

    const markLoaded = (key: string) => {
      if (cancelled) return;
      loadedFlags.add(key);
      if (loadedFlags.size >= expectedStreams.length) {
        setLoading(false);
      }
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const data = { id: snap.id, ...snap.data() } as UserSettings;
            setSettings(data);
            const hasLocalStudio = Boolean(readStoredStudioAppearance(uid));
            if (!hasLocalStudio && (data.appearance || data.theme)) {
              setSavedStudioPrefs(
                hydrateStudioFromFirestoreCore(
                  data.appearance,
                  data.theme === 'dark' ? 'dark' : 'light'
                )
              );
            }
            if (typeof data.activeProfileScope === 'string' && data.activeProfileScope.trim()) {
              setActiveProfileScopeState(data.activeProfileScope);
            }
          }
          markLoaded('settings');
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
      )
    );

    const bindCollection = <T extends { id: string }>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const colPath = `users/${uid}/${subName}`;
      const q = query(collection(db, 'users', uid, subName), where('userId', '==', uid));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
          setter(items);
          markLoaded(subName);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, colPath);
        }
      );
      unsubs.push(unsub);
    };

    bindCollection<FinanceProfile>('profiles', setRawProfiles);
    bindCollection<Account>('accounts', setRawAccounts);
    bindCollection<Category>('categories', setCategories);
    bindCollection<CreditCard>('cards', setRawCards);
    bindCollection<Transaction>('transactions', setRawTransactions);
    bindCollection<Transfer>('transfers', setRawTransfers);
    bindCollection<InvoicePayment>('invoicePayments', setRawInvoicePayments);
    bindCollection<Recurrence>('recurrences', setRawRecurrences);
    bindCollection<Budget>('budgets', setRawBudgets);
    bindCollection<Goal>('goals', setRawGoals);
    bindCollection<Debt>('debts', setRawDebts);
    bindCollection<Asset>('assets', setRawAssets);

    return () => {
      cancelled = true;
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [authReady, user, emailVerified]);

  const effectiveProfiles = useMemo<FinanceProfile[]>(() => {
    if (rawProfiles.length === 0) return FALLBACK_PROFILES;
    return [...rawProfiles].sort((a, b) => {
      if (a.id === DEFAULT_PERSONAL_PROFILE_ID) return -1;
      if (b.id === DEFAULT_PERSONAL_PROFILE_ID) return 1;
      if (a.id === DEFAULT_BUSINESS_PROFILE_ID) return -1;
      if (b.id === DEFAULT_BUSINESS_PROFILE_ID) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }, [rawProfiles]);

  // Guard against stale activeProfileScope pointing to a deleted profile
  const safeScope = useMemo(() => {
    if (activeProfileScope === 'all') return 'all';
    if (effectiveProfiles.some((p) => p.id === activeProfileScope)) {
      return activeProfileScope;
    }
    return 'all';
  }, [activeProfileScope, effectiveProfiles]);

  const activeProfile = useMemo(
    () => (safeScope === 'all' ? null : effectiveProfiles.find((p) => p.id === safeScope) ?? null),
    [safeScope, effectiveProfiles]
  );

  const defaultWriteProfileId = useMemo(() => {
    if (safeScope !== 'all') return safeScope;
    return resolveEntityProfileId(undefined, effectiveProfiles);
  }, [safeScope, effectiveProfiles]);

  // Unfiltered active records (used for global orphan cleanup & recurrence sync)
  const activeRecurrencesAll = useMemo(
    () => (loading ? [] : filterActiveRecurrences(rawRecurrences, rawAccounts, rawCards)),
    [loading, rawRecurrences, rawAccounts, rawCards]
  );

  const activeTransactionsAll = useMemo(
    () =>
      loading
        ? []
        : filterActiveTransactions(rawTransactions, rawAccounts, rawCards, activeRecurrencesAll),
    [loading, rawTransactions, rawAccounts, rawCards, activeRecurrencesAll]
  );

  const activeTransfersAll = useMemo(
    () => (loading ? [] : filterActiveTransfers(rawTransfers, rawAccounts)),
    [loading, rawTransfers, rawAccounts]
  );

  const activeInvoicePaymentsAll = useMemo(
    () => (loading ? [] : filterActiveInvoicePayments(rawInvoicePayments, rawCards)),
    [loading, rawInvoicePayments, rawCards]
  );

  // Scoped collections based on selected profile (or 'all' for Conjunto)
  const accounts = useMemo(
    () => filterByProfileScope(rawAccounts, safeScope, effectiveProfiles),
    [rawAccounts, safeScope, effectiveProfiles]
  );

  const cards = useMemo(
    () => filterByProfileScope(rawCards, safeScope, effectiveProfiles),
    [rawCards, safeScope, effectiveProfiles]
  );

  const recurrences = useMemo(
    () => filterByProfileScope(activeRecurrencesAll, safeScope, effectiveProfiles),
    [activeRecurrencesAll, safeScope, effectiveProfiles]
  );

  const transactions = useMemo(
    () => filterByProfileScope(activeTransactionsAll, safeScope, effectiveProfiles),
    [activeTransactionsAll, safeScope, effectiveProfiles]
  );

  const transfers = useMemo(
    () => filterByProfileScope(activeTransfersAll, safeScope, effectiveProfiles),
    [activeTransfersAll, safeScope, effectiveProfiles]
  );

  const invoicePayments = useMemo(
    () =>
      safeScope === 'all'
        ? activeInvoicePaymentsAll
        : filterActiveInvoicePayments(activeInvoicePaymentsAll, cards),
    [safeScope, activeInvoicePaymentsAll, cards]
  );

  const budgets = useMemo(
    () => filterByProfileScope(rawBudgets, safeScope, effectiveProfiles),
    [rawBudgets, safeScope, effectiveProfiles]
  );

  const goals = useMemo(
    () => filterByProfileScope(rawGoals, safeScope, effectiveProfiles),
    [rawGoals, safeScope, effectiveProfiles]
  );

  const debts = useMemo(
    () => filterByProfileScope(rawDebts, safeScope, effectiveProfiles),
    [rawDebts, safeScope, effectiveProfiles]
  );

  const assets = useMemo(
    () => filterByProfileScope(rawAssets, safeScope, effectiveProfiles),
    [rawAssets, safeScope, effectiveProfiles]
  );

  const cleanedOrphansUidRef = useRef<string | null>(null);

  // Clean up any pre-existing orphaned documents left in Firestore from past deletions (runs on UNFILTERED raw data)
  useEffect(() => {
    if (!user || (!user.isAnonymous && !emailVerified)) {
      cleanedOrphansUidRef.current = null;
      return;
    }
    if (loading || cleanedOrphansUidRef.current === user.uid) return;
    cleanedOrphansUidRef.current = user.uid;

    const activeRecIds = new Set(activeRecurrencesAll.map((r) => r.id));
    const activeTxIds = new Set(activeTransactionsAll.map((t) => t.id));
    const activeTransferIds = new Set(activeTransfersAll.map((t) => t.id));
    const activeInvPayIds = new Set(activeInvoicePaymentsAll.map((p) => p.id));

    const orphanRecIds = rawRecurrences.filter((r) => !activeRecIds.has(r.id)).map((r) => r.id);
    const orphanTxIds = rawTransactions.filter((t) => !activeTxIds.has(t.id)).map((t) => t.id);
    const orphanTransferIds = rawTransfers.filter((t) => !activeTransferIds.has(t.id)).map((t) => t.id);
    const orphanInvPayIds = rawInvoicePayments
      .filter((p) => !activeInvPayIds.has(p.id))
      .map((p) => p.id);

    if (
      orphanRecIds.length === 0 &&
      orphanTxIds.length === 0 &&
      orphanTransferIds.length === 0 &&
      orphanInvPayIds.length === 0
    ) {
      return;
    }

    void cleanupOrphanedRecords(user.uid, {
      transactionIds: orphanTxIds,
      transferIds: orphanTransferIds,
      invoicePaymentIds: orphanInvPayIds,
      recurrenceIds: orphanRecIds,
    }).catch(() => undefined);
  }, [
    loading,
    user,
    emailVerified,
    rawRecurrences,
    rawTransactions,
    rawTransfers,
    rawInvoicePayments,
    activeRecurrencesAll,
    activeTransactionsAll,
    activeTransfersAll,
    activeInvoicePaymentsAll,
  ]);

  const syncedBatchKeysRef = useRef<Set<string>>(new Set());

  // Automatically propagate active recurrences into current month and next month (runs on UNFILTERED raw data)
  useEffect(() => {
    if (loading || !user || (!user.isAnonymous && !emailVerified)) return;
    if (activeRecurrencesAll.length === 0) return;

    const currentMonth = getCurrentMonthKey();
    const nextMonth = shiftMonth(currentMonth, 1);

    const needsSync = activeRecurrencesAll.some((rec) => {
      if (!rec.active) return false;
      if (rec.lastGeneratedMonth && rec.lastGeneratedMonth >= nextMonth) return false;
      const key = `${user.uid}__${rec.id}__${nextMonth}`;
      return !syncedBatchKeysRef.current.has(key);
    });

    if (!needsSync) return;

    for (const rec of activeRecurrencesAll) {
      if (rec.active) {
        syncedBatchKeysRef.current.add(`${user.uid}__${rec.id}__${nextMonth}`);
      }
    }

    void syncRecurrencesThroughNextMonth(
      user.uid,
      activeRecurrencesAll,
      activeTransactionsAll,
      rawCards
    ).catch((err) => {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Não foi possível sincronizar recorrências para o próximo mês.'
      );
    });
  }, [loading, user, emailVerified, activeRecurrencesAll, activeTransactionsAll, rawCards]);

  return (
    <FinanceDataContext.Provider
      value={{
        loading,
        dataError,
        clearDataError: () => setDataError(null),
        activeMonth,
        setActiveMonth,
        theme,
        toggleTheme,
        setThemeMode,
        appearance,
        updateAppearance,
        resetAppearance,
        studioPrefs,
        savedStudioPrefs,
        hasUnsavedStudioChanges,
        osPrefersDark,
        designTokens,
        setPreviewStudioPrefs,
        commitStudioPrefs,
        discardStudioPreview,
        resetStudioPrefs,
        profiles: effectiveProfiles,
        activeProfileScope: safeScope,
        activeProfile,
        defaultWriteProfileId,
        setActiveProfileScope,
        settings,
        accounts,
        categories,
        cards,
        transactions,
        transfers,
        invoicePayments,
        recurrences,
        budgets,
        goals,
        debts,
        assets,
        allAccounts: rawAccounts,
        allCards: rawCards,
        allTransactions: activeTransactionsAll,
        allTransfers: activeTransfersAll,
        allInvoicePayments: activeInvoicePaymentsAll,
        allRecurrences: activeRecurrencesAll,
        allBudgets: rawBudgets,
        allGoals: rawGoals,
        allDebts: rawDebts,
        allAssets: rawAssets,
      }}
    >
      {children}
    </FinanceDataContext.Provider>
  );
}

export function useFinanceData(): FinanceDataContextValue {
  const ctx = useContext(FinanceDataContext);
  if (!ctx) throw new Error('useFinanceData must be used inside FinanceDataProvider');
  return ctx;
}
