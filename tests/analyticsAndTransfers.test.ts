import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CATEGORIES } from '../src/constants/defaults';
import { OVERALL_BUDGET_CATEGORY_ID, type Account, type Budget, type Transaction } from '../src/types/finance';
import {
  computeAccountTypeTotals,
  computeAllAccountBalances,
  computeBudgetStatuses,
  computeCategoryBreakdown,
  computeMonthCashflow,
  computeNetWorthPaise,
  computeSixMonthSeries,
  computeTopInsights,
} from '../src/utils/analytics';

const accounts: Account[] = [
  {
    id: 'acc_bank',
    name: 'Bank',
    type: 'bank',
    openingBalancePaise: 50_000_00,
    color: '#0F766E',
    icon: 'business',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc_cash',
    name: 'Cash',
    type: 'cash',
    openingBalancePaise: 2_000_00,
    color: '#15803D',
    icon: 'cash',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc_old',
    name: 'Archived Old',
    type: 'wallet',
    openingBalancePaise: 10_000_00,
    color: '#64748B',
    icon: 'wallet',
    archived: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
];

const transactions: Transaction[] = [
  {
    id: 't1',
    type: 'income',
    amountPaise: 80_000_00,
    dateISO: '2026-12-01',
    accountId: 'acc_bank',
    categoryId: 'cat_salary',
    note: 'Salary',
    createdAt: '2026-12-01T09:00:00Z',
  },
  {
    id: 't2',
    type: 'transfer',
    amountPaise: 5_000_00,
    dateISO: '2026-12-02',
    accountId: 'acc_bank',
    toAccountId: 'acc_cash',
    note: 'ATM Withdrawal',
    createdAt: '2026-12-02T10:00:00Z',
  },
  {
    id: 't3',
    type: 'expense',
    amountPaise: 4_000_00,
    dateISO: '2026-12-03',
    accountId: 'acc_bank',
    categoryId: 'cat_groceries',
    note: 'Groceries',
    createdAt: '2026-12-03T11:00:00Z',
  },
  {
    id: 't4',
    type: 'expense',
    amountPaise: 1_500_00,
    dateISO: '2026-12-04',
    accountId: 'acc_cash',
    categoryId: 'cat_food',
    note: 'Dinner',
    createdAt: '2026-12-04T19:00:00Z',
  },
];

test('account balances and net worth account for transfers without inflating cashflow', () => {
  const balances = computeAllAccountBalances(accounts, transactions);
  // Bank: 50,000 + 80,000 - 5,000 - 4,000 = 1,21,000
  assert.equal(balances.acc_bank, 1_21_000_00);
  // Cash: 2,000 + 5,000 - 1,500 = 5,500
  assert.equal(balances.acc_cash, 5_500_00);
  // Archived excluded from net worth: 1,21,000 + 5,500 = 1,26,500
  assert.equal(computeNetWorthPaise(accounts, balances), 1_26_500_00);

  const cashflow = computeMonthCashflow(transactions, '2026-12');
  assert.equal(cashflow.incomePaise, 80_000_00);
  assert.equal(cashflow.expensePaise, 5_500_00);
  assert.equal(cashflow.transferPaise, 5_000_00);
  assert.equal(cashflow.netPaise, 74_500_00);
  assert.equal(cashflow.savingsRatePercent, 93);
});

test('budget statuses compute safe, warning, and exceeded levels correctly', () => {
  const budgets: Budget[] = [
    {
      id: 'b_all',
      categoryId: OVERALL_BUDGET_CATEGORY_ID,
      monthKey: '2026-12',
      limitPaise: 10_000_00, // 5500 / 10000 -> 55% safe
    },
    {
      id: 'b_groc',
      categoryId: 'cat_groceries',
      monthKey: '2026-12',
      limitPaise: 5_000_00, // 4000 / 5000 -> 80% warning
    },
    {
      id: 'b_food',
      categoryId: 'cat_food',
      monthKey: '2026-12',
      limitPaise: 1_000_00, // 1500 / 1000 -> 150% exceeded
    },
  ];

  const statuses = computeBudgetStatuses(budgets, transactions, DEFAULT_CATEGORIES, '2026-12');
  assert.equal(statuses[0].level, 'safe');
  assert.equal(statuses[1].level, 'exceeded');
  assert.equal(statuses[2].level, 'warning');
});

test('category breakdown and 6-month series aggregate accurately', () => {
  const breakdown = computeCategoryBreakdown(
    transactions,
    DEFAULT_CATEGORIES,
    '2026-12',
    'expense'
  );
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].category.id, 'cat_groceries');
  assert.equal(breakdown[0].totalPaise, 4_000_00);

  const series = computeSixMonthSeries(transactions, '2026-12', 6);
  assert.equal(series.length, 6);
  assert.equal(series[5].monthKey, '2026-12');
  assert.equal(series[5].incomePaise, 80_000_00);
  assert.equal(series[5].expensePaise, 5_500_00);
});

