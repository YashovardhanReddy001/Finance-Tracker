import type { Account, AppBranding, Category, FinanceState } from '../types/finance';

export const CURRENT_SCHEMA_VERSION = 1;

export const DEFAULT_APP_BRANDING: AppBranding = {
  appName: 'KFT',
  appSubtitle: 'KYRs Fin Tracker',
  avatarType: 'default',
  avatarIcon: 'wallet',
  avatarColor: '#0F766E',
};

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_groceries', name: 'Groceries', kind: 'expense', icon: 'cart', color: '#059669' },
  { id: 'cat_food', name: 'Dining & Chai', kind: 'expense', icon: 'restaurant', color: '#EA580C' },
  { id: 'cat_rent', name: 'Rent & Housing', kind: 'expense', icon: 'home', color: '#7C3AED' },
  { id: 'cat_bills', name: 'Bills & Recharge', kind: 'expense', icon: 'flash', color: '#0284C7' },
  { id: 'cat_transport', name: 'Commute & Fuel', kind: 'expense', icon: 'car', color: '#D97706' },
  { id: 'cat_shopping', name: 'Shopping', kind: 'expense', icon: 'bag-handle', color: '#DB2777' },
  { id: 'cat_health', name: 'Health & Meds', kind: 'expense', icon: 'medkit', color: '#DC2626' },
  { id: 'cat_entertainment', name: 'Entertainment', kind: 'expense', icon: 'film', color: '#4F46E5' },
  { id: 'cat_education', name: 'Learning', kind: 'expense', icon: 'book', color: '#0D9488' },
  { id: 'cat_other_exp', name: 'Other Expense', kind: 'expense', icon: 'ellipsis-horizontal-circle', color: '#64748B' },
  { id: 'cat_salary', name: 'Salary', kind: 'income', icon: 'briefcase', color: '#16A34A' },
  { id: 'cat_freelance', name: 'Freelance', kind: 'income', icon: 'laptop', color: '#0D9488' },
  { id: 'cat_investments', name: 'Returns & Dividends', kind: 'income', icon: 'trending-up', color: '#2563EB' },
  { id: 'cat_refund', name: 'Cashback & Refund', kind: 'income', icon: 'refresh-circle', color: '#9333EA' },
  { id: 'cat_other_inc', name: 'Other Income', kind: 'income', icon: 'cash', color: '#15803D' },
];

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: 'acc_bank',
    name: 'Primary Bank',
    type: 'bank',
    openingBalancePaise: 0,
    color: '#0F766E',
    icon: 'business',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_bank_2',
    name: 'Secondary Bank',
    type: 'bank',
    openingBalancePaise: 0,
    color: '#0D9488',
    icon: 'business',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_cash',
    name: 'Cash in Hand',
    type: 'cash',
    openingBalancePaise: 0,
    color: '#15803D',
    icon: 'cash',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_wallet_1',
    name: 'Wallet 1 (UPI App)',
    type: 'wallet',
    openingBalancePaise: 0,
    color: '#0284C7',
    icon: 'wallet',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_wallet_2',
    name: 'Wallet 2',
    type: 'wallet',
    openingBalancePaise: 0,
    color: '#2563EB',
    icon: 'wallet',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_card',
    name: 'Credit Card',
    type: 'card',
    openingBalancePaise: 0,
    color: '#7C3AED',
    icon: 'card',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const ACCOUNT_TYPE_META = {
  bank: { label: 'Bank / UPI', defaultIcon: 'business', defaultColor: '#0F766E' },
  cash: { label: 'Cash', defaultIcon: 'cash', defaultColor: '#15803D' },
  card: { label: 'Credit Card', defaultIcon: 'card', defaultColor: '#7C3AED' },
  wallet: { label: 'Digital Wallet', defaultIcon: 'wallet', defaultColor: '#0284C7' },
} as const;

export const COLOR_SWATCHES = [
  '#0F766E',
  '#15803D',
  '#0284C7',
  '#4F46E5',
  '#7C3AED',
  '#DB2777',
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#475569',
];

export const ICON_SWATCHES = [
  'cart',
  'restaurant',
  'home',
  'flash',
  'car',
  'bag-handle',
  'medkit',
  'film',
  'book',
  'briefcase',
  'laptop',
  'trending-up',
  'gift',
  'airplane',
  'fitness',
  'paw',
  'shield-checkmark',
  'wallet',
];

export function createEmptyFinanceState(): FinanceState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    themePreference: 'system',
    branding: { ...DEFAULT_APP_BRANDING },
    accounts: DEFAULT_ACCOUNTS.map((acc) => ({ ...acc })),
    categories: DEFAULT_CATEGORIES.map((cat) => ({ ...cat })),
    transactions: [],
    budgets: [],
    recurringBills: [],
    savingsGoals: [],
    hasCompletedSetup: false,
  };
}
