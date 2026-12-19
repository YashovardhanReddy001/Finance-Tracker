import { CURRENT_SCHEMA_VERSION, DEFAULT_CATEGORIES } from '../constants/defaults';
import { resolveBranding } from './branding';
import { isValidISODate } from './date';
import type {
  Account,
  AccountType,
  BackupPayload,
  BillCadence,
  Budget,
  Category,
  FinanceState,
  RecurringBill,
  SavingsGoal,
  ThemePreference,
  Transaction,
  TransactionType,
} from '../types/finance';

export function escapeCSVCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function transactionsToCSV(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const headers = [
    'ID',
    'Date',
    'Type',
    'Amount_INR',
    'Category',
    'Account',
    'To_Account',
    'Note',
  ];

  const sorted = [...transactions].sort((a, b) =>
    b.dateISO.localeCompare(a.dateISO) || b.createdAt.localeCompare(a.createdAt)
  );

  const lines = [headers.join(',')];
  for (const tx of sorted) {
    const amountInr = (tx.amountPaise / 100).toFixed(2);
    const categoryName =
      tx.type === 'transfer'
        ? 'Transfer'
        : (tx.categoryId ? categoryMap.get(tx.categoryId) : undefined) ?? 'Uncategorized';
    const accountName = accountMap.get(tx.accountId) ?? tx.accountId;
    const toAccountName = tx.toAccountId
      ? accountMap.get(tx.toAccountId) ?? tx.toAccountId
      : '';

    const row = [
      tx.id,
      tx.dateISO,
      tx.type,
      amountInr,
      categoryName,
      accountName,
      toAccountName,
      tx.note ?? '',
    ].map(escapeCSVCell);

    lines.push(row.join(','));
  }

  return lines.join('\n');
}

export function createBackupPayload(state: FinanceState): BackupPayload {
  return {
    app: 'kft',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: state,
  };
}

export function serializeBackupJSON(state: FinanceState): string {
  return JSON.stringify(createBackupPayload(state), null, 2);
}

