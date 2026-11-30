import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  computeAccountBalanceCents,
  computeAccountMovementsDeltaCents,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLToCents,
  resolveEntityProfileId,
} from '../lib/financeMath';
import {
  type ImportedTransactionCandidate,
  parseStatementFile,
  parseStatementText,
  type RedactionSummary,
  type StatementImportMode,
  suggestCategoryId,
} from '../lib/statementImporter';
import { importTransactionsBatch } from '../services/firestoreService';
import type { TransactionStatus, TransactionType } from '../types/finance';
import type { NavSection } from '../components/AppShell';

interface ImportPageProps {
  onNavigate?: (section: NavSection) => void;
}

export function ImportPage({ onNavigate }: ImportPageProps) {
  const { user } = useAuth();
  const {
    profiles,
    defaultWriteProfileId,
    allAccounts,
    allCards,
    allTransactions,
    allTransfers,
    allInvoicePayments,
    categories,
  } = useFinanceData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reconciledAccountRef = useRef<string>('');

  const [mode, setMode] = useState<StatementImportMode>('bank_statement');
  const [selectedProfileId, setSelectedProfileId] = useState<string>(defaultWriteProfileId);
  const [accountId, setAccountId] = useState('');
  const [cardId, setCardId] = useState('');
  const [fallbackAccountId, setFallbackAccountId] = useState('');
  const [holderNameToStrip, setHolderNameToStrip] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [detectedFormat, setDetectedFormat] = useState<string | null>(null);
  const [redaction, setRedaction] = useState<RedactionSummary | null>(null);
  const [ignoredBalanceLines, setIgnoredBalanceLines] = useState<number>(0);
  const [detectedClosingBalanceCents, setDetectedClosingBalanceCents] = useState<number | null>(
    null
  );
  const [balanceSyncMode, setBalanceSyncMode] = useState<'keep_target_balance' | 'add_to_balance'>(
    'add_to_balance'
  );
  const [targetRealBalanceText, setTargetRealBalanceText] = useState('0,00');
  const [candidates, setCandidates] = useState<ImportedTransactionCandidate[]>([]);
  const [importedResultCount, setImportedResultCount] = useState<number | null>(null);
  const [importedBalanceNote, setImportedBalanceNote] = useState<string | null>(null);

  // Sync default profile when workspace scope changes and user hasn't picked rows yet
  useEffect(() => {
    if (candidates.length === 0) {
      setSelectedProfileId(defaultWriteProfileId);
    }
  }, [defaultWriteProfileId, candidates.length]);

  const profileAccounts = useMemo(
    () =>
      allAccounts.filter(
        (a) => !a.archived && resolveEntityProfileId(a.profileId, profiles) === selectedProfileId
      ),
    [allAccounts, profiles, selectedProfileId]
  );

  const profileCards = useMemo(
    () =>
      allCards.filter(
        (c) => !c.archived && resolveEntityProfileId(c.profileId, profiles) === selectedProfileId
      ),
    [allCards, profiles, selectedProfileId]
  );

  useEffect(() => {
    if (profileAccounts.length > 0) {
      if (!profileAccounts.some((a) => a.id === accountId)) {
        setAccountId(profileAccounts[0].id);
      }
      if (!profileAccounts.some((a) => a.id === fallbackAccountId)) {
        setFallbackAccountId(profileAccounts[0].id);
      }
    } else {
      setAccountId('');
      setFallbackAccountId('');
    }
  }, [profileAccounts, accountId, fallbackAccountId]);

  useEffect(() => {
    if (profileCards.length > 0) {
      if (!profileCards.some((c) => c.id === cardId)) {
        setCardId(profileCards[0].id);
      }
    } else {
      setCardId('');
    }
  }, [profileCards, cardId]);

  const applySmartReconciliationDefaults = (
    targetAccId: string,
    closingCents: number | null
  ) => {
    reconciledAccountRef.current = targetAccId;
    const acc = allAccounts.find((a) => a.id === targetAccId);
    if (!acc) {
      setBalanceSyncMode('add_to_balance');
      setTargetRealBalanceText(closingCents !== null ? formatCentsToInput(closingCents) : '0,00');
      return;
    }
    const accCurrentBalance = computeAccountBalanceCents(
      acc,
      allTransactions,
      allTransfers,
      allInvoicePayments
    );
    const hasPriorMovements =
      allTransactions.some((t) => t.paymentMethod === 'account' && t.accountId === acc.id) ||
      allTransfers.some((tr) => tr.fromAccountId === acc.id || tr.toAccountId === acc.id) ||
      allInvoicePayments.some((p) => p.accountId === acc.id);

    if (!hasPriorMovements && accCurrentBalance !== 0) {
      setBalanceSyncMode('keep_target_balance');
      setTargetRealBalanceText(formatCentsToInput(accCurrentBalance));
    } else if (!hasPriorMovements && closingCents !== null) {
      setBalanceSyncMode('keep_target_balance');
      setTargetRealBalanceText(formatCentsToInput(closingCents));
    } else {
      setBalanceSyncMode('add_to_balance');
      setTargetRealBalanceText(formatCentsToInput(closingCents ?? accCurrentBalance));
    }
  };

  useEffect(() => {
    if (
      mode === 'bank_statement' &&
      candidates.length > 0 &&
      accountId &&
      reconciledAccountRef.current !== accountId
    ) {
      applySmartReconciliationDefaults(accountId, detectedClosingBalanceCents);
    }
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    setSelectedFile(file);
    setError(null);
    setImportedResultCount(null);
    setImportedBalanceNote(null);
    if (!file) return;

    await runFileParse(file);
  };

  const runFileParse = async (file: File, overrideMode?: StatementImportMode) => {
    const activeMode = overrideMode ?? mode;
    setParsing(true);
    setError(null);
    setWarnings([]);
    setImportedResultCount(null);
    setImportedBalanceNote(null);
    try {
      const result = await parseStatementFile(file, {
        mode: activeMode,
        categories,
        holderNameToStrip,
        existingTransactions: allTransactions,
      });
      const closing =
        typeof result.detectedClosingBalanceCents === 'number'
          ? result.detectedClosingBalanceCents
          : null;
      setDetectedFormat(result.detectedFormat);
      setRedaction(result.redaction);
      setIgnoredBalanceLines(result.ignoredBalanceLineCount);
      setDetectedClosingBalanceCents(closing);
      setWarnings(result.warnings);
      setCandidates(result.items);
      applySmartReconciliationDefaults(accountId, closing);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler este arquivo. Tente CSV, OFX ou cole as linhas do extrato.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleModeChange = (nextMode: StatementImportMode) => {
    setMode(nextMode);
    if (selectedFile) {
      void runFileParse(selectedFile, nextMode);
    }
  };

  const handleParseText = () => {
    if (!pastedText.trim()) {
      setError('Selecione um arquivo ou cole as linhas do extrato/fatura para analisar.');
      return;
    }
    setError(null);
    setWarnings([]);
    setImportedResultCount(null);
    setImportedBalanceNote(null);

    const result = parseStatementText(pastedText, {
      mode,
      categories,
      holderNameToStrip,
      existingTransactions: allTransactions,
    });
    const closing =
      typeof result.detectedClosingBalanceCents === 'number'
        ? result.detectedClosingBalanceCents
        : null;
    setDetectedFormat(result.detectedFormat);
    setRedaction(result.redaction);
    setIgnoredBalanceLines(result.ignoredBalanceLineCount);
    setDetectedClosingBalanceCents(closing);
    setWarnings(result.warnings);
    setCandidates(result.items);
    applySmartReconciliationDefaults(accountId, closing);
    // Clear raw pasted text immediately after sanitizing into candidate rows
    setPastedText('');
  };

  const handleClear = () => {
    reconciledAccountRef.current = '';
    setSelectedFile(null);
    setPastedText('');
    setCandidates([]);
    setRedaction(null);
    setIgnoredBalanceLines(0);
    setDetectedClosingBalanceCents(null);
    setWarnings([]);
    setDetectedFormat(null);
    setError(null);
    setImportedResultCount(null);
    setImportedBalanceNote(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const toggleRow = (tempId: string) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const updateRow = (tempId: string, patch: Partial<ImportedTransactionCandidate>) => {
    setCandidates((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item;
        const next = { ...item, ...patch };
        if (patch.type && patch.type !== item.type) {
          next.categoryId = suggestCategoryId(next.description, patch.type, categories);
        }
        return next;
      })
    );
  };

  const selectAll = () => {
    setCandidates((prev) => prev.map((item) => ({ ...item, selected: true })));
  };

  const unselectAll = () => {
    setCandidates((prev) => prev.map((item) => ({ ...item, selected: false })));
  };

  const unselectDuplicates = () => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.isPossibleDuplicate ? { ...item, selected: false } : item
      )
    );
  };

  const selectedItems = useMemo(
    () => candidates.filter((item) => item.selected && item.amountCents > 0),
    [candidates]
  );

  const allSelected = candidates.length > 0 && candidates.every((c) => c.selected);

  const selectedTotals = useMemo(() => {
    let incomeCount = 0;
    let incomeCents = 0;
    let paidIncomeCount = 0;
    let paidIncomeCents = 0;
    let pendingIncomeCount = 0;
    let pendingIncomeCents = 0;
    let expenseCount = 0;
    let expenseCents = 0;
    for (const item of selectedItems) {
      if (item.type === 'income') {
        incomeCount += 1;
        incomeCents += item.amountCents;
        if (item.status === 'pending') {
          pendingIncomeCount += 1;
          pendingIncomeCents += item.amountCents;
        } else {
          paidIncomeCount += 1;
          paidIncomeCents += item.amountCents;
        }
      } else {
        expenseCount += 1;
        expenseCents += item.amountCents;
      }
    }
    return {
      incomeCount,
      incomeCents,
      paidIncomeCount,
      paidIncomeCents,
      pendingIncomeCount,
      pendingIncomeCents,
      expenseCount,
      expenseCents,
      netCents: incomeCents - expenseCents,
    };
  }, [selectedItems]);

  const hasSelectedCreditIncome =
    mode === 'credit_card' && selectedItems.some((item) => item.type === 'income');

  const selectedBankAccount = useMemo(
    () => (mode === 'bank_statement' ? allAccounts.find((a) => a.id === accountId) ?? null : null),
    [mode, allAccounts, accountId]
  );

  const accountHasPriorMovements = useMemo(() => {
    if (!selectedBankAccount) return false;
    return (
      allTransactions.some(
        (t) => t.paymentMethod === 'account' && t.accountId === selectedBankAccount.id
      ) ||
      allTransfers.some(
        (tr) =>
          tr.fromAccountId === selectedBankAccount.id ||
          tr.toAccountId === selectedBankAccount.id
      ) ||
      allInvoicePayments.some((p) => p.accountId === selectedBankAccount.id)
    );
  }, [selectedBankAccount, allTransactions, allTransfers, allInvoicePayments]);

  const currentAccountBalanceCents = useMemo(() => {
    if (!selectedBankAccount) return 0;
    return computeAccountBalanceCents(
      selectedBankAccount,
      allTransactions,
      allTransfers,
      allInvoicePayments
    );
  }, [selectedBankAccount, allTransactions, allTransfers, allInvoicePayments]);

  const existingMovementsDeltaCents = useMemo(() => {
    if (!selectedBankAccount) return 0;
    return computeAccountMovementsDeltaCents(
      selectedBankAccount.id,
      allTransactions,
      allTransfers,
      allInvoicePayments
    );
  }, [selectedBankAccount, allTransactions, allTransfers, allInvoicePayments]);

  const importedPaidDeltaCents = useMemo(() => {
    let delta = 0;
    for (const item of selectedItems) {
      if (item.status !== 'paid') continue;
      delta += item.type === 'income' ? item.amountCents : -item.amountCents;
    }
    return delta;
  }, [selectedItems]);

  const parsedTargetRealBalanceCents = useMemo(
    () => parseBRLToCents(targetRealBalanceText),
    [targetRealBalanceText]
  );

  const reconciledInitialBalanceCents = useMemo(
    () => parsedTargetRealBalanceCents - (existingMovementsDeltaCents + importedPaidDeltaCents),
    [parsedTargetRealBalanceCents, existingMovementsDeltaCents, importedPaidDeltaCents]
  );

  const handleImportSelected = async () => {
    if (!user || selectedItems.length === 0) return;
    setError(null);

    if (mode === 'bank_statement' && !accountId) {
      setError('Cadastre ou selecione uma conta financeira no perfil escolhido antes de importar.');
      return;
    }
    if (mode === 'credit_card' && !cardId) {
      setError('Cadastre ou selecione um cartão de crédito no perfil escolhido antes de importar.');
      return;
    }
    if (hasSelectedCreditIncome && !fallbackAccountId) {
      setError(
        'Você marcou linhas de crédito/estorno (Receita) em uma fatura. Selecione uma conta de destino para esses créditos ou desmarque-os.'
      );
      return;
    }

    const chosenCard = allCards.find((c) => c.id === cardId);
    const shouldReconcileBankBalance =
      mode === 'bank_statement' &&
      Boolean(selectedBankAccount) &&
      balanceSyncMode === 'keep_target_balance';
    const balanceNote =
      mode === 'bank_statement' && selectedBankAccount
        ? shouldReconcileBankBalance
          ? `Saldo da conta "${selectedBankAccount.name}" conciliado em ${formatCentsToBRL(parsedTargetRealBalanceCents)}.`
          : `Saldo previsto da conta "${selectedBankAccount.name}": ${formatCentsToBRL(
              currentAccountBalanceCents + importedPaidDeltaCents
            )}.`
        : null;

    setImporting(true);
    try {
      const count = await importTransactionsBatch(
        user.uid,
        selectedItems.map((item) => {
          const isCardExpense = mode === 'credit_card' && item.type === 'expense';
          return {
            profileId: selectedProfileId,
            type: item.type,
            description: item.description,
            amountCents: item.amountCents,
            date: item.date,
            categoryId: item.categoryId,
            paymentMethod: isCardExpense ? 'card' : 'account',
            accountId: isCardExpense
              ? ''
              : mode === 'credit_card'
                ? fallbackAccountId
                : accountId,
            cardId: isCardExpense ? cardId : '',
            cardClosingDay: chosenCard?.closingDay ?? 10,
            status: isCardExpense ? 'pending' : item.status,
            notes: item.notes,
          };
        }),
        shouldReconcileBankBalance && selectedBankAccount
          ? [
              {
                accountId: selectedBankAccount.id,
                initialBalanceCents: reconciledInitialBalanceCents,
              },
            ]
          : undefined
      );

      handleClear();
      setImportedResultCount(count);
      setImportedBalanceNote(balanceNote);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gravar lançamentos importados.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="gf-stack-gap gf-page-enter">
      {/* Privacy Guarantee Banner */}
      <div className="gf-card gf-card-pad flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-lg gf-bg-success-soft gf-text-success flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-semibold gf-text">
            Importação Segura com Remoção Automática de Dados Sensíveis
          </h2>
          <p className="text-xs gf-text-muted leading-relaxed">
            Seu arquivo é lido exclusivamente no navegador. O sistema extrai apenas movimentações reais (dinheiro que entrou, saiu ou compras/pagamentos de fatura), ignora linhas de saldo como <strong className="gf-text">&quot;Saldo do dia&quot;</strong> e corta <strong className="gf-text">nome completo, CPF, CNPJ, RG, agência, conta, número de cartão, CVV, endereço, CEP, telefone e e-mail</strong>. O arquivo original nunca é salvo.
          </p>
        </div>
      </div>

      {importedResultCount !== null && (
        <div className="gf-card gf-card-pad gf-bg-success-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 gf-text-success shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold gf-text">
                {importedResultCount}{' '}
                {importedResultCount === 1
                  ? 'lançamento importado com sucesso!'
                  : 'lançamentos importados com sucesso!'}
              </p>
              <p className="text-xs gf-text-muted mt-0.5">
                Somente os itens selecionados e já limpos de dados sensíveis foram gravados na sua conta.
                {importedBalanceNote ? ` ${importedBalanceNote}` : ''}
              </p>
            </div>
          </div>
          {onNavigate && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(mode === 'credit_card' ? 'invoices' : 'transactions')}
                className="gf-btn-primary px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
              >
                {mode === 'credit_card' ? 'Ver Faturas' : 'Ver Lançamentos'}
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl gf-bg-danger-soft border gf-border-base text-xs gf-text-danger">
          {error}
        </div>
      )}

      {/* Step 1: Configuration & Upload */}
      <div className="gf-card gf-card-pad space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium gf-text-muted mb-1.5">
              Tipo de Documento
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 gf-segmented">
              <button
                type="button"
                onClick={() => handleModeChange('bank_statement')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold transition-colors ${
                  mode === 'bank_statement'
                    ? 'gf-segmented-active gf-text-primary'
                    : 'gf-text-muted'
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                Extrato Bancário
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('credit_card')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold transition-colors ${
                  mode === 'credit_card'
                    ? 'gf-segmented-active gf-text-primary'
                    : 'gf-text-muted'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Fatura de Cartão
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium gf-text-muted mb-1.5">
              Perfil de Destino
            </label>
            <select
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              className="gf-input w-full px-3 py-2 text-sm"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {mode === 'bank_statement' ? (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1.5">
                Conta de Destino
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                disabled={profileAccounts.length === 0}
                className="gf-input w-full px-3 py-2 text-sm disabled:opacity-60"
              >
                {profileAccounts.length === 0 ? (
                  <option value="">Nenhuma conta neste perfil</option>
                ) : (
                  profileAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium gf-text-muted mb-1.5">
                Cartão de Destino
              </label>
              <select
                value={cardId}
                onChange={(e) => setCardId(e.target.value)}
                disabled={profileCards.length === 0}
                className="gf-input w-full px-3 py-2 text-sm disabled:opacity-60"
              >
                {profileCards.length === 0 ? (
                  <option value="">Nenhum cartão neste perfil</option>
                ) : (
                  profileCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.brand})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium gf-text-muted mb-1">
            Nome do titular para cortar e ocultar (opcional)
          </label>
          <input
            type="text"
            maxLength={100}
            value={holderNameToStrip}
            onChange={(e) => setHolderNameToStrip(e.target.value)}
            placeholder="Ex.: se o extrato tiver seu nome completo no meio das descrições, informe aqui para remover tudo automaticamente"
            className="gf-input w-full px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* File Dropzone */}
          <div className="p-5 rounded-xl border-2 border-dashed gf-border-base gf-surface-secondary flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-10 h-10 rounded-lg gf-surface border gf-border-base flex items-center justify-center gf-text-primary">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold gf-text">
                Enviar arquivo de extrato ou fatura
              </p>
              <p className="text-xs gf-text-muted mt-0.5">
                Aceita CSV, OFX, QFX, TXT ou PDF com texto selecionável
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.ofx,.qfx,.txt,.pdf"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={parsing}
                onClick={() => fileInputRef.current?.click()}
                className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                {parsing ? 'Lendo e sanitizando...' : 'Selecionar Arquivo'}
              </button>
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => void runFileParse(selectedFile)}
                  disabled={parsing}
                  className="gf-btn-secondary px-3 py-2 text-xs font-medium whitespace-nowrap"
                >
                  Reprocessar ({selectedFile.name})
                </button>
              )}
            </div>
          </div>

          {/* Paste Text Fallback */}
          <div className="flex flex-col space-y-2">
            <label className="text-xs font-medium gf-text-muted">
              Ou cole as linhas do extrato / fatura aqui
            </label>
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={'Exemplo:\n12/11/2026 Supermercado Central -245,90\n15/11/2026 Salário Mensal +4500,00'}
              className="gf-input flex-1 w-full px-3 py-2 text-xs font-mono"
            />
            <div className="flex items-center justify-end gap-2">
              {(candidates.length > 0 || pastedText || selectedFile) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="gf-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar
                </button>
              )}
              <button
                type="button"
                onClick={handleParseText}
                disabled={parsing || !pastedText.trim()}
                className="gf-btn-primary px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                Processar e Remover Dados Sensíveis
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* PII Sanitization Audit Summary */}
      {redaction && (
        <div className="gf-card gf-card-pad space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 gf-text-success" />
              <h3 className="text-sm font-semibold gf-text">
                Auditoria de Privacidade ({detectedFormat?.toUpperCase() || 'TEXTO'})
              </h3>
            </div>
            <span className="text-xs font-medium gf-text-muted tabular-nums">
              {redaction.totalRemoved} dados sensíveis removidos · {redaction.removedLineCount} cabeçalhos descartados
              {ignoredBalanceLines > 0
                ? ` · ${ignoredBalanceLines} linha(s) de saldo/resumo ignorada(s)`
                : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg gf-surface-secondary border gf-border-base">
              <p className="gf-text-muted">CPF / CNPJ</p>
              <p className="text-base font-bold font-mono tabular-nums gf-text mt-0.5">
                {redaction.cpfCnpjCount}
              </p>
            </div>
            <div className="p-3 rounded-lg gf-surface-secondary border gf-border-base">
              <p className="gf-text-muted">Dados Bancários</p>
              <p className="text-base font-bold font-mono tabular-nums gf-text mt-0.5">
                {redaction.bankDataCount}
              </p>
            </div>
            <div className="p-3 rounded-lg gf-surface-secondary border gf-border-base">
              <p className="gf-text-muted">Cartões / CVV</p>
              <p className="text-base font-bold font-mono tabular-nums gf-text mt-0.5">
                {redaction.cardDataCount}
              </p>
            </div>
            <div className="p-3 rounded-lg gf-surface-secondary border gf-border-base">
              <p className="gf-text-muted">Nomes / Contatos / End.</p>
              <p className="text-base font-bold font-mono tabular-nums gf-text mt-0.5">
                {redaction.personalIdentityCount}
              </p>
            </div>
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="p-4 rounded-xl gf-bg-warning-soft border gf-border-base text-xs gf-text-warning flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1 gf-text">
            {warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Review Table with Checkboxes */}
      {candidates.length > 0 && (
        <div className="gf-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b gf-border-base flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold gf-text">
                Revisar Lançamentos para Subir ({selectedItems.length} de {candidates.length} marcados)
              </h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs gf-text-muted tabular-nums">
                <span>
                  Receitas marcadas ({selectedTotals.incomeCount}):{' '}
                  <strong className="gf-text-success">
                    {formatCentsToBRL(selectedTotals.incomeCents)}
                  </strong>
                </span>
                {selectedTotals.pendingIncomeCount > 0 && (
                  <span>
                    Receitas pendentes ({selectedTotals.pendingIncomeCount}):{' '}
                    <strong className="gf-text-warning">
                      {formatCentsToBRL(selectedTotals.pendingIncomeCents)}
                    </strong>
                  </span>
                )}
                <span>
                  Despesas marcadas ({selectedTotals.expenseCount}):{' '}
                  <strong className="gf-text-danger">
                    {formatCentsToBRL(selectedTotals.expenseCents)}
                  </strong>
                </span>
                <span>
                  Diferença líquida:{' '}
                  <strong
                    className={
                      selectedTotals.netCents >= 0 ? 'gf-text' : 'gf-text-danger'
                    }
                  >
                    {formatCentsToBRL(selectedTotals.netCents)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAll}
                className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium"
              >
                Selecionar todos
              </button>
              <button
                type="button"
                onClick={unselectAll}
                className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium"
              >
                Desmarcar todos
              </button>
              {candidates.some((c) => c.isPossibleDuplicate) && (
                <button
                  type="button"
                  onClick={unselectDuplicates}
                  className="gf-btn-secondary gf-text-warning px-2.5 py-1.5 text-xs font-medium"
                >
                  Desmarcar possíveis duplicados
                </button>
              )}
              <button
                type="button"
                disabled={importing || selectedItems.length === 0}
                onClick={() => void handleImportSelected()}
                className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {importing
                  ? 'Importando...'
                  : `Importar ${selectedItems.length} Selecionado(s)`}
              </button>
            </div>
          </div>

          {mode === 'bank_statement' && selectedBankAccount && (
            <div className="p-4 sm:p-5 border-b gf-border-base gf-surface-secondary space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-semibold gf-text">
                    Conciliação do Saldo da Conta ({selectedBankAccount.name})
                  </h4>
                  <p className="text-xs gf-text-muted mt-0.5">
                    Escolha se o saldo atual já reflete o dinheiro que sobrou hoje na conta ou se o extrato deve ser somado por cima.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-1 gf-segmented shrink-0">
                  <button
                    type="button"
                    onClick={() => setBalanceSyncMode('keep_target_balance')}
                    className={`py-1.5 px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      balanceSyncMode === 'keep_target_balance'
                        ? 'gf-segmented-active gf-text-primary'
                        : 'gf-text-muted'
                    }`}
                  >
                    Manter / Definir saldo real final
                  </button>
                  <button
                    type="button"
                    onClick={() => setBalanceSyncMode('add_to_balance')}
                    className={`py-1.5 px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      balanceSyncMode === 'add_to_balance'
                        ? 'gf-segmented-active gf-text-primary'
                        : 'gf-text-muted'
                    }`}
                  >
                    Somar extrato ao saldo atual
                  </button>
                </div>
              </div>

              {balanceSyncMode === 'keep_target_balance' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                  <div className="lg:col-span-5 space-y-1.5">
                    <label className="block text-xs font-medium gf-text-muted">
                      Saldo real na conta hoje / após este extrato (R$)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={targetRealBalanceText}
                        onChange={(e) => setTargetRealBalanceText(e.target.value)}
                        className="gf-input w-40 px-3 py-1.5 text-sm font-mono tabular-nums"
                      />
                      {detectedClosingBalanceCents !== null &&
                        detectedClosingBalanceCents !== parsedTargetRealBalanceCents && (
                          <button
                            type="button"
                            onClick={() =>
                              setTargetRealBalanceText(
                                formatCentsToInput(detectedClosingBalanceCents)
                              )
                            }
                            className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                          >
                            Usar saldo final do extrato (
                            {formatCentsToBRL(detectedClosingBalanceCents)})
                          </button>
                        )}
                      {currentAccountBalanceCents !== parsedTargetRealBalanceCents && (
                        <button
                          type="button"
                          onClick={() =>
                            setTargetRealBalanceText(formatCentsToInput(currentAccountBalanceCents))
                          }
                          className="gf-btn-secondary px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                        >
                          Manter saldo atual ({formatCentsToBRL(currentAccountBalanceCents)})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg gf-surface border gf-border-base">
                      <p className="gf-text-muted">Saldo atual na conta</p>
                      <p className="font-bold font-mono tabular-nums gf-text mt-0.5">
                        {formatCentsToBRL(currentAccountBalanceCents)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg gf-surface border gf-border-base">
                      <p className="gf-text-muted">Impacto pago marcado</p>
                      <p
                        className={`font-bold font-mono tabular-nums mt-0.5 ${
                          importedPaidDeltaCents >= 0 ? 'gf-text-success' : 'gf-text-danger'
                        }`}
                      >
                        {importedPaidDeltaCents >= 0 ? '+' : ''}
                        {formatCentsToBRL(importedPaidDeltaCents)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg gf-surface border gf-border-base">
                      <p className="gf-text-muted">Saldo final na conta</p>
                      <p className="font-bold font-mono tabular-nums gf-text-primary mt-0.5">
                        {formatCentsToBRL(parsedTargetRealBalanceCents)}
                      </p>
                      <p className="text-[11px] gf-text-muted mt-0.5">
                        Saldo inicial ajustado: {formatCentsToBRL(reconciledInitialBalanceCents)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg gf-surface border gf-border-base">
                      <p className="gf-text-muted">Saldo atual na conta</p>
                      <p className="font-bold font-mono tabular-nums gf-text mt-0.5">
                        {formatCentsToBRL(currentAccountBalanceCents)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg gf-surface border gf-border-base">
                      <p className="gf-text-muted">Impacto pago marcado</p>
                      <p
                        className={`font-bold font-mono tabular-nums mt-0.5 ${
                          importedPaidDeltaCents >= 0 ? 'gf-text-success' : 'gf-text-danger'
                        }`}
                      >
                        {importedPaidDeltaCents >= 0 ? '+' : ''}
                        {formatCentsToBRL(importedPaidDeltaCents)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg gf-surface border gf-border-base">
                      <p className="gf-text-muted">Saldo após importar</p>
                      <p className="font-bold font-mono tabular-nums gf-text mt-0.5">
                        {formatCentsToBRL(currentAccountBalanceCents + importedPaidDeltaCents)}
                      </p>
                    </div>
                  </div>

                  {!accountHasPriorMovements && currentAccountBalanceCents !== 0 && (
                    <div className="p-3 rounded-lg gf-bg-warning-soft border gf-border-base text-xs gf-text flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 gf-text-warning shrink-0 mt-0.5" />
                      <span>
                        Esta conta já tem saldo inicial de{' '}
                        <strong>{formatCentsToBRL(currentAccountBalanceCents)}</strong> sem
                        lançamentos anteriores. Se esse valor já era o saldo real de hoje, use{' '}
                        <strong>&quot;Manter / Definir saldo real final&quot;</strong> para não
                        somar duas vezes.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {hasSelectedCreditIncome && (
            <div className="px-4 py-3 gf-bg-primary-soft border-b gf-border-base flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="gf-text">
                Há linhas marcadas como <strong>Receita / Estorno</strong> na fatura. Escolha em qual conta do perfil elas devem entrar:
              </span>
              <select
                value={fallbackAccountId}
                onChange={(e) => setFallbackAccountId(e.target.value)}
                className="gf-input px-2.5 py-1.5 text-xs"
              >
                {profileAccounts.length === 0 ? (
                  <option value="">Sem conta neste perfil</option>
                ) : (
                  profileAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="gf-table text-xs">
              <thead>
                <tr>
                  <th className="px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => (allSelected ? unselectAll() : selectAll())}
                      aria-label="Selecionar ou desmarcar todos os lançamentos"
                      className="w-4 h-4 accent-[var(--gf-primary)] cursor-pointer"
                    />
                  </th>
                  <th className="px-3">Data</th>
                  <th className="px-3 min-w-[200px]">Descrição (sanitizada)</th>
                  <th className="px-3">Tipo</th>
                  <th className="px-3">Categoria</th>
                  <th className="px-3">Status</th>
                  <th className="px-3 text-right">Valor (R$)</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((row) => {
                  const rowCategories = categories.filter((c) => c.type === row.type);
                  return (
                    <tr
                      key={row.tempId}
                      className={row.selected ? '' : 'opacity-60'}
                    >
                      <td className="px-3 text-center">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={() => toggleRow(row.tempId)}
                          aria-label={`Selecionar ${row.description}`}
                          className="w-4 h-4 accent-[var(--gf-primary)] cursor-pointer"
                        />
                      </td>
                      <td className="px-3">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                          className="gf-input px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 space-y-1">
                        <input
                          type="text"
                          maxLength={120}
                          value={row.description}
                          onChange={(e) =>
                            updateRow(row.tempId, { description: e.target.value })
                          }
                          className="gf-input w-full px-2 py-1 text-xs"
                        />
                        {(row.isPossibleDuplicate || row.isCreditCardPaymentLine) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {row.isPossibleDuplicate && (
                              <span className="gf-text-warning font-medium">
                                · Possível duplicado já lançado
                              </span>
                            )}
                            {row.isCreditCardPaymentLine && (
                              <span className="gf-text-muted">
                                · Pagamento/estorno de fatura (desmarcado por padrão)
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3">
                        <select
                          value={row.type}
                          onChange={(e) =>
                            updateRow(row.tempId, { type: e.target.value as TransactionType })
                          }
                          className={`gf-input px-2 py-1 text-xs font-semibold ${
                            row.type === 'income' ? 'gf-text-success' : 'gf-text-danger'
                          }`}
                        >
                          <option value="expense">Despesa</option>
                          <option value="income">Receita</option>
                        </select>
                      </td>
                      <td className="px-3">
                        <select
                          value={row.categoryId}
                          onChange={(e) => updateRow(row.tempId, { categoryId: e.target.value })}
                          className="gf-input px-2 py-1 text-xs"
                        >
                          {rowCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3">
                        {mode === 'credit_card' && row.type === 'expense' ? (
                          <span className="text-[11px] gf-text-muted whitespace-nowrap">
                            Na fatura
                          </span>
                        ) : (
                          <select
                            value={row.status}
                            onChange={(e) =>
                              updateRow(row.tempId, {
                                status: e.target.value as TransactionStatus,
                              })
                            }
                            className={`gf-input px-2 py-1 text-xs ${
                              row.status === 'pending' ? 'gf-text-warning font-semibold' : ''
                            }`}
                          >
                            <option value="paid">
                              {row.type === 'income' ? 'Recebida' : 'Paga'}
                            </option>
                            <option value="pending">
                              {row.type === 'income'
                                ? 'Pendente (A receber)'
                                : 'Pendente (A pagar)'}
                            </option>
                          </select>
                        )}
                      </td>
                      <td className="px-3 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          defaultValue={formatCentsToInput(row.amountCents)}
                          onBlur={(e) => {
                            const cents = Math.max(1, parseBRLToCents(e.target.value));
                            updateRow(row.tempId, { amountCents: cents });
                            e.target.value = formatCentsToInput(cents);
                          }}
                          className="gf-input w-24 px-2 py-1 text-xs text-right font-mono tabular-nums"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
