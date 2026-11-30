import {
  collection,
  deleteDoc,
  doc,
  type DocumentReference,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  addMonthsToDate,
  buildRecurrenceDateStr,
  computeInvoiceMonth,
  DEFAULT_BUSINESS_PROFILE_ID,
  DEFAULT_PERSONAL_PROFILE_ID,
  getCurrentMonthKey,
  getDateForInvoiceMonth,
  getTodayDateStr,
  MAX_SAFE_CENTS,
  resolveRecurrenceTransactionStatus,
  shiftMonth,
  splitInstallmentsInCents,
} from '../lib/financeMath';
import { sanitizeAppearance } from '../lib/appearance';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AccountType,
  AppearanceSettings,
  AssetCategory,
  AssetLiquidity,
  CardInvoiceSummary,
  CreditCard,
  Debt,
  Goal,
  InvoicePayment,
  PaymentMethod,
  ProfileKind,
  Recurrence,
  RecurrenceFrequency,
  ThemeMode,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';

function newId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(value) ? value : 0);
  return Math.max(min, Math.min(max, n));
}

function safeColor(color: string, fallback = '#2563EB'): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : fallback;
}

function safeProfileId(profileId?: string): string {
  if (typeof profileId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(profileId.trim())) {
    return profileId.trim();
  }
  return DEFAULT_PERSONAL_PROFILE_ID;
}

async function batchDeleteRefs(refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + 400)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

const DEFAULT_CATEGORIES: Array<{
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
}> = [
  { name: 'Salário', type: 'income', color: '#16A34A', icon: 'Briefcase' },
  { name: 'Freelance', type: 'income', color: '#0EA5E9', icon: 'Laptop' },
  { name: 'Rendimentos', type: 'income', color: '#10B981', icon: 'TrendingUp' },
  { name: 'Outras Receitas', type: 'income', color: '#6366F1', icon: 'PlusCircle' },
  { name: 'Alimentação', type: 'expense', color: '#EA580C', icon: 'Utensils' },
  { name: 'Moradia', type: 'expense', color: '#2563EB', icon: 'Home' },
  { name: 'Transporte', type: 'expense', color: '#0284C7', icon: 'Car' },
  { name: 'Saúde', type: 'expense', color: '#DC2626', icon: 'HeartPulse' },
  { name: 'Educação', type: 'expense', color: '#7C3AED', icon: 'GraduationCap' },
  { name: 'Assinaturas', type: 'expense', color: '#D97706', icon: 'Repeat' },
  { name: 'Lazer', type: 'expense', color: '#DB2777', icon: 'Film' },
  { name: 'Compras', type: 'expense', color: '#4F46E5', icon: 'ShoppingBag' },
  { name: 'Outros', type: 'expense', color: '#64748B', icon: 'Tag' },
];

async function ensureDefaultProfiles(userId: string): Promise<boolean> {
  const existingProfiles = await getDocs(
    query(collection(db, 'users', userId, 'profiles'), where('userId', '==', userId))
  );
  if (!existingProfiles.empty) return false;

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', userId, 'profiles', DEFAULT_PERSONAL_PROFILE_ID), {
    userId,
    name: 'Pessoal',
    kind: 'personal',
    color: '#2563EB',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', userId, 'profiles', DEFAULT_BUSINESS_PROFILE_ID), {
    userId,
    name: 'Profissional',
    kind: 'business',
    color: '#059669',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return true;
}

