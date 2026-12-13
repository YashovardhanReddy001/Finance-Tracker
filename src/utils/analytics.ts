import {
  OVERALL_BUDGET_CATEGORY_ID,
  type Account,
  type AccountType,
  type Budget,
  type Category,
  type Transaction,
} from '../types/finance';
import { formatMonthLabel, getMonthKey, getRecentMonthKeys } from './date';

export function computeAllAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    balances[acc.id] = acc.openingBalancePaise;
  }

  for (const tx of transactions) {
    if (tx.type === 'income') {
      if (tx.accountId in balances) {
        balances[tx.accountId] += tx.amountPaise;
      }
    } else if (tx.type === 'expense') {
      if (tx.accountId in balances) {
        balances[tx.accountId] -= tx.amountPaise;
      }
    } else if (tx.type === 'transfer') {
      if (tx.accountId in balances) {
        balances[tx.accountId] -= tx.amountPaise;
      }
      if (tx.toAccountId && tx.toAccountId in balances) {
        balances[tx.toAccountId] += tx.amountPaise;
      }
    }
  }

  return balances;
}

export function computeNetWorthPaise(
  accounts: Account[],
  balances: Record<string, number>
): number {
  return accounts
    .filter((acc) => !acc.archived)
    .reduce((sum, acc) => sum + (balances[acc.id] ?? acc.openingBalancePaise), 0);
}

export type AccountTypeTotals = Record<
  AccountType,
  { count: number; totalPaise: number }
>;

export function computeAccountTypeTotals(
  accounts: Account[],
  balances: Record<string, number>
): AccountTypeTotals {
  const totals: AccountTypeTotals = {
    bank: { count: 0, totalPaise: 0 },
    wallet: { count: 0, totalPaise: 0 },
    cash: { count: 0, totalPaise: 0 },
    card: { count: 0, totalPaise: 0 },
  };

  for (const acc of accounts) {
    if (acc.archived) continue;
    totals[acc.type].count += 1;
    totals[acc.type].totalPaise += balances[acc.id] ?? acc.openingBalancePaise;
  }

  return totals;
}

export function isGoalContribution(tx: Transaction): boolean {
  return Boolean(tx.goalId);
}

export interface MonthCashflow {
  monthKey: string;
  incomePaise: number;
  expensePaise: number;
  netPaise: number;
  transferPaise: number;
  savingsRatePercent: number;
  transactionCount: number;
}

export function computeMonthCashflow(
  transactions: Transaction[],
  monthKey: string
): MonthCashflow {
  let incomePaise = 0;
  let expensePaise = 0;
  let transferPaise = 0;
  let transactionCount = 0;

  for (const tx of transactions) {
    if (getMonthKey(tx.dateISO) !== monthKey) continue;
    transactionCount += 1;
    if (tx.type === 'income') {
      incomePaise += tx.amountPaise;
    } else if (tx.type === 'expense') {
      if (!isGoalContribution(tx)) {
        expensePaise += tx.amountPaise;
      }
    } else if (tx.type === 'transfer') {
      transferPaise += tx.amountPaise;
    }
  }

  const netPaise = incomePaise - expensePaise;
  const savingsRatePercent =
    incomePaise > 0 ? Math.round((netPaise / incomePaise) * 100) : 0;

  return {
    monthKey,
    incomePaise,
    expensePaise,
    netPaise,
    transferPaise,
    savingsRatePercent,
    transactionCount,
  };
}

export interface CategorySlice {
  category: Category;
  totalPaise: number;
  percentage: number;
  count: number;
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  monthKey: string,
  kind: 'expense' | 'income' = 'expense'
): CategorySlice[] {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, { totalPaise: number; count: number }>();

  let grandTotal = 0;
  for (const tx of transactions) {
    if (tx.type !== kind || getMonthKey(tx.dateISO) !== monthKey) continue;
    if (kind === 'expense' && isGoalContribution(tx)) continue;
    const catId = tx.categoryId ?? 'unknown';
    const current = totals.get(catId) ?? { totalPaise: 0, count: 0 };
    current.totalPaise += tx.amountPaise;
    current.count += 1;
    totals.set(catId, current);
    grandTotal += tx.amountPaise;
  }

  const slices: CategorySlice[] = [];
  for (const [catId, data] of totals.entries()) {
    const category = categoryMap.get(catId) ?? {
      id: catId,
      name: 'Uncategorized',
      kind,
      icon: 'pricetag',
      color: '#64748B',
    };
    slices.push({
      category,
      totalPaise: data.totalPaise,
      count: data.count,
      percentage: grandTotal > 0 ? (data.totalPaise / grandTotal) * 100 : 0,
    });
  }

  return slices.sort((a, b) => b.totalPaise - a.totalPaise);
}

export type BudgetAlertLevel = 'safe' | 'warning' | 'exceeded';

