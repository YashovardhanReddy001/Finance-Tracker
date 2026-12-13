import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  createEmptyFinanceState,
} from '../constants/defaults';
import type { FinanceState } from '../types/finance';

const STORAGE_KEY = 'kft_finance_state_v1';
const LEGACY_STORAGE_KEY = 'rupeeflow_finance_state_v1';

export async function loadFinanceState(): Promise<FinanceState> {
  try {
    let raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        await AsyncStorage.setItem(STORAGE_KEY, raw);
      }
    }
    if (!raw) {
      return createEmptyFinanceState();
    }
    const parsed = JSON.parse(raw) as Partial<FinanceState>;
    const fallback = createEmptyFinanceState();
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      themePreference: parsed.themePreference ?? fallback.themePreference,
      accounts:
        Array.isArray(parsed.accounts) && parsed.accounts.length > 0
          ? parsed.accounts
          : DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      recurringBills: Array.isArray(parsed.recurringBills)
        ? parsed.recurringBills
        : [],
      savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
      hasCompletedSetup: Boolean(parsed.hasCompletedSetup),
    };
  } catch {
    return createEmptyFinanceState();
  }
}

export async function saveFinanceState(state: FinanceState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export async function clearFinanceState(): Promise<void> {
  await AsyncStorage.multiRemove([STORAGE_KEY, LEGACY_STORAGE_KEY]);
}