const VALID_ACCOUNT_TYPES = new Set<AccountType>(['bank', 'cash', 'card', 'wallet']);
const VALID_TX_TYPES = new Set<TransactionType>(['expense', 'income', 'transfer']);
const VALID_CADENCES = new Set<BillCadence>(['weekly', 'monthly', 'yearly']);
const VALID_THEMES = new Set<ThemePreference>(['system', 'light', 'dark']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type BackupParseResult =
  | {
      ok: true;
      state: FinanceState;
      summary: {
        accounts: number;
        categories: number;
        transactions: number;
        budgets: number;
        recurringBills: number;
        savingsGoals: number;
      };
    }
  | { ok: false; error: string };

export function parseAndValidateBackup(rawJson: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Selected file is not valid JSON.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const candidateData =
    (parsed.app === 'kft' || parsed.app === 'rupeeflow') && isRecord(parsed.data)
      ? parsed.data
      : parsed;

  if (!Array.isArray(candidateData.accounts) || !Array.isArray(candidateData.transactions)) {
    return {
      ok: false,
      error: 'Backup does not contain valid accounts and transactions arrays.',
    };
  }

  if (candidateData.accounts.length === 0) {
    return {
      ok: false,
      error: 'Backup must contain at least one account.',
    };
  }

  const accounts: Account[] = [];
  for (const raw of candidateData.accounts) {
    if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') {
      return { ok: false, error: 'Invalid account entry in backup file.' };
    }
    const type: AccountType = VALID_ACCOUNT_TYPES.has(raw.type as AccountType)
      ? (raw.type as AccountType)
      : 'bank';
    accounts.push({
      id: raw.id,
      name: raw.name,
      type,
      openingBalancePaise:
        typeof raw.openingBalancePaise === 'number' && Number.isFinite(raw.openingBalancePaise)
          ? Math.round(raw.openingBalancePaise)
          : 0,
      color: typeof raw.color === 'string' ? raw.color : '#0F766E',
      icon: typeof raw.icon === 'string' ? raw.icon : 'wallet',
      archived: Boolean(raw.archived),
      createdAt:
        typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    });
  }

  const accountIds = new Set(accounts.map((a) => a.id));

  const categories: Category[] = Array.isArray(candidateData.categories)
    ? candidateData.categories
        .filter((c): c is Record<string, unknown> => isRecord(c) && typeof c.id === 'string' && typeof c.name === 'string')
        .map((c) => ({
          id: String(c.id),
          name: String(c.name),
          kind: c.kind === 'income' ? 'income' : 'expense',
          icon: typeof c.icon === 'string' ? c.icon : 'pricetag',
          color: typeof c.color === 'string' ? c.color : '#64748B',
          isCustom: Boolean(c.isCustom),
        }))
    : DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
  const transactions: Transaction[] = [];
  for (const raw of candidateData.transactions) {
    if (
      !isRecord(raw) ||
      typeof raw.id !== 'string' ||
      typeof raw.dateISO !== 'string' ||
      !isValidISODate(raw.dateISO) ||
      typeof raw.accountId !== 'string' ||
      !VALID_TX_TYPES.has(raw.type as TransactionType) ||
      typeof raw.amountPaise !== 'number' ||
      !Number.isFinite(raw.amountPaise) ||
      raw.amountPaise < 0
    ) {
      return { ok: false, error: 'Invalid transaction entry in backup file.' };
    }
    if (!accountIds.has(raw.accountId)) {
      return {
        ok: false,
        error: `Transaction "${raw.id}" references unknown account "${raw.accountId}".`,
      };
    }
    if (raw.type === 'transfer') {
      if (
        typeof raw.toAccountId !== 'string' ||
        raw.toAccountId.length === 0 ||
        raw.toAccountId === raw.accountId
      ) {
        return { ok: false, error: 'Invalid transfer transaction in backup file.' };
      }
      if (!accountIds.has(raw.toAccountId)) {
        return {
          ok: false,
          error: `Transfer "${raw.id}" references unknown destination account "${raw.toAccountId}".`,
        };
      }
    }
    transactions.push({
      id: raw.id,
      type: raw.type as TransactionType,
      amountPaise: Math.round(raw.amountPaise),
      dateISO: raw.dateISO,
      accountId: raw.accountId,
      toAccountId: typeof raw.toAccountId === 'string' ? raw.toAccountId : undefined,
      categoryId: typeof raw.categoryId === 'string' ? raw.categoryId : undefined,
      note: typeof raw.note === 'string' ? raw.note : '',
      recurringBillId:
        typeof raw.recurringBillId === 'string' ? raw.recurringBillId : undefined,
      goalId: typeof raw.goalId === 'string' ? raw.goalId : undefined,
      createdAt:
        typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    });
  }

  const budgets: Budget[] = Array.isArray(candidateData.budgets)
    ? candidateData.budgets
        .filter(
          (b): b is Record<string, unknown> =>
            isRecord(b) &&
            typeof b.id === 'string' &&
            typeof b.categoryId === 'string' &&
            typeof b.monthKey === 'string' &&
            MONTH_KEY_REGEX.test(b.monthKey) &&
            typeof b.limitPaise === 'number' &&
            Number.isFinite(b.limitPaise)
        )
        .map((b) => ({
          id: String(b.id),
          categoryId: String(b.categoryId),
          monthKey: String(b.monthKey),
          limitPaise: Math.max(0, Math.round(Number(b.limitPaise))),
        }))
    : [];

  const recurringBills: RecurringBill[] = Array.isArray(candidateData.recurringBills)
    ? candidateData.recurringBills
        .filter(
          (rb): rb is Record<string, unknown> =>
            isRecord(rb) &&
            typeof rb.id === 'string' &&
            typeof rb.title === 'string' &&
            typeof rb.nextDueDateISO === 'string' &&
            isValidISODate(rb.nextDueDateISO) &&
            typeof rb.amountPaise === 'number' &&
            Number.isFinite(rb.amountPaise)
        )
        .map((rb) => ({
          id: String(rb.id),
          title: String(rb.title),
          amountPaise: Math.max(0, Math.round(Number(rb.amountPaise))),
          cadence: VALID_CADENCES.has(rb.cadence as BillCadence)
            ? (rb.cadence as BillCadence)
            : 'monthly',
          nextDueDateISO: String(rb.nextDueDateISO),
          accountId:
            typeof rb.accountId === 'string' && accountIds.has(rb.accountId)
              ? rb.accountId
              : accounts[0].id,
          categoryId:
            typeof rb.categoryId === 'string' ? rb.categoryId : 'cat_bills',
          active: rb.active !== false,
          lastPaidDateISO:
            typeof rb.lastPaidDateISO === 'string' &&
            isValidISODate(rb.lastPaidDateISO)
              ? rb.lastPaidDateISO
              : undefined,
          notes: typeof rb.notes === 'string' ? rb.notes : undefined,
        }))
    : [];

  const savingsGoals: SavingsGoal[] = Array.isArray(candidateData.savingsGoals)
    ? candidateData.savingsGoals
        .filter(
          (g): g is Record<string, unknown> =>
            isRecord(g) &&
            typeof g.id === 'string' &&
            typeof g.title === 'string' &&
            typeof g.targetPaise === 'number'
        )
        .map((g) => ({
          id: String(g.id),
          title: String(g.title),
          targetPaise: Math.max(0, Math.round(Number(g.targetPaise))),
          savedPaise:
            typeof g.savedPaise === 'number' && Number.isFinite(g.savedPaise)
              ? Math.max(0, Math.round(g.savedPaise))
              : 0,
          targetDateISO:
            typeof g.targetDateISO === 'string' && isValidISODate(g.targetDateISO)
              ? g.targetDateISO
              : undefined,
          accountId:
            typeof g.accountId === 'string' && accountIds.has(g.accountId)
              ? g.accountId
              : undefined,
          color: typeof g.color === 'string' ? g.color : '#0F766E',
          icon: typeof g.icon === 'string' ? g.icon : 'shield-checkmark',
          createdAt:
            typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
        }))
    : [];

  const themePreference: ThemePreference = VALID_THEMES.has(
    candidateData.themePreference as ThemePreference
  )
    ? (candidateData.themePreference as ThemePreference)
    : 'system';

  const restoredState: FinanceState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    themePreference,
    branding: resolveBranding(candidateData.branding),
    accounts,
    categories: categories.length > 0 ? categories : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions,
    budgets,
    recurringBills,
    savingsGoals,
    hasCompletedSetup: true,
  };

  return {
    ok: true,
    state: restoredState,
    summary: {
      accounts: restoredState.accounts.length,
      categories: restoredState.categories.length,
      transactions: restoredState.transactions.length,
      budgets: restoredState.budgets.length,
      recurringBills: restoredState.recurringBills.length,
      savingsGoals: restoredState.savingsGoals.length,
    },
  };
}
