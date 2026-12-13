import { CURRENT_SCHEMA_VERSION, DEFAULT_CATEGORIES } from '../constants/defaults';
import { OVERALL_BUDGET_CATEGORY_ID, type Account, type Budget, type FinanceState, type RecurringBill, type SavingsGoal, type Transaction } from '../types/finance';
import { addDaysISO, formatMonthLabel, getMonthKey, shiftMonthKey, todayISO } from '../utils/date';

export function createSampleFinanceState(referenceISO = todayISO()): FinanceState {
  const currentMonth = getMonthKey(referenceISO);
  const currentMonthName = formatMonthLabel(currentMonth).split(' ')[0];
  const monthStartISO = `${currentMonth}-01`;
  const parsedDay = Number(referenceISO.slice(8, 10));
  const refDay = Number.isFinite(parsedDay) && parsedDay >= 1 ? parsedDay : 1;

  const clampMonthDay = (day: number): string => {
    const safeDay = Math.max(1, Math.min(day, refDay));
    return `${currentMonth}-${String(safeDay).padStart(2, '0')}`;
  };

  const clampDaysBackInMonth = (daysBack: number): string => {
    const candidate = addDaysISO(referenceISO, -daysBack);
    return candidate < monthStartISO ? monthStartISO : candidate;
  };
  const m1 = shiftMonthKey(currentMonth, -1);
  const m2 = shiftMonthKey(currentMonth, -2);
  const m3 = shiftMonthKey(currentMonth, -3);
  const m4 = shiftMonthKey(currentMonth, -4);
  const m5 = shiftMonthKey(currentMonth, -5);

  const accounts: Account[] = [
    {
      id: 'acc_hdfc',
      name: 'HDFC Savings / UPI',
      type: 'bank',
      openingBalancePaise: 48_500_00,
      color: '#0F766E',
      icon: 'business',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'acc_sbi',
      name: 'SBI Reserve Bank',
      type: 'bank',
      openingBalancePaise: 22_000_00,
      color: '#0D9488',
      icon: 'business',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'acc_cash',
      name: 'Cash in Hand',
      type: 'cash',
      openingBalancePaise: 4_200_00,
      color: '#15803D',
      icon: 'cash',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'acc_upi_lite',
      name: 'UPI Lite Wallet',
      type: 'wallet',
      openingBalancePaise: 1_850_00,
      color: '#0284C7',
      icon: 'wallet',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'acc_paytm',
      name: 'Paytm Wallet',
      type: 'wallet',
      openingBalancePaise: 2_400_00,
      color: '#2563EB',
      icon: 'wallet',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'acc_card',
      name: 'Axis Credit Card',
      type: 'card',
      openingBalancePaise: -3_500_00,
      color: '#7C3AED',
      icon: 'card',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const tx = (
    id: string,
    type: Transaction['type'],
    amountRupees: number,
    dateISO: string,
    accountId: string,
    categoryId: string | undefined,
    note: string,
    toAccountId?: string
  ): Transaction => ({
    id,
    type,
    amountPaise: Math.round(amountRupees * 100),
    dateISO,
    accountId,
    toAccountId,
    categoryId,
    note,
    createdAt: `${dateISO}T09:00:00.000Z`,
  });

  const transactions: Transaction[] = [
    // Current month activity anchored around referenceISO
    tx('tx_cur_1', 'income', 88000, clampMonthDay(1), 'acc_hdfc', 'cat_salary', 'Monthly Salary Credit'),
    tx('tx_cur_2', 'expense', 18500, clampMonthDay(2), 'acc_hdfc', 'cat_rent', `${currentMonthName} Flat Rent`),
    tx('tx_cur_3', 'expense', 3450, clampMonthDay(3), 'acc_hdfc', 'cat_groceries', 'BigBasket Weekly Groceries'),
    tx('tx_cur_4', 'transfer', 3000, clampMonthDay(4), 'acc_hdfc', undefined, 'ATM Cash Withdrawal', 'acc_cash'),
    tx('tx_cur_5', 'expense', 640, clampMonthDay(5), 'acc_upi_lite', 'cat_food', 'Filter Coffee & Masala Dosa'),
    tx('tx_cur_6', 'expense', 2499, clampMonthDay(6), 'acc_card', 'cat_shopping', 'Running Shoes Sale'),
    tx('tx_cur_7', 'income', 14500, clampMonthDay(7), 'acc_sbi', 'cat_freelance', 'Weekend UI Consulting'),
    tx('tx_cur_8', 'expense', 1890, clampMonthDay(8), 'acc_paytm', 'cat_bills', 'Electricity + Mobile Recharge'),
    tx('tx_cur_9', 'expense', 1280, clampMonthDay(9), 'acc_cash', 'cat_transport', 'Auto, Metro & Cash Fuel'),
    tx('tx_cur_10', 'expense', 4200, clampMonthDay(10), 'acc_card', 'cat_groceries', 'DMart Monthly Staples'),
    tx('tx_cur_11', 'expense', 2850, clampDaysBackInMonth(2), 'acc_hdfc', 'cat_food', 'Dinner with Friends'),
    tx('tx_cur_12', 'expense', 950, clampDaysBackInMonth(1), 'acc_upi_lite', 'cat_health', 'Pharmacy & Vitamins'),
    tx('tx_cur_13', 'expense', 480, referenceISO, 'acc_cash', 'cat_food', 'Chai & Snacks (Cash)'),
    tx('tx_cur_14', 'transfer', 3500, clampDaysBackInMonth(1), 'acc_hdfc', undefined, 'Credit Card Bill Payment', 'acc_card'),
    tx('tx_cur_15', 'transfer', 1500, clampDaysBackInMonth(3), 'acc_sbi', undefined, 'Wallet Top-up', 'acc_paytm'),

    // Previous 5 months for 6-month trend chart
    tx('tx_m1_inc', 'income', 88000, `${m1}-01`, 'acc_hdfc', 'cat_salary', 'Monthly Salary'),
    tx('tx_m1_inc2', 'income', 6000, `${m1}-18`, 'acc_hdfc', 'cat_investments', 'Mutual Fund Dividend'),
    tx('tx_m1_exp1', 'expense', 18500, `${m1}-02`, 'acc_hdfc', 'cat_rent', 'Flat Rent'),
    tx('tx_m1_exp2', 'expense', 8900, `${m1}-11`, 'acc_hdfc', 'cat_groceries', 'Groceries & Produce'),
    tx('tx_m1_exp3', 'expense', 14200, `${m1}-20`, 'acc_card', 'cat_shopping', 'Festive Shopping'),
    tx('tx_m1_exp4', 'expense', 6400, `${m1}-25`, 'acc_hdfc', 'cat_food', 'Dining Out'),

    tx('tx_m2_inc', 'income', 85000, `${m2}-01`, 'acc_hdfc', 'cat_salary', 'Monthly Salary'),
    tx('tx_m2_exp1', 'expense', 18500, `${m2}-02`, 'acc_hdfc', 'cat_rent', 'Flat Rent'),
    tx('tx_m2_exp2', 'expense', 7800, `${m2}-10`, 'acc_hdfc', 'cat_groceries', 'Groceries'),
    tx('tx_m2_exp3', 'expense', 5100, `${m2}-16`, 'acc_card', 'cat_entertainment', 'Concert & Movies'),
    tx('tx_m2_exp4', 'expense', 4200, `${m2}-23`, 'acc_hdfc', 'cat_transport', 'Cab & Fuel'),

    tx('tx_m3_inc', 'income', 85000, `${m3}-01`, 'acc_hdfc', 'cat_salary', 'Monthly Salary'),
    tx('tx_m3_inc2', 'income', 12000, `${m3}-14`, 'acc_hdfc', 'cat_freelance', 'Freelance Audit'),
    tx('tx_m3_exp1', 'expense', 18500, `${m3}-02`, 'acc_hdfc', 'cat_rent', 'Flat Rent'),
    tx('tx_m3_exp2', 'expense', 8400, `${m3}-12`, 'acc_hdfc', 'cat_groceries', 'Groceries'),
    tx('tx_m3_exp3', 'expense', 9300, `${m3}-21`, 'acc_card', 'cat_health', 'Annual Dental Checkup'),

    tx('tx_m4_inc', 'income', 85000, `${m4}-01`, 'acc_hdfc', 'cat_salary', 'Monthly Salary'),
    tx('tx_m4_exp1', 'expense', 18500, `${m4}-02`, 'acc_hdfc', 'cat_rent', 'Flat Rent'),
    tx('tx_m4_exp2', 'expense', 7500, `${m4}-09`, 'acc_hdfc', 'cat_groceries', 'Groceries'),
    tx('tx_m4_exp3', 'expense', 6200, `${m4}-19`, 'acc_hdfc', 'cat_bills', 'Annual Broadband Plan'),

    tx('tx_m5_inc', 'income', 85000, `${m5}-01`, 'acc_hdfc', 'cat_salary', 'Monthly Salary'),
    tx('tx_m5_exp1', 'expense', 18500, `${m5}-02`, 'acc_hdfc', 'cat_rent', 'Flat Rent'),
    tx('tx_m5_exp2', 'expense', 8100, `${m5}-15`, 'acc_hdfc', 'cat_groceries', 'Groceries'),
    tx('tx_m5_exp3', 'expense', 5900, `${m5}-24`, 'acc_card', 'cat_food', 'Restaurants'),
  ];

  const budgets: Budget[] = [
    {
      id: 'bud_overall',
      categoryId: OVERALL_BUDGET_CATEGORY_ID,
      monthKey: currentMonth,
      limitPaise: 52_000_00,
    },
    {
      id: 'bud_groc',
      categoryId: 'cat_groceries',
      monthKey: currentMonth,
      limitPaise: 9_000_00,
    },
    {
      id: 'bud_food',
      categoryId: 'cat_food',
      monthKey: currentMonth,
      limitPaise: 3_500_00,
    },
    {
      id: 'bud_shop',
      categoryId: 'cat_shopping',
      monthKey: currentMonth,
      limitPaise: 5_000_00,
    },
  ];

  const recurringBills: RecurringBill[] = [
    {
      id: 'bill_wifi',
      title: 'JioFiber Broadband',
      amountPaise: 1_178_00,
      cadence: 'monthly',
      nextDueDateISO: addDaysISO(referenceISO, 2),
      accountId: 'acc_hdfc',
      categoryId: 'cat_bills',
      active: true,
      notes: '300 Mbps Home Plan',
    },
    {
      id: 'bill_power',
      title: 'BESCOM Electricity',
      amountPaise: 1_650_00,
      cadence: 'monthly',
      nextDueDateISO: addDaysISO(referenceISO, -1),
      accountId: 'acc_hdfc',
      categoryId: 'cat_bills',
      active: true,
      notes: 'Auto-reminder enabled',
    },
    {
      id: 'bill_rent',
      title: 'Apartment Rent',
      amountPaise: 18_500_00,
      cadence: 'monthly',
      nextDueDateISO: `${shiftMonthKey(currentMonth, 1)}-02`,
      accountId: 'acc_hdfc',
      categoryId: 'cat_rent',
      active: true,
      lastPaidDateISO: clampMonthDay(2),
    },
    {
      id: 'bill_ott',
      title: 'Streaming Bundle',
      amountPaise: 649_00,
      cadence: 'monthly',
      nextDueDateISO: addDaysISO(referenceISO, 9),
      accountId: 'acc_card',
      categoryId: 'cat_entertainment',
      active: true,
    },
  ];

  const savingsGoals: SavingsGoal[] = [
    {
      id: 'goal_emergency',
      title: 'Emergency Fund (6 Months)',
      targetPaise: 3_00_000_00,
      savedPaise: 1_95_000_00,
      targetDateISO: `${shiftMonthKey(currentMonth, 8)}-01`,
      accountId: 'acc_hdfc',
      color: '#0F766E',
      icon: 'shield-checkmark',
      createdAt: '2026-01-10T00:00:00.000Z',
    },
    {
      id: 'goal_trip',
      title: 'Himachal Bike Trip',
      targetPaise: 45_000_00,
      savedPaise: 31_500_00,
      targetDateISO: `${shiftMonthKey(currentMonth, 4)}-15`,
      accountId: 'acc_hdfc',
      color: '#0284C7',
      icon: 'airplane',
      createdAt: '2026-03-10T00:00:00.000Z',
    },
  ];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    themePreference: 'system',
    accounts,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions,
    budgets,
    recurringBills,
    savingsGoals,
    hasCompletedSetup: true,
  };
}