export async function ensureUserWorkspace(
  userId: string,
  displayAlias: string,
  preferredTheme: ThemeMode
): Promise<void> {
  const userPath = `users/${userId}`;
  const userRef = doc(db, 'users', userId);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data?.seededDefaults) {
        await ensureDefaultProfiles(userId);
        return;
      }
    }

    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(userRef, {
        userId,
        displayAlias: clampStr(displayAlias, 60) || 'Minha Conta',
        theme: preferredTheme,
        currency: 'BRL',
        seededDefaults: true,
        activeProfileScope: 'all',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        seededDefaults: true,
        updatedAt: serverTimestamp(),
      });
    }

    const existingProfiles = await getDocs(
      query(collection(db, 'users', userId, 'profiles'), where('userId', '==', userId))
    );
    if (existingProfiles.empty) {
      batch.set(doc(db, 'users', userId, 'profiles', DEFAULT_PERSONAL_PROFILE_ID), {
        userId,
        name: 'Pessoal',
        kind: 'personal',
        color: '#2563EB',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', userId, 'profiles', DEFAULT_BUSINESS_PROFILE_ID), {
        userId,
        name: 'Profissional',
        kind: 'business',
        color: '#059669',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Seed clean structural categories and initial zero-balance accounts
    const existingCats = await getDocs(
      query(collection(db, 'users', userId, 'categories'), where('userId', '==', userId))
    );
    if (existingCats.empty) {
      for (const cat of DEFAULT_CATEGORIES) {
        const catId = newId('cat');
        batch.set(doc(db, 'users', userId, 'categories', catId), {
          userId,
          name: cat.name,
          type: cat.type,
          color: cat.color,
          icon: cat.icon,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const existingAccs = await getDocs(
      query(collection(db, 'users', userId, 'accounts'), where('userId', '==', userId))
    );
    if (existingAccs.empty) {
      const personalAccId = newId('acc');
      batch.set(doc(db, 'users', userId, 'accounts', personalAccId), {
        userId,
        profileId: DEFAULT_PERSONAL_PROFILE_ID,
        name: 'Conta Principal',
        institution: 'Carteira',
        type: 'checking',
        initialBalanceCents: 0,
        color: '#2563EB',
        archived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const businessAccId = newId('acc');
      batch.set(doc(db, 'users', userId, 'accounts', businessAccId), {
        userId,
        profileId: DEFAULT_BUSINESS_PROFILE_ID,
        name: 'Caixa Profissional',
        institution: 'Negócios',
        type: 'checking',
        initialBalanceCents: 0,
        color: '#059669',
        archived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function updateUserTheme(userId: string, theme: ThemeMode): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserAppearance(
  userId: string,
  appearance: AppearanceSettings,
  theme?: ThemeMode
): Promise<void> {
  const path = `users/${userId}`;
  const cleanAppearance = sanitizeAppearance(appearance);
  try {
    const payload: Record<string, unknown> = {
      appearance: cleanAppearance,
      updatedAt: serverTimestamp(),
    };
    if (theme === 'light' || theme === 'dark') {
      payload.theme = theme;
    }
    await updateDoc(doc(db, 'users', userId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserActiveProfileScope(
  userId: string,
  scope: string
): Promise<void> {
  const path = `users/${userId}`;
  const safeScope =
    scope === 'all' || /^[a-zA-Z0-9_-]{1,128}$/.test(scope.trim())
      ? scope.trim()
      : 'all';
  try {
    await updateDoc(doc(db, 'users', userId), {
      activeProfileScope: safeScope,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileAlias(
  userId: string,
  displayAlias: string,
  theme: ThemeMode
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      displayAlias: clampStr(displayAlias, 60) || 'Minha Conta',
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Finance Profiles (Personal / Professional / Custom) ---
export async function createFinanceProfile(
  userId: string,
  input: {
    name: string;
    kind: ProfileKind;
    color: string;
  }
): Promise<string> {
  const id = newId('prof');
  const path = `users/${userId}/profiles/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'profiles', id), {
      userId,
      name: clampStr(input.name, 40) || 'Novo Perfil',
      kind: input.kind,
      color: safeColor(input.color),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFinanceProfile(
  userId: string,
  profileId: string,
  input: {
    name: string;
    kind: ProfileKind;
    color: string;
  }
): Promise<void> {
  const path = `users/${userId}/profiles/${profileId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'profiles', profileId), {
      name: clampStr(input.name, 40) || 'Perfil',
      kind: input.kind,
      color: safeColor(input.color),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFinanceProfile(userId: string, profileId: string): Promise<void> {
  const path = `users/${userId}/profiles/${profileId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'profiles', profileId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Accounts ---
export async function createAccount(
  userId: string,
  input: {
    profileId?: string;
    name: string;
    institution: string;
    type: AccountType;
    initialBalanceCents: number;
    color: string;
  }
): Promise<string> {
  const id = newId('acc');
  const path = `users/${userId}/accounts/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'accounts', id), {
      userId,
      profileId: safeProfileId(input.profileId),
      name: clampStr(input.name, 60),
      institution: clampStr(input.institution, 60),
      type: input.type,
      initialBalanceCents: clampInt(input.initialBalanceCents, -MAX_SAFE_CENTS, MAX_SAFE_CENTS),
      color: safeColor(input.color),
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAccount(
  userId: string,
  accountId: string,
  input: {
    profileId?: string;
    name: string;
    institution: string;
    type: AccountType;
    initialBalanceCents: number;
    color: string;
  }
): Promise<void> {
  const path = `users/${userId}/accounts/${accountId}`;
  try {
    const payload: Record<string, unknown> = {
      name: clampStr(input.name, 60),
      institution: clampStr(input.institution, 60),
      type: input.type,
      initialBalanceCents: clampInt(input.initialBalanceCents, -MAX_SAFE_CENTS, MAX_SAFE_CENTS),
      color: safeColor(input.color),
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'accounts', accountId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleAccountArchived(
  userId: string,
  accountId: string,
  archived: boolean
): Promise<void> {
  const path = `users/${userId}/accounts/${accountId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'accounts', accountId), {
      archived,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAccount(userId: string, accountId: string): Promise<void> {
  const path = `users/${userId}/accounts/${accountId}`;
  try {
    const [txSnap, transferSnap, recSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', userId, 'transactions'), where('userId', '==', userId))),
      getDocs(query(collection(db, 'users', userId, 'transfers'), where('userId', '==', userId))),
      getDocs(query(collection(db, 'users', userId, 'recurrences'), where('userId', '==', userId))),
    ]);

    const refsToDelete: DocumentReference[] = [];
    const deletedRecurrenceIds = new Set<string>();

    for (const d of recSnap.docs) {
      const data = d.data();
      if (data.paymentMethod === 'account' && data.accountId === accountId) {
        deletedRecurrenceIds.add(d.id);
        refsToDelete.push(d.ref);
      }
    }

    for (const d of txSnap.docs) {
      const data = d.data();
      const linkedToAccount =
        data.paymentMethod === 'account' && data.accountId === accountId;
      const linkedToDeletedRec =
        typeof data.recurrenceId === 'string' && deletedRecurrenceIds.has(data.recurrenceId);
      if (linkedToAccount || linkedToDeletedRec) {
        refsToDelete.push(d.ref);
      }
    }

    for (const d of transferSnap.docs) {
      const data = d.data();
      if (data.fromAccountId === accountId || data.toAccountId === accountId) {
        refsToDelete.push(d.ref);
      }
    }

    refsToDelete.push(doc(db, 'users', userId, 'accounts', accountId));
    await batchDeleteRefs(refsToDelete);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Categories ---
export async function createCategory(
  userId: string,
  input: { name: string; type: TransactionType; color: string; icon: string }
): Promise<string> {
  const id = newId('cat');
  const path = `users/${userId}/categories/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'categories', id), {
      userId,
      name: clampStr(input.name, 50),
      type: input.type,
      color: safeColor(input.color),
      icon: clampStr(input.icon || 'Tag', 32),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: { name: string; type: TransactionType; color: string; icon: string }
): Promise<void> {
  const path = `users/${userId}/categories/${categoryId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'categories', categoryId), {
      name: clampStr(input.name, 50),
      type: input.type,
      color: safeColor(input.color),
      icon: clampStr(input.icon || 'Tag', 32),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(userId: string, categoryId: string): Promise<void> {
  const path = `users/${userId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Fictional Credit Cards ---
export async function createCard(
  userId: string,
  input: {
    profileId?: string;
    name: string;
    brand: string;
    limitCents: number;
    closingDay: number;
    dueDay: number;
    color: string;
  }
): Promise<string> {
  const id = newId('card');
  const path = `users/${userId}/cards/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'cards', id), {
      userId,
      profileId: safeProfileId(input.profileId),
      name: clampStr(input.name, 60),
      brand: clampStr(input.brand || 'Virtual', 30),
      limitCents: clampInt(input.limitCents, 0, MAX_SAFE_CENTS),
      closingDay: clampInt(input.closingDay, 1, 28),
      dueDay: clampInt(input.dueDay, 1, 28),
      color: safeColor(input.color, '#0F172A'),
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCard(
  userId: string,
  cardId: string,
  input: {
    profileId?: string;
    name: string;
    brand: string;
    limitCents: number;
    closingDay: number;
    dueDay: number;
    color: string;
  }
): Promise<void> {
  const path = `users/${userId}/cards/${cardId}`;
  try {
    const payload: Record<string, unknown> = {
      name: clampStr(input.name, 60),
      brand: clampStr(input.brand || 'Virtual', 30),
      limitCents: clampInt(input.limitCents, 0, MAX_SAFE_CENTS),
      closingDay: clampInt(input.closingDay, 1, 28),
      dueDay: clampInt(input.dueDay, 1, 28),
      color: safeColor(input.color, '#0F172A'),
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'cards', cardId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCard(userId: string, cardId: string): Promise<void> {
  const path = `users/${userId}/cards/${cardId}`;
  try {
    const [txSnap, invoicePaySnap, recSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', userId, 'transactions'), where('userId', '==', userId))),
      getDocs(query(collection(db, 'users', userId, 'invoicePayments'), where('userId', '==', userId))),
      getDocs(query(collection(db, 'users', userId, 'recurrences'), where('userId', '==', userId))),
    ]);

    const refsToDelete: DocumentReference[] = [];
    const deletedRecurrenceIds = new Set<string>();

    for (const d of recSnap.docs) {
      const data = d.data();
      if (data.paymentMethod === 'card' && data.cardId === cardId) {
        deletedRecurrenceIds.add(d.id);
        refsToDelete.push(d.ref);
      }
    }

    for (const d of txSnap.docs) {
      const data = d.data();
      const linkedToCard = data.paymentMethod === 'card' && data.cardId === cardId;
      const linkedToDeletedRec =
        typeof data.recurrenceId === 'string' && deletedRecurrenceIds.has(data.recurrenceId);
      if (linkedToCard || linkedToDeletedRec) {
        refsToDelete.push(d.ref);
      }
    }

    for (const d of invoicePaySnap.docs) {
      const data = d.data();
      if (data.cardId === cardId) {
        refsToDelete.push(d.ref);
      }
    }

    refsToDelete.push(doc(db, 'users', userId, 'cards', cardId));
    await batchDeleteRefs(refsToDelete);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordCardTotalSpend(
  userId: string,
  input: {
    card: CreditCard;
    invoiceMonth: string;
    categoryId: string;
    description: string;
    amountCents: number;
    mode: 'set_total' | 'add';
    existingConsolidatedTxId?: string | null;
    itemizedTotalCents?: number;
  }
): Promise<void> {
  const purchaseDate = getDateForInvoiceMonth(input.invoiceMonth, input.card.closingDay);
  const resolvedInvoiceMonth = computeInvoiceMonth(purchaseDate, input.card.closingDay);
  const safeDesc = clampStr(input.description || `Gasto Total — ${input.card.name}`, 120);
  const profileId = safeProfileId(input.card.profileId);

  if (input.mode === 'add') {
    const id = newId('tx');
    const path = `users/${userId}/transactions/${id}`;
    try {
      await setDoc(doc(db, 'users', userId, 'transactions', id), {
        userId,
        profileId,
        type: 'expense',
        description: safeDesc,
        amountCents: clampInt(input.amountCents, 1, MAX_SAFE_CENTS),
        date: purchaseDate,
        categoryId: input.categoryId,
        paymentMethod: 'card',
        accountId: '',
        cardId: input.card.id,
        invoiceMonth: resolvedInvoiceMonth,
        status: 'pending',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: '[Gasto Avulso] Registro no cartão',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return;
  }

  const desiredTotal = clampInt(input.amountCents, 0, MAX_SAFE_CENTS);
  const targetDelta = Math.max(0, desiredTotal - (input.itemizedTotalCents ?? 0));

  if (targetDelta <= 0) {
    if (input.existingConsolidatedTxId) {
      const delPath = `users/${userId}/transactions/${input.existingConsolidatedTxId}`;
      try {
        await deleteDoc(doc(db, 'users', userId, 'transactions', input.existingConsolidatedTxId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, delPath);
      }
    }
    return;
  }

  if (input.existingConsolidatedTxId) {
    const updPath = `users/${userId}/transactions/${input.existingConsolidatedTxId}`;
    try {
      await updateDoc(doc(db, 'users', userId, 'transactions', input.existingConsolidatedTxId), {
        profileId,
        type: 'expense',
        description: safeDesc,
        amountCents: targetDelta,
        date: purchaseDate,
        categoryId: input.categoryId,
        paymentMethod: 'card',
        accountId: '',
        cardId: input.card.id,
        invoiceMonth: resolvedInvoiceMonth,
        status: 'pending',
        notes: '[Gasto Total] Gasto consolidado do cartão',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, updPath);
    }
    return;
  }

  const id = newId('tx');
  const createPath = `users/${userId}/transactions/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'transactions', id), {
      userId,
      profileId,
      type: 'expense',
      description: safeDesc,
      amountCents: targetDelta,
      date: purchaseDate,
      categoryId: input.categoryId,
      paymentMethod: 'card',
      accountId: '',
      cardId: input.card.id,
      invoiceMonth: resolvedInvoiceMonth,
      status: 'pending',
      installmentGroupId: '',
      installmentNumber: 1,
      totalInstallments: 1,
      recurrenceId: '',
      notes: '[Gasto Total] Gasto consolidado do cartão',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, createPath);
  }
}

// --- Transactions & Installments ---
export async function createTransactionOrInstallments(
  userId: string,
  input: {
    profileId?: string;
    type: TransactionType;
    description: string;
    totalAmountCents: number;
    date: string;
    categoryId: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    cardId: string;
    cardClosingDay?: number;
    invoiceMonthOverride?: string;
    status: TransactionStatus;
    installmentsCount: number;
    notes: string;
  }
): Promise<void> {
  const count = clampInt(input.installmentsCount, 1, 120);
  const path = `users/${userId}/transactions`;
  const profileId = safeProfileId(input.profileId);
  const validInvoiceOverride =
    typeof input.invoiceMonthOverride === 'string' && /^\d{4}-\d{2}$/.test(input.invoiceMonthOverride)
      ? input.invoiceMonthOverride
      : '';

  try {
    const batch = writeBatch(db);
    const groupId = count > 1 ? newId('inst') : '';
    const amounts = splitInstallmentsInCents(
      clampInt(input.totalAmountCents, 1, MAX_SAFE_CENTS),
      count
    );

    for (let i = 0; i < count; i++) {
      const txId = newId('tx');
      const txDate = i === 0 ? input.date : addMonthsToDate(input.date, i);
      const isCard = input.paymentMethod === 'card' && input.type === 'expense';
      const invoiceMonth = isCard
        ? validInvoiceOverride
          ? i === 0
            ? validInvoiceOverride
            : shiftMonth(validInvoiceOverride, i)
          : computeInvoiceMonth(txDate, input.cardClosingDay ?? 10)
        : '';

      const descBase = clampStr(input.description, 105);
      const description =
        count > 1 ? `${descBase} (${i + 1}/${count})` : clampStr(input.description, 120);

      batch.set(doc(db, 'users', userId, 'transactions', txId), {
        userId,
        profileId,
        type: input.type,
        description,
        amountCents: Math.max(1, amounts[i]),
        date: txDate,
        categoryId: input.categoryId,
        paymentMethod: isCard ? 'card' : 'account',
        accountId: isCard ? '' : input.accountId,
        cardId: isCard ? input.cardId : '',
        invoiceMonth,
        status: isCard ? 'pending' : i === 0 ? input.status : 'pending',
        installmentGroupId: groupId,
        installmentNumber: i + 1,
        totalInstallments: count,
        recurrenceId: '',
        notes: clampStr(input.notes ?? '', 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function importTransactionsBatch(
  userId: string,
  items: Array<{
    profileId?: string;
    type: TransactionType;
    description: string;
    amountCents: number;
    date: string;
    categoryId: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    cardId: string;
    cardClosingDay?: number;
    status: TransactionStatus;
    notes: string;
  }>,
  accountInitialBalanceUpdates?: Array<{
    accountId: string;
    initialBalanceCents: number;
  }>
): Promise<number> {
  if (items.length === 0) return 0;
  const path = `users/${userId}/transactions`;

  try {
    let importedCount = 0;
    const chunkSize = 390;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const isLastChunk = i + chunkSize >= items.length;
      const batch = writeBatch(db);
      for (const item of chunk) {
        const txId = newId('tx');
        const isCard = item.paymentMethod === 'card' && item.type === 'expense';
        const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : getTodayDateStr();
        const invoiceMonth = isCard
          ? computeInvoiceMonth(safeDate, item.cardClosingDay ?? 10)
          : '';

        batch.set(doc(db, 'users', userId, 'transactions', txId), {
          userId,
          profileId: safeProfileId(item.profileId),
          type: item.type,
          description: clampStr(item.description, 120) || 'Lançamento importado',
          amountCents: clampInt(item.amountCents, 1, MAX_SAFE_CENTS),
          date: safeDate,
          categoryId: item.categoryId,
          paymentMethod: isCard ? 'card' : 'account',
          accountId: isCard ? '' : item.accountId,
          cardId: isCard ? item.cardId : '',
          invoiceMonth,
          status: isCard ? 'pending' : item.status,
          installmentGroupId: '',
          installmentNumber: 1,
          totalInstallments: 1,
          recurrenceId: '',
          notes: clampStr(item.notes, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        importedCount += 1;
      }

      if (isLastChunk && accountInitialBalanceUpdates && accountInitialBalanceUpdates.length > 0) {
        for (const upd of accountInitialBalanceUpdates) {
          batch.update(doc(db, 'users', userId, 'accounts', upd.accountId), {
            initialBalanceCents: clampInt(upd.initialBalanceCents, -MAX_SAFE_CENTS, MAX_SAFE_CENTS),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    }
    return importedCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: {
    profileId?: string;
    type: TransactionType;
    description: string;
    amountCents: number;
    date: string;
    categoryId: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    cardId: string;
    cardClosingDay?: number;
    invoiceMonthOverride?: string;
    status: TransactionStatus;
    notes: string;
  }
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  const isCard = input.paymentMethod === 'card' && input.type === 'expense';
  const validInvoiceOverride =
    typeof input.invoiceMonthOverride === 'string' && /^\d{4}-\d{2}$/.test(input.invoiceMonthOverride)
      ? input.invoiceMonthOverride
      : '';
  const invoiceMonth = isCard
    ? validInvoiceOverride || computeInvoiceMonth(input.date, input.cardClosingDay ?? 10)
    : '';
  try {
    const payload: Record<string, unknown> = {
      type: input.type,
      description: clampStr(input.description, 120),
      amountCents: clampInt(input.amountCents, 1, MAX_SAFE_CENTS),
      date: input.date,
      categoryId: input.categoryId,
      paymentMethod: isCard ? 'card' : 'account',
      accountId: isCard ? '' : input.accountId,
      cardId: isCard ? input.cardId : '',
      invoiceMonth,
      status: input.status,
      notes: clampStr(input.notes ?? '', 300),
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'transactions', transactionId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleTransactionStatus(
  userId: string,
  transactionId: string,
  status: TransactionStatus
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'transactions', transactionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(
  userId: string,
  transactionId: string
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transactions', transactionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteInstallmentGroup(
  userId: string,
  transactionIds: string[]
): Promise<void> {
  const path = `users/${userId}/transactions`;
  try {
    const batch = writeBatch(db);
    for (const id of transactionIds) {
      batch.delete(doc(db, 'users', userId, 'transactions', id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Transfers ---
export async function createTransfer(
  userId: string,
  input: {
    profileId?: string;
    fromAccountId: string;
    toAccountId: string;
    amountCents: number;
    date: string;
    description: string;
  }
): Promise<string> {
  const id = newId('trf');
  const path = `users/${userId}/transfers/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'transfers', id), {
      userId,
      profileId: safeProfileId(input.profileId),
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amountCents: clampInt(input.amountCents, 1, MAX_SAFE_CENTS),
      date: input.date,
      description: clampStr(input.description || 'Transferência entre contas', 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTransfer(
  userId: string,
  transferId: string,
  input: {
    profileId?: string;
    fromAccountId: string;
    toAccountId: string;
    amountCents: number;
    date: string;
    description: string;
  }
): Promise<void> {
  const path = `users/${userId}/transfers/${transferId}`;
  try {
    const payload: Record<string, unknown> = {
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amountCents: clampInt(input.amountCents, 1, MAX_SAFE_CENTS),
      date: input.date,
      description: clampStr(input.description || 'Transferência entre contas', 120),
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'transfers', transferId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTransfer(userId: string, transferId: string): Promise<void> {
  const path = `users/${userId}/transfers/${transferId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transfers', transferId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Credit Card Invoice Payments & Management ---
export async function payCardInvoice(
  userId: string,
  invoice: CardInvoiceSummary,
  accountId: string,
  paidDate: string
): Promise<void> {
  const paymentId = `${invoice.cardId}__${invoice.invoiceMonth}`;
  const path = `users/${userId}/invoicePayments/${paymentId}`;
  try {
    const unpaidTxs = invoice.transactions.filter((tx) => tx.status !== 'paid');
    const firstBatch = writeBatch(db);
    firstBatch.set(doc(db, 'users', userId, 'invoicePayments', paymentId), {
      userId,
      cardId: invoice.cardId,
      accountId,
      invoiceMonth: invoice.invoiceMonth,
      amountCents: clampInt(Math.max(1, invoice.totalCents), 1, MAX_SAFE_CENTS),
      paidDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const tx of unpaidTxs.slice(0, 390)) {
      firstBatch.update(doc(db, 'users', userId, 'transactions', tx.id), {
        status: 'paid',
        updatedAt: serverTimestamp(),
      });
    }
    await firstBatch.commit();

    for (let i = 390; i < unpaidTxs.length; i += 400) {
      const batch = writeBatch(db);
      for (const tx of unpaidTxs.slice(i, i + 400)) {
        batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
          status: 'paid',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function revertInvoicePayment(
  userId: string,
  invoice: CardInvoiceSummary
): Promise<void> {
  if (!invoice.payment) return;
  const path = `users/${userId}/invoicePayments/${invoice.payment.id}`;
  try {
    const paidTxs = invoice.transactions.filter((tx) => tx.status === 'paid');
    const firstBatch = writeBatch(db);
    firstBatch.delete(doc(db, 'users', userId, 'invoicePayments', invoice.payment.id));
    for (const tx of paidTxs.slice(0, 390)) {
      firstBatch.update(doc(db, 'users', userId, 'transactions', tx.id), {
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    }
    await firstBatch.commit();

    for (let i = 390; i < paidTxs.length; i += 400) {
      const batch = writeBatch(db);
      for (const tx of paidTxs.slice(i, i + 400)) {
        batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncPaidInvoicePayment(
  userId: string,
  payment: InvoicePayment,
  newAmountCents: number
): Promise<void> {
  const paymentRef = doc(db, 'users', userId, 'invoicePayments', payment.id);
  const path = `users/${userId}/invoicePayments/${payment.id}`;
  try {
    // invoicePayments documents forbid update in firestore.rules, so delete then recreate
    await deleteDoc(paymentRef);
    if (newAmountCents > 0) {
      await setDoc(paymentRef, {
        userId,
        cardId: payment.cardId,
        accountId: payment.accountId,
        invoiceMonth: payment.invoiceMonth,
        amountCents: clampInt(newAmountCents, 1, MAX_SAFE_CENTS),
        paidDate: payment.paidDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateCardInvoice(
  userId: string,
  invoice: CardInvoiceSummary,
  input: {
    targetCardId: string;
    targetProfileId: string;
    targetInvoiceMonth: string;
    paymentAccountId?: string;
    paymentDate?: string;
    targetExistingUnpaidCents?: number;
    targetExistingUnpaidTxIds?: string[];
  }
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(input.targetInvoiceMonth)) {
    throw new Error('Mês da fatura inválido.');
  }
  if (!input.targetCardId) {
    throw new Error('Selecione um cartão de crédito válido.');
  }

  const path = `users/${userId}/transactions`;
  const targetProfileId = safeProfileId(input.targetProfileId);
  const movedInvoice =
    input.targetCardId !== invoice.cardId || input.targetInvoiceMonth !== invoice.invoiceMonth;

  try {
    // 1. Update cardId, invoiceMonth, and profileId on all transactions in this invoice
    const txsToUpdate = invoice.transactions.filter(
      (tx) =>
        movedInvoice ||
        tx.profileId !== targetProfileId
    );
    for (let i = 0; i < txsToUpdate.length; i += 400) {
      const batch = writeBatch(db);
      for (const tx of txsToUpdate.slice(i, i + 400)) {
        batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
          profileId: targetProfileId,
          cardId: input.targetCardId,
          invoiceMonth: input.targetInvoiceMonth,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // 2. Keep invoicePayments synchronized if the invoice is paid
    if (invoice.payment) {
      const oldPayment = invoice.payment;
      const oldPaymentRef = doc(db, 'users', userId, 'invoicePayments', oldPayment.id);
      const newPaymentId = `${input.targetCardId}__${input.targetInvoiceMonth}`;
      const newPaymentRef = doc(db, 'users', userId, 'invoicePayments', newPaymentId);
      const nextAccountId = input.paymentAccountId || oldPayment.accountId;
      const nextPaidDate =
        input.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)
          ? input.paymentDate
          : oldPayment.paidDate;

      if (newPaymentId === oldPayment.id) {
        const paymentChanged =
          nextAccountId !== oldPayment.accountId ||
          nextPaidDate !== oldPayment.paidDate ||
          oldPayment.amountCents !== Math.max(1, invoice.totalCents);
        if (paymentChanged) {
          await deleteDoc(oldPaymentRef);
          if (invoice.totalCents > 0) {
            await setDoc(newPaymentRef, {
              userId,
              cardId: input.targetCardId,
              accountId: nextAccountId,
              invoiceMonth: input.targetInvoiceMonth,
              amountCents: clampInt(invoice.totalCents, 1, MAX_SAFE_CENTS),
              paidDate: nextPaidDate,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } else {
        const existingTargetSnap = await getDoc(newPaymentRef);
        await deleteDoc(oldPaymentRef);

        let mergedAmountCents = invoice.totalCents;
        if (existingTargetSnap.exists()) {
          const existingAmount = Number(existingTargetSnap.data().amountCents) || 0;
          mergedAmountCents = existingAmount + invoice.totalCents;
          await deleteDoc(newPaymentRef);
        } else if (input.targetExistingUnpaidCents && input.targetExistingUnpaidCents > 0) {
          mergedAmountCents = invoice.totalCents + input.targetExistingUnpaidCents;
        }

        if (mergedAmountCents > 0) {
          await setDoc(newPaymentRef, {
            userId,
            cardId: input.targetCardId,
            accountId: nextAccountId,
            invoiceMonth: input.targetInvoiceMonth,
            amountCents: clampInt(mergedAmountCents, 1, MAX_SAFE_CENTS),
            paidDate: nextPaidDate,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // If merged into a target invoice with unpaid transactions, mark them paid too
        if (
          !existingTargetSnap.exists() &&
          input.targetExistingUnpaidTxIds &&
          input.targetExistingUnpaidTxIds.length > 0
        ) {
          for (let i = 0; i < input.targetExistingUnpaidTxIds.length; i += 400) {
            const batch = writeBatch(db);
            for (const txId of input.targetExistingUnpaidTxIds.slice(i, i + 400)) {
              batch.update(doc(db, 'users', userId, 'transactions', txId), {
                status: 'paid',
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
        }
      }
    } else if (movedInvoice) {
      // Unpaid invoice moved into an already-paid target invoice -> sync target payment & mark moved txs paid
      const targetPaymentId = `${input.targetCardId}__${input.targetInvoiceMonth}`;
      const targetPaymentRef = doc(db, 'users', userId, 'invoicePayments', targetPaymentId);
      const existingTargetSnap = await getDoc(targetPaymentRef);
      if (existingTargetSnap.exists()) {
        const data = existingTargetSnap.data();
        const existingAmount = Number(data.amountCents) || 0;
        const mergedAmountCents = existingAmount + invoice.totalCents;
        await deleteDoc(targetPaymentRef);
        if (mergedAmountCents > 0) {
          await setDoc(targetPaymentRef, {
            userId,
            cardId: input.targetCardId,
            accountId: String(data.accountId || ''),
            invoiceMonth: input.targetInvoiceMonth,
            amountCents: clampInt(mergedAmountCents, 1, MAX_SAFE_CENTS),
            paidDate: String(data.paidDate || getTodayDateStr()),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (let i = 0; i < invoice.transactions.length; i += 400) {
          const batch = writeBatch(db);
          for (const tx of invoice.transactions.slice(i, i + 400)) {
            if (tx.status !== 'paid') {
              batch.update(doc(db, 'users', userId, 'transactions', tx.id), {
                status: 'paid',
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCardInvoice(
  userId: string,
  invoice: CardInvoiceSummary
): Promise<void> {
  const path = `users/${userId}/transactions`;
  try {
    const refs: DocumentReference[] = invoice.transactions.map((tx) =>
      doc(db, 'users', userId, 'transactions', tx.id)
    );
    if (invoice.payment) {
      refs.push(doc(db, 'users', userId, 'invoicePayments', invoice.payment.id));
    }
    await batchDeleteRefs(refs);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteInvoiceTransaction(
  userId: string,
  invoice: CardInvoiceSummary,
  tx: Transaction
): Promise<void> {
  const path = `users/${userId}/transactions/${tx.id}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transactions', tx.id));
    if (invoice.payment) {
      const remainingTotal = invoice.transactions
        .filter((item) => item.id !== tx.id)
        .reduce((sum, item) => sum + item.amountCents, 0);
      await syncPaidInvoicePayment(userId, invoice.payment, remainingTotal);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Recurrences ---
export async function createRecurrence(
  userId: string,
  input: {
    profileId?: string;
    type: TransactionType;
    description: string;
    amountCents: number;
    categoryId: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    cardId: string;
    cardClosingDay?: number;
    startDate: string; // YYYY-MM-DD
    frequency: RecurrenceFrequency;
  }
): Promise<string> {
  const id = newId('rec');
  const path = `users/${userId}/recurrences/${id}`;
  const isCard = input.paymentMethod === 'card' && input.type === 'expense';
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.startDate)
    ? input.startDate
    : getTodayDateStr();
  const dayOfMonth = clampInt(Number.parseInt(safeDate.slice(8, 10), 10) || 1, 1, 31);
  const baseMonth = safeDate.slice(0, 7);
  const nextFromBase = shiftMonth(baseMonth, 1);
  const today = getTodayDateStr();
  const nextFromToday = shiftMonth(getCurrentMonthKey(), 1);
  const finalTargetMonth = nextFromBase >= nextFromToday ? nextFromBase : nextFromToday;

  const monthsToCreate: string[] = [baseMonth];
  let cursor = baseMonth;
  let guard = 0;
  while (cursor < finalTargetMonth && guard < 12) {
    cursor = shiftMonth(cursor, 1);
    monthsToCreate.push(cursor);
    guard += 1;
  }

  const lastGeneratedMonth = monthsToCreate[monthsToCreate.length - 1];
  const safeDescription = clampStr(input.description, 120);
  const safeAmountCents = clampInt(input.amountCents, 1, MAX_SAFE_CENTS);
  const profileId = safeProfileId(input.profileId);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', userId, 'recurrences', id), {
      userId,
      profileId,
      type: input.type,
      description: safeDescription,
      amountCents: safeAmountCents,
      categoryId: input.categoryId,
      paymentMethod: isCard ? 'card' : 'account',
      accountId: isCard ? '' : input.accountId,
      cardId: isCard ? input.cardId : '',
      dayOfMonth,
      frequency: input.frequency,
      active: true,
      lastGeneratedMonth,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const monthKey of monthsToCreate) {
      const txDate =
        monthKey === baseMonth ? safeDate : buildRecurrenceDateStr(monthKey, dayOfMonth);
      const status = resolveRecurrenceTransactionStatus(txDate, today);
      const invoiceMonth = isCard
        ? computeInvoiceMonth(txDate, input.cardClosingDay ?? 10)
        : '';
      const txId = newId('tx');
      batch.set(doc(db, 'users', userId, 'transactions', txId), {
        userId,
        profileId,
        type: input.type,
        description: safeDescription,
        amountCents: safeAmountCents,
        date: txDate,
        categoryId: input.categoryId,
        paymentMethod: isCard ? 'card' : 'account',
        accountId: isCard ? '' : input.accountId,
        cardId: isCard ? input.cardId : '',
        invoiceMonth,
        status,
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: id,
        notes: 'Gerado automaticamente por recorrência',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecurrence(
  userId: string,
  recurrenceId: string,
  input: {
    profileId?: string;
    type: TransactionType;
    description: string;
    amountCents: number;
    categoryId: string;
    paymentMethod: PaymentMethod;
    accountId: string;
    cardId: string;
    dayOfMonth: number;
    frequency: RecurrenceFrequency;
    active: boolean;
  }
): Promise<void> {
  const path = `users/${userId}/recurrences/${recurrenceId}`;
  const isCard = input.paymentMethod === 'card' && input.type === 'expense';
  try {
    const payload: Record<string, unknown> = {
      type: input.type,
      description: clampStr(input.description, 120),
      amountCents: clampInt(input.amountCents, 1, MAX_SAFE_CENTS),
      categoryId: input.categoryId,
      paymentMethod: isCard ? 'card' : 'account',
      accountId: isCard ? '' : input.accountId,
      cardId: isCard ? input.cardId : '',
      dayOfMonth: clampInt(input.dayOfMonth, 1, 31),
      frequency: input.frequency,
      active: input.active,
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'recurrences', recurrenceId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleRecurrenceActive(
  userId: string,
  recurrenceId: string,
  active: boolean
): Promise<void> {
  const path = `users/${userId}/recurrences/${recurrenceId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'recurrences', recurrenceId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function generateTransactionFromRecurrence(
  userId: string,
  recurrence: Recurrence,
  targetMonth: string,
  cardClosingDay?: number
): Promise<void> {
  const path = `users/${userId}/recurrences/${recurrence.id}`;
  const dateStr = buildRecurrenceDateStr(targetMonth, recurrence.dayOfMonth);
  const status = resolveRecurrenceTransactionStatus(dateStr);
  const isCard = recurrence.paymentMethod === 'card' && recurrence.type === 'expense';
  const invoiceMonth = isCard ? computeInvoiceMonth(dateStr, cardClosingDay ?? 10) : '';
  const profileId = safeProfileId(recurrence.profileId);

  try {
    const batch = writeBatch(db);
    const txId = newId('tx');
    batch.set(doc(db, 'users', userId, 'transactions', txId), {
      userId,
      profileId,
      type: recurrence.type,
      description: recurrence.description,
      amountCents: recurrence.amountCents,
      date: dateStr,
      categoryId: recurrence.categoryId,
      paymentMethod: isCard ? 'card' : 'account',
      accountId: isCard ? '' : recurrence.accountId,
      cardId: isCard ? recurrence.cardId : '',
      invoiceMonth,
      status,
      installmentGroupId: '',
      installmentNumber: 1,
      totalInstallments: 1,
      recurrenceId: recurrence.id,
      notes: 'Gerado automaticamente por recorrência',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (!recurrence.lastGeneratedMonth || targetMonth > recurrence.lastGeneratedMonth) {
      batch.update(doc(db, 'users', userId, 'recurrences', recurrence.id), {
        lastGeneratedMonth: targetMonth,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncRecurrencesThroughNextMonth(
  userId: string,
  recurrences: Recurrence[],
  transactions: Transaction[],
  cards: CreditCard[]
): Promise<number> {
  const today = getTodayDateStr();
  const currentMonth = getCurrentMonthKey();
  const nextMonth = shiftMonth(currentMonth, 1);
  const targetMonths = [currentMonth, nextMonth];
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  const batch = writeBatch(db);
  let createdCount = 0;

  for (const rec of recurrences) {
    if (!rec.active) continue;
    let highestMonth = rec.lastGeneratedMonth;
    let updatedRec = false;

    for (const monthKey of targetMonths) {
      if (rec.lastGeneratedMonth && rec.lastGeneratedMonth >= monthKey) {
        continue;
      }
      const alreadyExists = transactions.some(
        (tx) => tx.recurrenceId === rec.id && tx.date.slice(0, 7) === monthKey
      );
      if (alreadyExists) {
        if (!highestMonth || monthKey > highestMonth) {
          highestMonth = monthKey;
          updatedRec = true;
        }
        continue;
      }

      const txDate = buildRecurrenceDateStr(monthKey, rec.dayOfMonth);
      const status = resolveRecurrenceTransactionStatus(txDate, today);
      const isCard = rec.paymentMethod === 'card' && rec.type === 'expense';
      const closingDay = rec.cardId ? (cardMap.get(rec.cardId)?.closingDay ?? 10) : 10;
      const invoiceMonth = isCard ? computeInvoiceMonth(txDate, closingDay) : '';

      const txId = newId('tx');
      batch.set(doc(db, 'users', userId, 'transactions', txId), {
        userId,
        profileId: safeProfileId(rec.profileId),
        type: rec.type,
        description: rec.description,
        amountCents: rec.amountCents,
        date: txDate,
        categoryId: rec.categoryId,
        paymentMethod: isCard ? 'card' : 'account',
        accountId: isCard ? '' : rec.accountId,
        cardId: isCard ? rec.cardId : '',
        invoiceMonth,
        status,
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: rec.id,
        notes: 'Gerado automaticamente por recorrência',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      createdCount += 1;
      if (!highestMonth || monthKey > highestMonth) {
        highestMonth = monthKey;
        updatedRec = true;
      }
    }

    if (updatedRec && highestMonth) {
      batch.update(doc(db, 'users', userId, 'recurrences', rec.id), {
        lastGeneratedMonth: highestMonth,
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (createdCount === 0) return 0;

  try {
    await batch.commit();
    return createdCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/recurrences`);
  }
}

export async function deleteRecurrence(userId: string, recurrenceId: string): Promise<void> {
  const path = `users/${userId}/recurrences/${recurrenceId}`;
  try {
    const txSnap = await getDocs(
      query(collection(db, 'users', userId, 'transactions'), where('userId', '==', userId))
    );

    const refsToDelete: DocumentReference[] = [];
    for (const d of txSnap.docs) {
      if (d.data().recurrenceId === recurrenceId) {
        refsToDelete.push(d.ref);
      }
    }
    refsToDelete.push(doc(db, 'users', userId, 'recurrences', recurrenceId));
    await batchDeleteRefs(refsToDelete);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cleanupOrphanedRecords(
  userId: string,
  orphanIds: {
    transactionIds: string[];
    transferIds: string[];
    invoicePaymentIds: string[];
    recurrenceIds: string[];
  }
): Promise<void> {
  const refsToDelete: DocumentReference[] = [
    ...orphanIds.transactionIds.map((id) => doc(db, 'users', userId, 'transactions', id)),
    ...orphanIds.transferIds.map((id) => doc(db, 'users', userId, 'transfers', id)),
    ...orphanIds.invoicePaymentIds.map((id) => doc(db, 'users', userId, 'invoicePayments', id)),
    ...orphanIds.recurrenceIds.map((id) => doc(db, 'users', userId, 'recurrences', id)),
  ];

  if (refsToDelete.length === 0) return;

  try {
    await batchDeleteRefs(refsToDelete);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
  }
}

// --- Budgets ---
export async function upsertBudget(
  userId: string,
  input: { id?: string; profileId?: string; categoryId: string; month: string; limitCents: number }
): Promise<string> {
  const profileId = safeProfileId(input.profileId);
  const id =
    input.id ||
    (profileId === DEFAULT_PERSONAL_PROFILE_ID
      ? `${input.categoryId}_${input.month}`
      : `${profileId}_${input.categoryId}_${input.month}`);
  const path = `users/${userId}/budgets/${id}`;
  try {
    if (input.id) {
      const payload: Record<string, unknown> = {
        categoryId: input.categoryId,
        month: input.month,
        limitCents: clampInt(input.limitCents, 1, MAX_SAFE_CENTS),
        updatedAt: serverTimestamp(),
      };
      if (input.profileId) {
        payload.profileId = profileId;
      }
      await updateDoc(doc(db, 'users', userId, 'budgets', id), payload);
    } else {
      const existingSnap = await getDoc(doc(db, 'users', userId, 'budgets', id));
      if (existingSnap.exists()) {
        await updateDoc(doc(db, 'users', userId, 'budgets', id), {
          limitCents: clampInt(input.limitCents, 1, MAX_SAFE_CENTS),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', userId, 'budgets', id), {
          userId,
          profileId,
          categoryId: input.categoryId,
          month: input.month,
          limitCents: clampInt(input.limitCents, 1, MAX_SAFE_CENTS),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBudget(userId: string, budgetId: string): Promise<void> {
  const path = `users/${userId}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'budgets', budgetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Goals ---
export async function createGoal(
  userId: string,
  input: {
    profileId?: string;
    name: string;
    targetCents: number;
    currentCents: number;
    targetDate: string;
    color: string;
  }
): Promise<string> {
  const id = newId('goal');
  const path = `users/${userId}/goals/${id}`;
  const targetCents = clampInt(input.targetCents, 1, MAX_SAFE_CENTS);
  const currentCents = clampInt(input.currentCents, 0, MAX_SAFE_CENTS);
  try {
    await setDoc(doc(db, 'users', userId, 'goals', id), {
      userId,
      profileId: safeProfileId(input.profileId),
      name: clampStr(input.name, 80),
      targetCents,
      currentCents,
      targetDate: input.targetDate,
      color: safeColor(input.color),
      status: currentCents >= targetCents ? 'completed' : 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateGoalDetails(
  userId: string,
  goal: Goal,
  input: {
    profileId?: string;
    name: string;
    targetCents: number;
    targetDate: string;
    color: string;
  }
): Promise<void> {
  const path = `users/${userId}/goals/${goal.id}`;
  const targetCents = clampInt(input.targetCents, 1, MAX_SAFE_CENTS);
  try {
    if (goal.status === 'completed') {
      await updateDoc(doc(db, 'users', userId, 'goals', goal.id), {
        targetCents,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        name: clampStr(input.name, 80),
        targetCents,
        targetDate: input.targetDate,
        color: safeColor(input.color),
        status: goal.currentCents >= targetCents ? 'completed' : 'active',
        updatedAt: serverTimestamp(),
      };
      if (input.profileId) {
        payload.profileId = safeProfileId(input.profileId);
      }
      await updateDoc(doc(db, 'users', userId, 'goals', goal.id), payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adjustGoalProgress(
  userId: string,
  goal: Goal,
  deltaCents: number
): Promise<void> {
  const path = `users/${userId}/goals/${goal.id}`;
  const nextCurrent = clampInt(goal.currentCents + deltaCents, 0, MAX_SAFE_CENTS);
  const nextStatus = nextCurrent >= goal.targetCents ? 'completed' : 'active';
  try {
    if (goal.status === 'completed') {
      await updateDoc(doc(db, 'users', userId, 'goals', goal.id), {
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(doc(db, 'users', userId, 'goals', goal.id), {
      currentCents: nextCurrent,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  const path = `users/${userId}/goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'goals', goalId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Debts ---
export async function createDebt(
  userId: string,
  input: {
    profileId?: string;
    name: string;
    creditor: string;
    totalCents: number;
    remainingCents: number;
    monthlyPaymentCents: number;
    interestRatePercent: number;
    dueDay: number;
  }
): Promise<string> {
  const id = newId('debt');
  const path = `users/${userId}/debts/${id}`;
  const totalCents = clampInt(input.totalCents, 1, MAX_SAFE_CENTS);
  const remainingCents = clampInt(input.remainingCents, 0, MAX_SAFE_CENTS);
  try {
    await setDoc(doc(db, 'users', userId, 'debts', id), {
      userId,
      profileId: safeProfileId(input.profileId),
      name: clampStr(input.name, 80),
      creditor: clampStr(input.creditor, 60),
      totalCents,
      remainingCents,
      monthlyPaymentCents: clampInt(input.monthlyPaymentCents, 0, MAX_SAFE_CENTS),
      interestRatePercent: Math.max(0, Math.min(100, Number(input.interestRatePercent) || 0)),
      dueDay: clampInt(input.dueDay, 1, 28),
      status: remainingCents === 0 ? 'paid' : 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDebt(
  userId: string,
  debt: Debt,
  input: {
    profileId?: string;
    name: string;
    creditor: string;
    totalCents: number;
    remainingCents: number;
    monthlyPaymentCents: number;
    interestRatePercent: number;
    dueDay: number;
  }
): Promise<void> {
  const path = `users/${userId}/debts/${debt.id}`;
  const remainingCents = clampInt(input.remainingCents, 0, MAX_SAFE_CENTS);
  try {
    if (debt.status === 'paid') {
      await updateDoc(doc(db, 'users', userId, 'debts', debt.id), {
        status: 'active',
        remainingCents: Math.max(1, remainingCents),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    const payload: Record<string, unknown> = {
      name: clampStr(input.name, 80),
      creditor: clampStr(input.creditor, 60),
      totalCents: clampInt(input.totalCents, 1, MAX_SAFE_CENTS),
      remainingCents,
      monthlyPaymentCents: clampInt(input.monthlyPaymentCents, 0, MAX_SAFE_CENTS),
      interestRatePercent: Math.max(0, Math.min(100, Number(input.interestRatePercent) || 0)),
      dueDay: clampInt(input.dueDay, 1, 28),
      status: remainingCents === 0 ? 'paid' : 'active',
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'debts', debt.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function registerDebtPayment(
  userId: string,
  debt: Debt,
  paymentCents: number,
  options?: {
    createTransaction: boolean;
    accountId: string;
    categoryId: string;
    date: string;
  }
): Promise<void> {
  const path = `users/${userId}/debts/${debt.id}`;
  const safePay = clampInt(paymentCents, 1, MAX_SAFE_CENTS);
  const nextRemaining = Math.max(0, debt.remainingCents - safePay);
  const nextStatus = nextRemaining === 0 ? 'paid' : 'active';

  try {
    const batch = writeBatch(db);
    if (debt.status === 'paid') {
      batch.update(doc(db, 'users', userId, 'debts', debt.id), {
        status: 'active',
        remainingCents: debt.remainingCents,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'users', userId, 'debts', debt.id), {
        remainingCents: nextRemaining,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }

    if (options?.createTransaction && options.accountId && options.categoryId) {
      const txId = newId('tx');
      batch.set(doc(db, 'users', userId, 'transactions', txId), {
        userId,
        profileId: safeProfileId(debt.profileId),
        type: 'expense',
        description: clampStr(`Amortização: ${debt.name}`, 120),
        amountCents: safePay,
        date: options.date,
        categoryId: options.categoryId,
        paymentMethod: 'account',
        accountId: options.accountId,
        cardId: '',
        invoiceMonth: '',
        status: 'paid',
        installmentGroupId: '',
        installmentNumber: 1,
        totalInstallments: 1,
        recurrenceId: '',
        notes: clampStr(`Pagamento para ${debt.creditor}`, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteDebt(userId: string, debtId: string): Promise<void> {
  const path = `users/${userId}/debts/${debtId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'debts', debtId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Net Worth Assets ---
export async function createAsset(
  userId: string,
  input: {
    profileId?: string;
    name: string;
    category: AssetCategory;
    valueCents: number;
    liquidity: AssetLiquidity;
    notes: string;
  }
): Promise<string> {
  const id = newId('ast');
  const path = `users/${userId}/assets/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'assets', id), {
      userId,
      profileId: safeProfileId(input.profileId),
      name: clampStr(input.name, 80),
      category: input.category,
      valueCents: clampInt(input.valueCents, 0, MAX_SAFE_CENTS),
      liquidity: input.liquidity,
      notes: clampStr(input.notes, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAsset(
  userId: string,
  assetId: string,
  input: {
    profileId?: string;
    name: string;
    category: AssetCategory;
    valueCents: number;
    liquidity: AssetLiquidity;
    notes: string;
  }
): Promise<void> {
  const path = `users/${userId}/assets/${assetId}`;
  try {
    const payload: Record<string, unknown> = {
      name: clampStr(input.name, 80),
      category: input.category,
      valueCents: clampInt(input.valueCents, 0, MAX_SAFE_CENTS),
      liquidity: input.liquidity,
      notes: clampStr(input.notes, 240),
      updatedAt: serverTimestamp(),
    };
    if (input.profileId) {
      payload.profileId = safeProfileId(input.profileId);
    }
    await updateDoc(doc(db, 'users', userId, 'assets', assetId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAsset(userId: string, assetId: string): Promise<void> {
  const path = `users/${userId}/assets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'assets', assetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Wipe User Workspace Data ---
const SUBCOLLECTIONS = [
  'transactions',
  'transfers',
  'invoicePayments',
  'recurrences',
  'budgets',
  'goals',
  'debts',
  'assets',
  'cards',
  'accounts',
  'categories',
  'profiles',
] as const;

async function purgeUserSubcollections(userId: string): Promise<void> {
  for (const sub of SUBCOLLECTIONS) {
    const snap = await getDocs(
      query(collection(db, 'users', userId, sub), where('userId', '==', userId))
    );
    if (snap.empty) continue;
    // Delete in chunks of 400 to respect Firestore 500-op batch limit
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  }
}

export async function resetUserWorkspace(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    await purgeUserSubcollections(userId);
    await updateDoc(doc(db, 'users', userId), {
      seededDefaults: false,
      updatedAt: serverTimestamp(),
    });
    await ensureUserWorkspace(userId, 'Minha Conta', 'light');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserWorkspaceData(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    await purgeUserSubcollections(userId);
    await deleteDoc(doc(db, 'users', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
