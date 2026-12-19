import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  createEmptyFinanceState,
} from '../constants/defaults';
import type { FinanceState } from '../types/finance';
import { resolveBranding } from '../utils/branding';

const STORAGE_KEY = 'kft_finance_state_v1';
const BACKUP_STORAGE_KEY = 'kft_finance_state_backup_v1';
const LEGACY_STORAGE_KEY = 'rupeeflow_finance_state_v1';

export interface LoadFinanceStateResult {
  state: FinanceState;
  loadError: string | null;
}

function parseFinanceStatePayload(raw: string): FinanceState {
  const parsed = JSON.parse(raw) as unknown;
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Stored finance data is not a valid object.');
  }
  const obj = parsed as Partial<FinanceState>;
  const fallback = createEmptyFinanceState();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    themePreference: obj.themePreference ?? fallback.themePreference,
    branding: resolveBranding(obj.branding),
    accounts:
      Array.isArray(obj.accounts) && obj.accounts.length > 0
        ? obj.accounts
        : DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    categories:
      Array.isArray(obj.categories) && obj.categories.length > 0
        ? obj.categories
        : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: Array.isArray(obj.transactions) ? obj.transactions : [],
    budgets: Array.isArray(obj.budgets) ? obj.budgets : [],
    recurringBills: Array.isArray(obj.recurringBills) ? obj.recurringBills : [],
    savingsGoals: Array.isArray(obj.savingsGoals) ? obj.savingsGoals : [],
    hasCompletedSetup: Boolean(obj.hasCompletedSetup),
  };
}

export async function loadFinanceState(): Promise<LoadFinanceStateResult> {
  let lastError: string | null = null;
  let readFailed = false;

  let primaryRaw: string | null = null;
  try {
    primaryRaw = await AsyncStorage.getItem(STORAGE_KEY);
  } catch (err) {
    readFailed = true;
    lastError =
      err instanceof Error ? err.message : 'Unable to read local storage.';
  }

  if (primaryRaw !== null) {
    try {
      return { state: parseFinanceStatePayload(primaryRaw), loadError: null };
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : 'Primary stored data is corrupted.';
    }
  } else if (!readFailed) {
    try {
      const legacyRaw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw !== null) {
        const legacyState = parseFinanceStatePayload(legacyRaw);
        await AsyncStorage.setItem(STORAGE_KEY, legacyRaw).catch(() => {});
        await AsyncStorage.setItem(BACKUP_STORAGE_KEY, legacyRaw).catch(() => {});
        return { state: legacyState, loadError: null };
      }
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : 'Legacy stored data is corrupted.';
    }
  }

  try {
    const mirrorRaw = await AsyncStorage.getItem(BACKUP_STORAGE_KEY);
    if (mirrorRaw !== null) {
      const mirrorState = parseFinanceStatePayload(mirrorRaw);
      await AsyncStorage.setItem(STORAGE_KEY, mirrorRaw).catch(() => {});
      return { state: mirrorState, loadError: null };
    }
  } catch (err) {
    lastError =
      err instanceof Error ? err.message : 'Backup mirror data is corrupted.';
  }

  if (lastError !== null || readFailed) {
    return {
      state: createEmptyFinanceState(),
      loadError: `Could not load your saved local data (${lastError ?? 'storage error'}). Auto-saving is paused to protect existing records.`,
    };
  }

  return { state: createEmptyFinanceState(), loadError: null };
}

export async function saveFinanceState(state: FinanceState): Promise<void> {
  const serialized = JSON.stringify(state);
  await AsyncStorage.setItem(STORAGE_KEY, serialized);
  try {
    await AsyncStorage.setItem(BACKUP_STORAGE_KEY, serialized);
  } catch (err) {
    console.warn('Failed to write mirror backup state:', err);
  }
}

export async function clearFinanceState(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_KEY,
    BACKUP_STORAGE_KEY,
    LEGACY_STORAGE_KEY,
  ]);
}
