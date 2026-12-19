import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus, useColorScheme } from 'react-native';
import { createEmptyFinanceState, DEFAULT_APP_BRANDING } from '../constants/defaults';
import { resolveBranding } from '../utils/branding';
import { resolvePalette, type ThemePalette } from '../constants/theme';
import {
  loadLockStatus,
  removeAppPin,
  saveLockConfig,
  type LockStatus,
} from '../storage/appLock';
import { loadFinanceState, saveFinanceState } from '../storage/repository';
import { createSampleFinanceState } from '../storage/sampleData';
import type {
  Account,
  AppBranding,
  Budget,
  Category,
  FinanceState,
  RecurringBill,
  SavingsGoal,
  ThemePreference,
  Transaction,
} from '../types/finance';
import {
  computeAccountTypeTotals,
  computeAllAccountBalances,
  computeBudgetStatuses,
  computeMonthCashflow,
  computeNetWorthPaise,
  type AccountTypeTotals,
  type BudgetStatus,
  type MonthCashflow,
} from '../utils/analytics';
import { advanceDueDate, currentMonthKey, getDueDaysDelta, shiftMonthKey, todayISO } from '../utils/date';
import { triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';
import { generateId } from '../utils/id';
import { DEFAULT_LOCK_CONFIG, type AppLockConfig } from '../utils/pinLogic';

export interface NewTransactionInput {
  type: Transaction['type'];
  amountPaise: number;
  dateISO: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  recurringBillId?: string;
  goalId?: string;
}

export interface NewAccountInput {
  name: string;
  type: Account['type'];
  openingBalancePaise: number;
  color: string;
  icon: string;
}

export interface NewCategoryInput {
  name: string;
  kind: Category['kind'];
  icon: string;
  color: string;
}

export interface NewRecurringBillInput {
  title: string;
  amountPaise: number;
  cadence: RecurringBill['cadence'];
  nextDueDateISO: string;
  accountId: string;
  categoryId: string;
  notes?: string;
}

export interface NewSavingsGoalInput {
  title: string;
  targetPaise: number;
  savedPaise?: number;
  targetDateISO?: string;
  accountId?: string;
  color: string;
  icon: string;
}

export type StorageErrorKind = 'load' | 'save' | null;

interface FinanceContextValue {
  state: FinanceState;
  isLoading: boolean;
  storageError: string | null;
  storageErrorKind: StorageErrorKind;
  isSaveBlocked: boolean;
  clearStorageError: () => void;
  retryLoadStorage: () => Promise<boolean>;
  retrySaveStorage: () => Promise<boolean>;
  palette: ThemePalette;
  branding: AppBranding;
  selectedMonthKey: string;
  setSelectedMonthKey: (monthKey: string) => void;
  balances: Record<string, number>;
  accountTypeTotals: AccountTypeTotals;
  netWorthPaise: number;
  activeAccounts: Account[];
  primaryCashAccountId: string | undefined;
  monthCashflow: MonthCashflow;
  budgetStatuses: BudgetStatus[];
  dueBillsCount: number;

  addTransaction: (input: NewTransactionInput) => Transaction;
  updateTransaction: (id: string, patch: Partial<NewTransactionInput>) => void;
  deleteTransaction: (id: string) => void;

  addAccount: (input: NewAccountInput) => void;
  updateAccount: (id: string, patch: Partial<NewAccountInput & { archived: boolean }>) => void;

  addCategory: (input: NewCategoryInput) => void;
  deleteCategory: (id: string) => void;

  upsertBudget: (categoryId: string, monthKey: string, limitPaise: number) => void;
  deleteBudget: (id: string) => void;
  copyBudgetsFromPreviousMonth: (targetMonthKey: string) => number;

  addRecurringBill: (input: NewRecurringBillInput) => void;
  updateRecurringBill: (id: string, patch: Partial<RecurringBill>) => void;
  deleteRecurringBill: (id: string) => void;
  markBillPaid: (billId: string, paidDateISO?: string) => void;

  addSavingsGoal: (input: NewSavingsGoalInput) => void;
  updateSavingsGoal: (id: string, patch: Partial<SavingsGoal>) => void;
  deleteSavingsGoal: (id: string) => void;
  contributeToGoal: (goalId: string, amountPaise: number, accountId?: string) => void;

  setThemePreference: (pref: ThemePreference) => void;
  updateBranding: (patch: Partial<AppBranding>) => void;
  resetBranding: () => void;
  loadSampleData: () => void;
  resetAllData: () => void;
  restoreState: (nextState: FinanceState) => void;

  lockStatus: LockStatus;
  isLocked: boolean;
  unlockApp: () => void;
  lockNow: () => void;
  enableAppLockAfterPinSet: () => Promise<void>;
  updateLockConfig: (patch: Partial<AppLockConfig>) => Promise<void>;
  disableAppLock: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [state, setState] = useState<FinanceState>(() => createEmptyFinanceState());
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageErrorKind, setStorageErrorKind] = useState<StorageErrorKind>(null);
  const [isSaveBlocked, setIsSaveBlocked] = useState(false);
  const [todayKey, setTodayKey] = useState<string>(() => todayISO());
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => currentMonthKey());
  const [lockStatus, setLockStatus] = useState<LockStatus>({
    config: { ...DEFAULT_LOCK_CONFIG },
    hasPin: false,
    biometricAvailable: false,
    biometricLabel: 'Biometric Unlock',
  });
  const [isLocked, setIsLocked] = useState(false);

  const stateRef = useRef<FinanceState>(state);
  const saveBlockedRef = useRef<boolean>(false);
  const loadErrorMsgRef = useRef<string | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lockStatusRef = useRef<LockStatus>(lockStatus);
  const lockSaveQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let mounted = true;
    Promise.all([loadFinanceState(), loadLockStatus()]).then(([loaded, loadedLock]) => {
      if (mounted) {
        if (loaded.loadError) {
          saveBlockedRef.current = true;
          loadErrorMsgRef.current = loaded.loadError;
          setIsSaveBlocked(true);
          setStorageError(loaded.loadError);
          setStorageErrorKind('load');
        } else {
          saveBlockedRef.current = false;
          loadErrorMsgRef.current = null;
          setIsSaveBlocked(false);
          setStorageError(null);
          setStorageErrorKind(null);
        }
        stateRef.current = loaded.state;
        setState(loaded.state);
        lockStatusRef.current = loadedLock;
        setLockStatus(loadedLock);
        setIsLocked(Boolean(loadedLock.config.enabled && loadedLock.hasPin));
        setIsLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') return;
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        const latestToday = todayISO();
        setTodayKey((prev) => (prev === latestToday ? prev : latestToday));
      }
    });
    return () => sub.remove();
  }, []);

  const clearStorageError = useCallback(() => {
    if (saveBlockedRef.current) {
      return;
    }
    setStorageError(null);
    setStorageErrorKind(null);
  }, []);

  const retryLoadStorage = useCallback(async (): Promise<boolean> => {
    const loaded = await loadFinanceState();
    if (loaded.loadError) {
      saveBlockedRef.current = true;
      loadErrorMsgRef.current = loaded.loadError;
      setIsSaveBlocked(true);
      setStorageError(loaded.loadError);
      setStorageErrorKind('load');
      return false;
    }
    saveBlockedRef.current = false;
    loadErrorMsgRef.current = null;
    setIsSaveBlocked(false);
    stateRef.current = loaded.state;
    setState(loaded.state);
    setStorageError(null);
    setStorageErrorKind(null);
    return true;
  }, []);

  const retrySaveStorage = useCallback(async (): Promise<boolean> => {
    if (saveBlockedRef.current) {
      return false;
    }
    const snapshot = stateRef.current;
    let ok = false;
    saveQueueRef.current = saveQueueRef.current
      .then(async () => {
        await saveFinanceState(snapshot);
        ok = true;
        if (!saveBlockedRef.current) {
          setStorageError(null);
          setStorageErrorKind(null);
        }
      })
      .catch((err) => {
        console.warn('Failed to persist finance state:', err);
        const reason = err instanceof Error ? err.message : 'Unknown error';
        setStorageError(
          `Could not save changes locally (${reason}). Export a JSON backup in Settings.`
        );
        setStorageErrorKind('save');
      });
    await saveQueueRef.current;
    return ok;
  }, []);

  const commitState = useCallback(
    (
      updater: (prev: FinanceState) => FinanceState,
      options?: { allowSave?: boolean }
    ) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      if (options?.allowSave) {
        saveBlockedRef.current = false;
        loadErrorMsgRef.current = null;
        setIsSaveBlocked(false);
      }
      if (saveBlockedRef.current) {
        setStorageErrorKind('load');
        setStorageError(
          (prev) =>
            prev ??
            loadErrorMsgRef.current ??
            'Auto-saving is paused because saved local data failed to load. Retry loading, restore a backup, or reset.'
        );
        return;
      }
      saveQueueRef.current = saveQueueRef.current
        .then(async () => {
          await saveFinanceState(next);
          if (!saveBlockedRef.current) {
            setStorageError(null);
            setStorageErrorKind(null);
          }
        })
        .catch((err) => {
          console.warn('Failed to persist finance state:', err);
          const reason = err instanceof Error ? err.message : 'Unknown error';
          setStorageError(
            `Could not save changes locally (${reason}). Export a JSON backup in Settings.`
          );
          setStorageErrorKind('save');
        });
    },
    []
  );

  const palette = useMemo(
    () => resolvePalette(state.themePreference, systemScheme),
    [state.themePreference, systemScheme]
  );

  const branding = useMemo(
    () => resolveBranding(state.branding),
    [state.branding]
  );

  const balances = useMemo(
    () => computeAllAccountBalances(state.accounts, state.transactions),
    [state.accounts, state.transactions]
  );

  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => !a.archived),
    [state.accounts]
  );

  const accountTypeTotals = useMemo(
    () => computeAccountTypeTotals(state.accounts, balances),
    [state.accounts, balances]
  );

  const primaryCashAccountId = useMemo(
    () => activeAccounts.find((a) => a.type === 'cash')?.id,
    [activeAccounts]
  );

  const netWorthPaise = useMemo(
    () => computeNetWorthPaise(state.accounts, balances),
    [state.accounts, balances]
  );

  const monthCashflow = useMemo(
    () => computeMonthCashflow(state.transactions, selectedMonthKey),
    [state.transactions, selectedMonthKey]
  );

  const budgetStatuses = useMemo(
    () =>
      computeBudgetStatuses(
        state.budgets,
        state.transactions,
        state.categories,
        selectedMonthKey
      ),
    [state.budgets, state.transactions, state.categories, selectedMonthKey]
  );

  const dueBillsCount = useMemo(() => {
    return state.recurringBills.filter(
      (b) => b.active && getDueDaysDelta(b.nextDueDateISO, todayKey) <= 3
    ).length;
  }, [state.recurringBills, todayKey]);

  const addTransaction = useCallback(
    (input: NewTransactionInput): Transaction => {
      const newTx: Transaction = {
        id: generateId('tx'),
        type: input.type,
        amountPaise: Math.max(0, Math.round(input.amountPaise)),
        dateISO: input.dateISO,
        accountId: input.accountId,
        toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
        categoryId: input.type === 'transfer' ? undefined : input.categoryId,
        note: input.note.trim(),
        recurringBillId: input.recurringBillId,
        goalId: input.goalId,
        createdAt: new Date().toISOString(),
      };
      triggerSuccessHaptic();
      commitState((prev) => ({
        ...prev,
        hasCompletedSetup: true,
        transactions: [newTx, ...prev.transactions],
      }));
      return newTx;
    },
    [commitState]
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<NewTransactionInput>) => {
      triggerLightHaptic();
      commitState((prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        if (!existing) return prev;

        const nextType = patch.type ?? existing.type;
        const nextAmountPaise =
          patch.amountPaise !== undefined
            ? Math.max(0, Math.round(patch.amountPaise))
            : existing.amountPaise;
        const nextGoalId =
          nextType === 'expense' ? patch.goalId ?? existing.goalId : undefined;

        const prevEffectiveGoalAmount =
          existing.goalId && existing.type === 'expense' ? existing.amountPaise : 0;
        const nextEffectiveGoalAmount =
          nextGoalId && nextType === 'expense' ? nextAmountPaise : 0;
        const goalDelta = nextEffectiveGoalAmount - prevEffectiveGoalAmount;
        const targetGoalId = existing.goalId ?? nextGoalId;

        const updatedTx: Transaction = {
          ...existing,
          ...patch,
          amountPaise: nextAmountPaise,
          toAccountId:
            nextType === 'transfer'
              ? patch.toAccountId ?? existing.toAccountId
              : undefined,
          categoryId:
            nextType === 'transfer'
              ? undefined
              : patch.categoryId ?? existing.categoryId,
          goalId: nextGoalId,
          note: patch.note !== undefined ? patch.note.trim() : existing.note,
        };

        return {
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === id ? updatedTx : t)),
          savingsGoals:
            targetGoalId && goalDelta !== 0
              ? prev.savingsGoals.map((g) =>
                  g.id === targetGoalId
                    ? { ...g, savedPaise: Math.max(0, g.savedPaise + goalDelta) }
                    : g
                )
              : prev.savingsGoals,
        };
      });
    },
    [commitState]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      triggerLightHaptic();
      commitState((prev) => {
        const deletedTx = prev.transactions.find((t) => t.id === id);
        const nextTransactions = prev.transactions.filter((t) => t.id !== id);
        if (!deletedTx || !deletedTx.goalId || deletedTx.type !== 'expense') {
          return {
            ...prev,
            transactions: nextTransactions,
          };
        }
        return {
          ...prev,
          transactions: nextTransactions,
          savingsGoals: prev.savingsGoals.map((g) =>
            g.id === deletedTx.goalId
              ? {
                  ...g,
                  savedPaise: Math.max(0, g.savedPaise - deletedTx.amountPaise),
                }
              : g
          ),
        };
      });
    },
    [commitState]
  );

  const addAccount = useCallback(
    (input: NewAccountInput) => {
      const account: Account = {
        id: generateId('acc'),
        name: input.name.trim(),
        type: input.type,
        openingBalancePaise: Math.round(input.openingBalancePaise),
        color: input.color,
        icon: input.icon,
        archived: false,
        createdAt: new Date().toISOString(),
      };
      triggerSuccessHaptic();
      commitState((prev) => ({
        ...prev,
        hasCompletedSetup: true,
        accounts: [...prev.accounts, account],
      }));
    },
    [commitState]
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<NewAccountInput & { archived: boolean }>) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === id
            ? {
                ...acc,
                ...patch,
                name: patch.name !== undefined ? patch.name.trim() : acc.name,
                openingBalancePaise:
                  patch.openingBalancePaise !== undefined
                    ? Math.round(patch.openingBalancePaise)
                    : acc.openingBalancePaise,
              }
            : acc
        ),
      }));
    },
    [commitState]
  );

  const addCategory = useCallback(
    (input: NewCategoryInput) => {
      const category: Category = {
        id: generateId('cat'),
        name: input.name.trim(),
        kind: input.kind,
        icon: input.icon,
        color: input.color,
        isCustom: true,
      };
      triggerSuccessHaptic();
      commitState((prev) => ({
        ...prev,
        categories: [...prev.categories, category],
      }));
    },
    [commitState]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        budgets: prev.budgets.filter((b) => b.categoryId !== id),
      }));
    },
    [commitState]
  );

  const upsertBudget = useCallback(
    (categoryId: string, monthKey: string, limitPaise: number) => {
      const cleanLimit = Math.max(0, Math.round(limitPaise));
      triggerSuccessHaptic();
      commitState((prev) => {
        const existing = prev.budgets.find(
          (b) => b.categoryId === categoryId && b.monthKey === monthKey
        );
        if (existing) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === existing.id ? { ...b, limitPaise: cleanLimit } : b
            ),
          };
        }
        const created: Budget = {
          id: generateId('bud'),
          categoryId,
          monthKey,
          limitPaise: cleanLimit,
        };
        return {
          ...prev,
          budgets: [...prev.budgets, created],
        };
      });
    },
    [commitState]
  );

  const deleteBudget = useCallback(
    (id: string) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== id),
      }));
    },
    [commitState]
  );

  const copyBudgetsFromPreviousMonth = useCallback(
    (targetMonthKey: string): number => {
      const prevMonth = shiftMonthKey(targetMonthKey, -1);
      const snapshotBudgets = stateRef.current.budgets;
      const prevBudgets = snapshotBudgets.filter((b) => b.monthKey === prevMonth);
      const existingTargets = new Set(
        snapshotBudgets
          .filter((b) => b.monthKey === targetMonthKey)
          .map((b) => b.categoryId)
      );
      const plannedAdds: Budget[] = [];
      for (const pb of prevBudgets) {
        if (!existingTargets.has(pb.categoryId)) {
          plannedAdds.push({
            id: generateId('bud'),
            categoryId: pb.categoryId,
            monthKey: targetMonthKey,
            limitPaise: pb.limitPaise,
          });
        }
      }
      const copiedCount = plannedAdds.length;
      if (copiedCount === 0) return 0;

      commitState((prev) => {
        const currentExisting = new Set(
          prev.budgets
            .filter((b) => b.monthKey === targetMonthKey)
            .map((b) => b.categoryId)
        );
        const dedupedAdds = plannedAdds.filter(
          (item) => !currentExisting.has(item.categoryId)
        );
        if (dedupedAdds.length === 0) return prev;
        return {
          ...prev,
          budgets: [...prev.budgets, ...dedupedAdds],
        };
      });
      triggerSuccessHaptic();
      return copiedCount;
    },
    [commitState]
  );

  const addRecurringBill = useCallback(
    (input: NewRecurringBillInput) => {
      const bill: RecurringBill = {
        id: generateId('bill'),
        title: input.title.trim(),
        amountPaise: Math.max(0, Math.round(input.amountPaise)),
        cadence: input.cadence,
        nextDueDateISO: input.nextDueDateISO,
        accountId: input.accountId,
        categoryId: input.categoryId,
        active: true,
        notes: input.notes?.trim() || undefined,
      };
      triggerSuccessHaptic();
      commitState((prev) => ({
        ...prev,
        hasCompletedSetup: true,
        recurringBills: [...prev.recurringBills, bill],
      }));
    },
    [commitState]
  );

  const updateRecurringBill = useCallback(
    (id: string, patch: Partial<RecurringBill>) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        recurringBills: prev.recurringBills.map((b) =>
          b.id === id ? { ...b, ...patch } : b
        ),
      }));
    },
    [commitState]
  );

  const deleteRecurringBill = useCallback(
    (id: string) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        recurringBills: prev.recurringBills.filter((b) => b.id !== id),
      }));
    },
    [commitState]
  );

  const markBillPaid = useCallback(
    (billId: string, paidDateISO = todayISO()) => {
      triggerSuccessHaptic();
      commitState((prev) => {
        const bill = prev.recurringBills.find((b) => b.id === billId);
        if (!bill) return prev;

        const paidTx: Transaction = {
          id: generateId('tx'),
          type: 'expense',
          amountPaise: bill.amountPaise,
          dateISO: paidDateISO,
          accountId: bill.accountId,
          categoryId: bill.categoryId,
          note: `${bill.title} (Recurring)`,
          recurringBillId: bill.id,
          createdAt: new Date().toISOString(),
        };

        const nextDue = advanceDueDate(bill.nextDueDateISO, bill.cadence);

        return {
          ...prev,
          hasCompletedSetup: true,
          transactions: [paidTx, ...prev.transactions],
          recurringBills: prev.recurringBills.map((b) =>
            b.id === bill.id
              ? { ...b, lastPaidDateISO: paidDateISO, nextDueDateISO: nextDue }
              : b
          ),
        };
      });
    },
    [commitState]
  );

  const addSavingsGoal = useCallback(
    (input: NewSavingsGoalInput) => {
      const goal: SavingsGoal = {
        id: generateId('goal'),
        title: input.title.trim(),
        targetPaise: Math.max(0, Math.round(input.targetPaise)),
        savedPaise: Math.max(0, Math.round(input.savedPaise ?? 0)),
        targetDateISO: input.targetDateISO?.trim() || undefined,
        accountId: input.accountId,
        color: input.color,
        icon: input.icon,
        createdAt: new Date().toISOString(),
      };
      triggerSuccessHaptic();
      commitState((prev) => ({
        ...prev,
        hasCompletedSetup: true,
        savingsGoals: [...prev.savingsGoals, goal],
      }));
    },
    [commitState]
  );

  const updateSavingsGoal = useCallback(
    (id: string, patch: Partial<SavingsGoal>) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.map((g) =>
          g.id === id ? { ...g, ...patch } : g
        ),
      }));
    },
    [commitState]
  );

  const deleteSavingsGoal = useCallback(
    (id: string) => {
      triggerLightHaptic();
      commitState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
      }));
    },
    [commitState]
  );

  const contributeToGoal = useCallback(
    (goalId: string, amountPaise: number, accountId?: string) => {
      const cleanAmount = Math.max(0, Math.round(amountPaise));
      if (cleanAmount <= 0) return;
      triggerSuccessHaptic();

      commitState((prev) => {
        const goal = prev.savingsGoals.find((g) => g.id === goalId);
        if (!goal) return prev;

        const nextTransactions = [...prev.transactions];
        if (accountId) {
          const fallbackExpenseCat =
            prev.categories.find((c) => c.id === 'cat_other_exp')?.id ??
            prev.categories.find((c) => c.kind === 'expense')?.id;
          nextTransactions.unshift({
            id: generateId('tx'),
            type: 'expense',
            amountPaise: cleanAmount,
            dateISO: todayISO(),
            accountId,
            categoryId: fallbackExpenseCat,
            note: `Saved toward ${goal.title}`,
            goalId: goal.id,
            createdAt: new Date().toISOString(),
          });
        }

        return {
          ...prev,
          hasCompletedSetup: true,
          transactions: nextTransactions,
          savingsGoals: prev.savingsGoals.map((g) =>
            g.id === goalId ? { ...g, savedPaise: g.savedPaise + cleanAmount } : g
          ),
        };
      });
    },
    [commitState]
  );

  const setThemePreference = useCallback(
    (pref: ThemePreference) => {
      triggerLightHaptic();
      commitState((prev) => ({ ...prev, themePreference: pref }));
    },
    [commitState]
  );

  const updateBranding = useCallback(
    (patch: Partial<AppBranding>) => {
      triggerSuccessHaptic();
      commitState((prev) => {
        const current = resolveBranding(prev.branding);
        return {
          ...prev,
          branding: resolveBranding({ ...current, ...patch }),
        };
      });
    },
    [commitState]
  );

  const resetBranding = useCallback(() => {
    triggerLightHaptic();
    commitState((prev) => ({
      ...prev,
      branding: { ...DEFAULT_APP_BRANDING },
    }));
  }, [commitState]);

  const loadSampleData = useCallback(() => {
    triggerSuccessHaptic();
    const sample = createSampleFinanceState();
    setSelectedMonthKey(currentMonthKey());
    commitState((prev) => ({
      ...sample,
      themePreference: prev.themePreference,
      branding: prev.branding ?? { ...DEFAULT_APP_BRANDING },
    }));
  }, [commitState]);

  const resetAllData = useCallback(() => {
    triggerLightHaptic();
    const empty = createEmptyFinanceState();
    setSelectedMonthKey(currentMonthKey());
    setStorageError(null);
    setStorageErrorKind(null);
    commitState(
      (prev) => ({
        ...empty,
        themePreference: prev.themePreference,
      }),
      { allowSave: true }
    );
  }, [commitState]);

  const restoreState = useCallback(
    (nextState: FinanceState) => {
      triggerSuccessHaptic();
      setStorageError(null);
      setStorageErrorKind(null);
      commitState(() => nextState, { allowSave: true });
    },
    [commitState]
  );

  const unlockApp = useCallback(() => {
    setIsLocked(false);
  }, []);

  const lockNow = useCallback(() => {
    const current = lockStatusRef.current;
    if (current.config.enabled && current.hasPin) {
      setIsLocked(true);
    }
  }, []);

  const enableAppLockAfterPinSet = useCallback(async () => {
    const nextConfig: AppLockConfig = {
      ...lockStatusRef.current.config,
      enabled: true,
    };
    lockStatusRef.current = {
      ...lockStatusRef.current,
      hasPin: true,
      config: nextConfig,
    };
    setLockStatus(lockStatusRef.current);
    lockSaveQueueRef.current = lockSaveQueueRef.current
      .then(async () => {
        await saveLockConfig(lockStatusRef.current.config);
        const refreshed = await loadLockStatus();
        lockStatusRef.current = {
          ...refreshed,
          config: lockStatusRef.current.config,
        };
        setLockStatus(lockStatusRef.current);
      })
      .catch((err) => {
        console.warn('Failed to enable app lock:', err);
      });
    await lockSaveQueueRef.current;
  }, []);

  const updateLockConfig = useCallback(async (patch: Partial<AppLockConfig>) => {
    const nextConfig: AppLockConfig = {
      ...lockStatusRef.current.config,
      ...patch,
    };
    lockStatusRef.current = {
      ...lockStatusRef.current,
      config: nextConfig,
    };
    setLockStatus(lockStatusRef.current);
    lockSaveQueueRef.current = lockSaveQueueRef.current
      .then(() => saveLockConfig(nextConfig))
      .catch((err) => {
        console.warn('Failed to update lock config:', err);
      });
    await lockSaveQueueRef.current;
  }, []);

  const disableAppLock = useCallback(async () => {
    lockSaveQueueRef.current = lockSaveQueueRef.current
      .then(async () => {
        await removeAppPin();
        const refreshed = await loadLockStatus();
        lockStatusRef.current = refreshed;
        setLockStatus(refreshed);
        setIsLocked(false);
      })
      .catch((err) => {
        console.warn('Failed to disable app lock:', err);
      });
    await lockSaveQueueRef.current;
  }, []);

  const value = useMemo<FinanceContextValue>(
    () => ({
      state,
      isLoading,
      storageError,
      storageErrorKind,
      isSaveBlocked,
      clearStorageError,
      retryLoadStorage,
      retrySaveStorage,
      palette,
      branding,
      selectedMonthKey,
      setSelectedMonthKey,
      balances,
      accountTypeTotals,
      netWorthPaise,
      activeAccounts,
      primaryCashAccountId,
      monthCashflow,
      budgetStatuses,
      dueBillsCount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addAccount,
      updateAccount,
      addCategory,
      deleteCategory,
      upsertBudget,
      deleteBudget,
      copyBudgetsFromPreviousMonth,
      addRecurringBill,
      updateRecurringBill,
      deleteRecurringBill,
      markBillPaid,
      addSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      contributeToGoal,
      setThemePreference,
      updateBranding,
      resetBranding,
      loadSampleData,
      resetAllData,
      restoreState,
      lockStatus,
      isLocked,
      unlockApp,
      lockNow,
      enableAppLockAfterPinSet,
      updateLockConfig,
      disableAppLock,
    }),
    [
      state,
      isLoading,
      storageError,
      storageErrorKind,
      isSaveBlocked,
      clearStorageError,
      retryLoadStorage,
      retrySaveStorage,
      palette,
      branding,
      selectedMonthKey,
      balances,
      accountTypeTotals,
      netWorthPaise,
      activeAccounts,
      primaryCashAccountId,
      monthCashflow,
      budgetStatuses,
      dueBillsCount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addAccount,
      updateAccount,
      addCategory,
      deleteCategory,
      upsertBudget,
      deleteBudget,
      copyBudgetsFromPreviousMonth,
      addRecurringBill,
      updateRecurringBill,
      deleteRecurringBill,
      markBillPaid,
      addSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      contributeToGoal,
      setThemePreference,
      updateBranding,
      resetBranding,
      loadSampleData,
      resetAllData,
      restoreState,
      lockStatus,
      isLocked,
      unlockApp,
      lockNow,
      enableAppLockAfterPinSet,
      updateLockConfig,
      disableAppLock,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return ctx;
}