export interface BudgetStatus {
  budget: Budget;
  title: string;
  icon: string;
  color: string;
  isOverall: boolean;
  spentPaise: number;
  limitPaise: number;
  remainingPaise: number;
  ratio: number;
  level: BudgetAlertLevel;
}

export function computeBudgetStatuses(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[],
  monthKey: string
): BudgetStatus[] {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const spendByCategory = new Map<string, number>();
  let totalMonthExpense = 0;

  for (const tx of transactions) {
    if (
      tx.type !== 'expense' ||
      isGoalContribution(tx) ||
      getMonthKey(tx.dateISO) !== monthKey
    ) {
      continue;
    }
    totalMonthExpense += tx.amountPaise;
    if (tx.categoryId) {
      spendByCategory.set(
        tx.categoryId,
        (spendByCategory.get(tx.categoryId) ?? 0) + tx.amountPaise
      );
    }
  }

  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey);

  return monthBudgets
    .map((budget): BudgetStatus => {
      const isOverall = budget.categoryId === OVERALL_BUDGET_CATEGORY_ID;
      const cat = isOverall ? undefined : categoryMap.get(budget.categoryId);
      const spentPaise = isOverall
        ? totalMonthExpense
        : spendByCategory.get(budget.categoryId) ?? 0;
      const limitPaise = Math.max(0, budget.limitPaise);
      const remainingPaise = limitPaise - spentPaise;
      const ratio = limitPaise > 0 ? spentPaise / limitPaise : spentPaise > 0 ? 1 : 0;

      let level: BudgetAlertLevel = 'safe';
      if (ratio >= 1) {
        level = 'exceeded';
      } else if (ratio >= 0.75) {
        level = 'warning';
      }

      return {
        budget,
        title: isOverall ? 'Overall Monthly Budget' : cat?.name ?? 'Category Budget',
        icon: isOverall ? 'shield-checkmark' : cat?.icon ?? 'pricetag',
        color: isOverall ? '#0F766E' : cat?.color ?? '#64748B',
        isOverall,
        spentPaise,
        limitPaise,
        remainingPaise,
        ratio,
        level,
      };
    })
    .sort((a, b) => {
      if (a.isOverall && !b.isOverall) return -1;
      if (!a.isOverall && b.isOverall) return 1;
      return b.ratio - a.ratio;
    });
}

export interface MonthlyBarPoint {
  monthKey: string;
  label: string;
  incomePaise: number;
  expensePaise: number;
}

export function computeSixMonthSeries(
  transactions: Transaction[],
  endMonthKey: string,
  monthsCount = 6
): MonthlyBarPoint[] {
  const keys = getRecentMonthKeys(endMonthKey, monthsCount);
  const buckets = new Map<string, { incomePaise: number; expensePaise: number }>();
  for (const key of keys) {
    buckets.set(key, { incomePaise: 0, expensePaise: 0 });
  }

  for (const tx of transactions) {
    const mk = getMonthKey(tx.dateISO);
    const bucket = buckets.get(mk);
    if (!bucket) continue;
    if (tx.type === 'income') bucket.incomePaise += tx.amountPaise;
    if (tx.type === 'expense' && !isGoalContribution(tx)) {
      bucket.expensePaise += tx.amountPaise;
    }
  }

  return keys.map((key) => {
    const data = buckets.get(key) ?? { incomePaise: 0, expensePaise: 0 };
    return {
      monthKey: key,
      label: formatMonthLabel(key, true).split(' ')[0],
      incomePaise: data.incomePaise,
      expensePaise: data.expensePaise,
    };
  });
}

export interface MonthInsights {
  largestExpense: Transaction | null;
  topCategory: CategorySlice | null;
  previousMonthExpensePaise: number;
  expenseChangePercent: number | null;
}

export function computeTopInsights(
  transactions: Transaction[],
  categories: Category[],
  monthKey: string,
  prevMonthKey: string
): MonthInsights {
  const breakdown = computeCategoryBreakdown(transactions, categories, monthKey, 'expense');
  let largestExpense: Transaction | null = null;
  let currentExpense = 0;
  let prevExpense = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || isGoalContribution(tx)) continue;
    const mk = getMonthKey(tx.dateISO);
    if (mk === monthKey) {
      currentExpense += tx.amountPaise;
      if (!largestExpense || tx.amountPaise > largestExpense.amountPaise) {
        largestExpense = tx;
      }
    } else if (mk === prevMonthKey) {
      prevExpense += tx.amountPaise;
    }
  }

  const expenseChangePercent =
    prevExpense > 0 ? Math.round(((currentExpense - prevExpense) / prevExpense) * 100) : null;

  return {
    largestExpense,
    topCategory: breakdown[0] ?? null,
    previousMonthExpensePaise: prevExpense,
    expenseChangePercent,
  };
}
