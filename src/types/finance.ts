export type AccountType = 'bank' | 'cash' | 'card' | 'wallet';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalancePaise: number;
  color: string;
  icon: string;
  archived?: boolean;
  createdAt: string;
}

export type CategoryKind = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  isCustom?: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction {
  id: string;
  type: TransactionType;
  amountPaise: number;
  dateISO: string; // YYYY-MM-DD
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  recurringBillId?: string;
  goalId?: string;
  createdAt: string;
}

export const OVERALL_BUDGET_CATEGORY_ID = '__overall__';

export interface Budget {
  id: string;
  categoryId: string; // Category ID or OVERALL_BUDGET_CATEGORY_ID
  monthKey: string; // YYYY-MM
  limitPaise: number;
}

export type BillCadence = 'weekly' | 'monthly' | 'yearly';

export interface RecurringBill {
  id: string;
  title: string;
  amountPaise: number;
  cadence: BillCadence;
  nextDueDateISO: string; // YYYY-MM-DD
  accountId: string;
  categoryId: string;
  active: boolean;
  lastPaidDateISO?: string;
  notes?: string;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetPaise: number;
  savedPaise: number;
  targetDateISO?: string;
  accountId?: string;
  color: string;
  icon: string;
  createdAt: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export type AppAvatarPreset = 'default' | 'monogram' | 'icon' | 'image';

export interface AppBranding {
  appName: string;
  appSubtitle: string;
  avatarType: AppAvatarPreset;
  avatarIcon?: string;
  avatarColor?: string;
  avatarUri?: string;
}

export interface FinanceState {
  schemaVersion: number;
  themePreference: ThemePreference;
  branding?: AppBranding;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringBills: RecurringBill[];
  savingsGoals: SavingsGoal[];
  hasCompletedSetup: boolean;
}

export interface BackupPayload {
  app: 'kft' | 'rupeeflow';
  schemaVersion: number;
  exportedAt: string;
  data: FinanceState;
}

export type AppTab = 'dashboard' | 'transactions' | 'planning' | 'analytics' | 'settings';