test('computeAccountTypeTotals groups multiple banks, multiple wallets, and cash balances', () => {
  const multiAccounts: Account[] = [
    {
      id: 'b1',
      name: 'HDFC',
      type: 'bank',
      openingBalancePaise: 30_000_00,
      color: '#0F766E',
      icon: 'business',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'b2',
      name: 'SBI',
      type: 'bank',
      openingBalancePaise: 20_000_00,
      color: '#0D9488',
      icon: 'business',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'w1',
      name: 'UPI Lite',
      type: 'wallet',
      openingBalancePaise: 1_500_00,
      color: '#0284C7',
      icon: 'wallet',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'w2',
      name: 'Paytm',
      type: 'wallet',
      openingBalancePaise: 2_500_00,
      color: '#2563EB',
      icon: 'wallet',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'c1',
      name: 'Cash in Hand',
      type: 'cash',
      openingBalancePaise: 3_000_00,
      color: '#15803D',
      icon: 'cash',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'c_arch',
      name: 'Old Cash Jar',
      type: 'cash',
      openingBalancePaise: 9_999_00,
      color: '#64748B',
      icon: 'cash',
      archived: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  const multiTx: Transaction[] = [
    {
      id: 'm1',
      type: 'transfer',
      amountPaise: 5_000_00,
      dateISO: '2026-12-10',
      accountId: 'b1',
      toAccountId: 'b2',
      note: 'Bank to Bank',
      createdAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'm2',
      type: 'transfer',
      amountPaise: 1_000_00,
      dateISO: '2026-12-11',
      accountId: 'b2',
      toAccountId: 'w1',
      note: 'Top up Wallet 1',
      createdAt: '2026-12-11T10:00:00Z',
    },
    {
      id: 'm3',
      type: 'transfer',
      amountPaise: 2_000_00,
      dateISO: '2026-12-11',
      accountId: 'b1',
      toAccountId: 'c1',
      note: 'ATM Cash',
      createdAt: '2026-12-11T11:00:00Z',
    },
    {
      id: 'm4',
      type: 'expense',
      amountPaise: 600_00,
      dateISO: '2026-12-12',
      accountId: 'c1',
      categoryId: 'cat_food',
      note: 'Cash snacks',
      createdAt: '2026-12-12T12:00:00Z',
    },
    {
      id: 'm5',
      type: 'expense',
      amountPaise: 400_00,
      dateISO: '2026-12-12',
      accountId: 'w2',
      categoryId: 'cat_bills',
      note: 'Wallet 2 recharge',
      createdAt: '2026-12-12T13:00:00Z',
    },
  ];

  const bal = computeAllAccountBalances(multiAccounts, multiTx);
  // b1: 30k - 5k - 2k = 23k; b2: 20k + 5k - 1k = 24k -> banks total 47k
  assert.equal(bal.b1, 23_000_00);
  assert.equal(bal.b2, 24_000_00);
  // w1: 1.5k + 1k = 2.5k; w2: 2.5k - 0.4k = 2.1k -> wallets total 4.6k
  assert.equal(bal.w1, 2_500_00);
  assert.equal(bal.w2, 2_100_00);
  // c1: 3k + 2k - 0.6k = 4.4k (archived excluded)
  assert.equal(bal.c1, 4_400_00);

  const totals = computeAccountTypeTotals(multiAccounts, bal);
  assert.deepEqual(totals.bank, { count: 2, totalPaise: 47_000_00 });
  assert.deepEqual(totals.wallet, { count: 2, totalPaise: 4_600_00 });
  assert.deepEqual(totals.cash, { count: 1, totalPaise: 4_400_00 });
  assert.deepEqual(totals.card, { count: 0, totalPaise: 0 });
});

test('goal contribution transactions deduct account balance without inflating expenses or budgets', () => {
  const goalTxList: Transaction[] = [
    {
      id: 'tx_regular',
      type: 'expense',
      amountPaise: 500_00,
      dateISO: '2026-12-05',
      accountId: 'acc_bank',
      categoryId: 'cat_food',
      note: 'Dinner',
      createdAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 'tx_goal',
      type: 'expense',
      amountPaise: 10_000_00,
      dateISO: '2026-12-06',
      accountId: 'acc_bank',
      categoryId: 'cat_other_exp',
      goalId: 'goal_1',
      note: 'Saved toward Emergency Fund',
      createdAt: '2026-12-06T10:00:00Z',
    },
  ];

  const balances = computeAllAccountBalances(accounts, goalTxList);
  assert.equal(balances.acc_bank, 50_000_00 - 500_00 - 10_000_00);

  const cashflow = computeMonthCashflow(goalTxList, '2026-12');
  assert.equal(cashflow.expensePaise, 500_00);

  const testBudgets: Budget[] = [
    {
      id: 'bud_all',
      categoryId: OVERALL_BUDGET_CATEGORY_ID,
      monthKey: '2026-12',
      limitPaise: 2_000_00,
    },
    {
      id: 'bud_other',
      categoryId: 'cat_other_exp',
      monthKey: '2026-12',
      limitPaise: 1_000_00,
    },
  ];
  const statuses = computeBudgetStatuses(
    testBudgets,
    goalTxList,
    DEFAULT_CATEGORIES,
    '2026-12'
  );
  const overall = statuses.find((s) => s.isOverall);
  const other = statuses.find((s) => s.budget.id === 'bud_other');
  assert.equal(overall?.spentPaise, 500_00);
  assert.equal(other?.spentPaise, 0);

  const slices = computeCategoryBreakdown(
    goalTxList,
    DEFAULT_CATEGORIES,
    '2026-12',
    'expense'
  );
  assert.equal(slices.length, 1);
  assert.equal(slices[0].category.id, 'cat_food');

  const insights = computeTopInsights(
    goalTxList,
    DEFAULT_CATEGORIES,
    '2026-12',
    '2026-11'
  );
  assert.equal(insights.largestExpense?.id, 'tx_regular');
});
