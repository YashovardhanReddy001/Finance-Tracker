import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { ProgressBar } from '../components/ProgressBar';
import { COLOR_SWATCHES, ICON_SWATCHES } from '../constants/defaults';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import {
  OVERALL_BUDGET_CATEGORY_ID,
  type BillCadence,
  type RecurringBill,
  type SavingsGoal,
} from '../types/finance';
import { formatINR, paiseToInputString, rupeesToPaise } from '../utils/currency';
import { formatDueStatus, isValidISODate, todayISO } from '../utils/date';

type PlanningSubTab = 'budgets' | 'bills' | 'goals';

interface PlanningScreenProps {
  hideModals?: boolean;
}

export function PlanningScreen({ hideModals = false }: PlanningScreenProps = {}) {
  const insets = useSafeAreaInsets();
  const {
    state,
    palette,
    selectedMonthKey,
    setSelectedMonthKey,
    activeAccounts,
    budgetStatuses,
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
  } = useFinance();

  const [subTab, setSubTab] = useState<PlanningSubTab>('budgets');
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [confirmDeleteBudgetId, setConfirmDeleteBudgetId] = useState<string | null>(null);
  const [confirmDeleteBill, setConfirmDeleteBill] = useState(false);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false);

  useEffect(() => {
    if (hideModals) {
      setConfirmDeleteBudgetId(null);
      setConfirmDeleteBill(false);
      setConfirmDeleteGoal(false);
    }
  }, [hideModals]);

  // Budget Modal State
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetCategoryId, setBudgetCategoryId] = useState(OVERALL_BUDGET_CATEGORY_ID);
  const [budgetLimitText, setBudgetLimitText] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // Bill Modal State
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);
  const [billTitle, setBillTitle] = useState('');
  const [billAmountText, setBillAmountText] = useState('');
  const [billCadence, setBillCadence] = useState<BillCadence>('monthly');
  const [billDueISO, setBillDueISO] = useState(todayISO());
  const [billAccountId, setBillAccountId] = useState('');
  const [billCategoryId, setBillCategoryId] = useState('');
  const [billError, setBillError] = useState<string | null>(null);

  // Goal Modal State
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTargetText, setGoalTargetText] = useState('');
  const [goalSavedText, setGoalSavedText] = useState('');
  const [goalDateISO, setGoalDateISO] = useState('');
  const [goalColor, setGoalColor] = useState(COLOR_SWATCHES[0]);
  const [goalIcon, setGoalIcon] = useState('shield-checkmark');
  const [goalError, setGoalError] = useState<string | null>(null);

  // Contribute Modal State
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAmountText, setContribAmountText] = useState('');
  const [contribDeductAccount, setContribDeductAccount] = useState(false);
  const [contribAccountId, setContribAccountId] = useState('');
  const [contribError, setContribError] = useState<string | null>(null);

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'expense'),
    [state.categories]
  );

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );
  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const sortedBills = useMemo(
    () =>
      [...state.recurringBills].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.nextDueDateISO.localeCompare(b.nextDueDateISO);
      }),
    [state.recurringBills]
  );

  const monthlyBillsEstimatePaise = useMemo(() => {
    return state.recurringBills
      .filter((b) => b.active)
      .reduce((sum, b) => {
        if (b.cadence === 'monthly') return sum + b.amountPaise;
        if (b.cadence === 'weekly') return sum + Math.round(b.amountPaise * 4.33);
        return sum + Math.round(b.amountPaise / 12);
      }, 0);
  }, [state.recurringBills]);

  const goalsTotals = useMemo(() => {
    const target = state.savingsGoals.reduce((s, g) => s + g.targetPaise, 0);
    const saved = state.savingsGoals.reduce((s, g) => s + g.savedPaise, 0);
    return { target, saved };
  }, [state.savingsGoals]);

  const openBudgetModal = (categoryId?: string, existingLimitPaise?: number) => {
    setConfirmDeleteBudgetId(null);
    setBudgetCategoryId(categoryId ?? OVERALL_BUDGET_CATEGORY_ID);
    setBudgetLimitText(
      existingLimitPaise !== undefined ? paiseToInputString(existingLimitPaise) : ''
    );
    setBudgetError(null);
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = () => {
    const limitPaise = rupeesToPaise(budgetLimitText);
    if (limitPaise <= 0) {
      setBudgetError('Enter a budget limit greater than ₹0.');
      return;
    }
    upsertBudget(budgetCategoryId, selectedMonthKey, limitPaise);
    setBudgetModalOpen(false);
  };

  const handleCopyPrevMonth = () => {
    const copied = copyBudgetsFromPreviousMonth(selectedMonthKey);
    setBannerMsg(
      copied > 0
        ? `Copied ${copied} budget${copied === 1 ? '' : 's'} from last month.`
        : 'No new budgets to copy from last month.'
    );
  };

  const closeBillModal = () => {
    setConfirmDeleteBill(false);
    setBillModalOpen(false);
  };

  const openBillModal = (bill?: RecurringBill) => {
    setConfirmDeleteBill(false);
    setBillError(null);
    if (bill) {
      setEditingBill(bill);
      setBillTitle(bill.title);
      setBillAmountText(paiseToInputString(bill.amountPaise));
      setBillCadence(bill.cadence);
      setBillDueISO(bill.nextDueDateISO);
      setBillAccountId(bill.accountId);
      setBillCategoryId(bill.categoryId);
    } else {
      setEditingBill(null);
      setBillTitle('');
      setBillAmountText('');
      setBillCadence('monthly');
      setBillDueISO(todayISO());
      setBillAccountId(activeAccounts[0]?.id ?? state.accounts[0]?.id ?? '');
      setBillCategoryId(
        expenseCategories.find((c) => c.id === 'cat_bills')?.id ??
          expenseCategories[0]?.id ??
          ''
      );
    }
    setBillModalOpen(true);
  };

  const handleSaveBill = () => {
    const amountPaise = rupeesToPaise(billAmountText);
    if (!billTitle.trim()) {
      setBillError('Enter a bill or subscription name.');
      return;
    }
    if (amountPaise <= 0) {
      setBillError('Enter an amount greater than ₹0.');
      return;
    }
    if (!isValidISODate(billDueISO)) {
      setBillError('Enter due date in YYYY-MM-DD format.');
      return;
    }
    if (!billAccountId || !billCategoryId) {
      setBillError('Select an account and category.');
      return;
    }

    if (editingBill) {
      updateRecurringBill(editingBill.id, {
        title: billTitle.trim(),
        amountPaise,
        cadence: billCadence,
        nextDueDateISO: billDueISO,
        accountId: billAccountId,
        categoryId: billCategoryId,
      });
    } else {
      addRecurringBill({
        title: billTitle,
        amountPaise,
        cadence: billCadence,
        nextDueDateISO: billDueISO,
        accountId: billAccountId,
        categoryId: billCategoryId,
      });
    }
    closeBillModal();
  };

  const closeGoalModal = () => {
    setConfirmDeleteGoal(false);
    setGoalModalOpen(false);
  };

  const openGoalModal = (goal?: SavingsGoal) => {
    setConfirmDeleteGoal(false);
    setGoalError(null);
    if (goal) {
      setEditingGoal(goal);
      setGoalTitle(goal.title);
      setGoalTargetText(paiseToInputString(goal.targetPaise));
      setGoalSavedText(paiseToInputString(goal.savedPaise));
      setGoalDateISO(goal.targetDateISO ?? '');
      setGoalColor(goal.color);
      setGoalIcon(goal.icon);
    } else {
      setEditingGoal(null);
      setGoalTitle('');
      setGoalTargetText('');
      setGoalSavedText('0');
      setGoalDateISO('');
      setGoalColor(COLOR_SWATCHES[0]);
      setGoalIcon('shield-checkmark');
    }
    setGoalModalOpen(true);
  };

  const handleSaveGoal = () => {
    const targetPaise = rupeesToPaise(goalTargetText);
    const savedPaise = rupeesToPaise(goalSavedText || '0');
    if (!goalTitle.trim()) {
      setGoalError('Enter a goal title.');
      return;
    }
    if (targetPaise <= 0) {
      setGoalError('Target amount must be greater than ₹0.');
      return;
    }
    if (goalDateISO.trim() && !isValidISODate(goalDateISO.trim())) {
      setGoalError('Target date must be YYYY-MM-DD or left blank.');
      return;
    }

    if (editingGoal) {
      updateSavingsGoal(editingGoal.id, {
        title: goalTitle.trim(),
        targetPaise,
        savedPaise,
        targetDateISO: goalDateISO.trim() || undefined,
        color: goalColor,
        icon: goalIcon,
      });
    } else {
      addSavingsGoal({
        title: goalTitle,
        targetPaise,
        savedPaise,
        targetDateISO: goalDateISO.trim() || undefined,
        color: goalColor,
        icon: goalIcon,
      });
    }
    closeGoalModal();
  };

  const openContributeModal = (goal: SavingsGoal) => {
    setContribGoal(goal);
    setContribAmountText('');
    setContribDeductAccount(false);
    setContribAccountId(activeAccounts[0]?.id ?? state.accounts[0]?.id ?? '');
    setContribError(null);
  };

  const handleConfirmContribution = () => {
    if (!contribGoal) return;
    const amountPaise = rupeesToPaise(contribAmountText);
    if (amountPaise <= 0) {
      setContribError('Enter a contribution amount greater than ₹0.');
      return;
    }
    contributeToGoal(
      contribGoal.id,
      amountPaise,
      contribDeductAccount ? contribAccountId : undefined
    );
    setContribGoal(null);
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.bg }]}>
      <View style={styles.topHeader}>
        <Text style={[styles.screenTitle, { color: palette.textPrimary }]}>
          Planning
        </Text>
        <View
          style={[
            styles.subTabBar,
            { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
          ]}
        >
          {(
            [
              { id: 'budgets', label: 'Budgets' },
              { id: 'bills', label: 'Bills' },
              { id: 'goals', label: 'Goals' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  setSubTab(tab.id);
                  setBannerMsg(null);
                  setConfirmDeleteBudgetId(null);
                  setConfirmDeleteBill(false);
                  setConfirmDeleteGoal(false);
                }}
                style={[
                  styles.subTabBtn,
                  active && { backgroundColor: palette.primary },
                ]}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: active ? palette.onPrimary : palette.textSecondary },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {bannerMsg && (
          <View
            style={[
              styles.banner,
              { backgroundColor: palette.primarySoft, borderColor: palette.primary },
            ]}
          >
            <Text style={[styles.bannerText, { color: palette.primaryText }]}>
              {bannerMsg}
            </Text>
            <Pressable onPress={() => setBannerMsg(null)}>
              <Ionicons name="close" size={16} color={palette.primaryText} />
            </Pressable>
          </View>
        )}

        {subTab === 'budgets' && (
          <>
            <View style={styles.toolbarRow}>
              <MonthSwitcher
                monthKey={selectedMonthKey}
                onChange={(mk) => {
                  setConfirmDeleteBudgetId(null);
                  setSelectedMonthKey(mk);
                }}
                palette={palette}
              />
              <Pressable
                onPress={() => openBudgetModal()}
                style={[styles.addBtn, { backgroundColor: palette.primary }]}
              >
                <Ionicons name="add" size={18} color={palette.onPrimary} />
                <Text style={[styles.addBtnText, { color: palette.onPrimary }]}>
                  Set Budget
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleCopyPrevMonth}
              style={[
                styles.copyBtn,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Ionicons name="copy-outline" size={16} color={palette.primaryText} />
              <Text style={[styles.copyBtnText, { color: palette.primaryText }]}>
                Copy Limits from Previous Month
              </Text>
            </Pressable>

            {budgetStatuses.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="speedometer-outline" size={30} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                  No budgets set for this month
                </Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Set an overall monthly spend cap or per-category budgets in ₹ to get alerts at 75% and 100%.
                </Text>
              </View>
            ) : (
              budgetStatuses.map((b) => {
                const statusColor =
                  b.level === 'exceeded'
                    ? palette.danger
                    : b.level === 'warning'
                      ? palette.warning
                      : palette.income;
                const statusBg =
                  b.level === 'exceeded'
                    ? palette.dangerSoft
                    : b.level === 'warning'
                      ? palette.warningSoft
                      : palette.incomeSoft;
                const statusLabel =
                  b.level === 'exceeded'
                    ? 'Over Budget'
                    : b.level === 'warning'
                      ? 'Near Limit'
                      : 'On Track';

                return (
                  <Pressable
                    key={b.budget.id}
                    onPress={() => openBudgetModal(b.budget.categoryId, b.limitPaise)}
                    style={[
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.titleIconRow}>
                        <View
                          style={[styles.iconPill, { backgroundColor: `${b.color}20` }]}
                        >
                          <Ionicons
                            name={b.icon as keyof typeof Ionicons.glyphMap}
                            size={18}
                            color={b.color}
                          />
                        </View>
                        <View>
                          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                            {b.title}
                          </Text>
                          <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                            {formatINR(b.spentPaise)} spent of {formatINR(b.limitPaise)}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                        <Text style={[styles.statusText, { color: statusColor }]}>
                          {statusLabel}
                        </Text>
                      </View>
                    </View>

                    <ProgressBar
                      ratio={b.ratio}
                      fillColor={statusColor}
                      trackColor={palette.surfaceAlt}
                      height={10}
                    />

                    <View style={styles.cardFooter}>
                      <Text style={[styles.footerHint, { color: palette.textSecondary }]}>
                        {b.remainingPaise >= 0
                          ? `${formatINR(b.remainingPaise)} remaining`
                          : `Exceeded by ${formatINR(Math.abs(b.remainingPaise))}`}
                      </Text>
                      <Pressable
                        onPress={() => {
                          if (confirmDeleteBudgetId !== b.budget.id) {
                            setConfirmDeleteBudgetId(b.budget.id);
                            return;
                          }
                          deleteBudget(b.budget.id);
                          setConfirmDeleteBudgetId(null);
                        }}
                        style={
                          confirmDeleteBudgetId === b.budget.id
                            ? [styles.confirmDeletePill, { backgroundColor: palette.danger }]
                            : undefined
                        }
                      >
                        <Text
                          style={[
                            styles.deleteLink,
                            {
                              color:
                                confirmDeleteBudgetId === b.budget.id
                                  ? '#FFFFFF'
                                  : palette.danger,
                            },
                          ]}
                        >
                          {confirmDeleteBudgetId === b.budget.id ? 'Confirm' : 'Remove'}
                        </Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })
            )}
          </>
        )}

        {subTab === 'bills' && (
          <>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View>
                <Text style={[styles.summaryLabel, { color: palette.textMuted }]}>
                  Est. Monthly Fixed Bills
                </Text>
                <Text style={[styles.summaryAmount, { color: palette.textPrimary }]}>
                  {formatINR(monthlyBillsEstimatePaise)}
                </Text>
              </View>
              <Pressable
                onPress={() => openBillModal()}
                style={[styles.addBtn, { backgroundColor: palette.primary }]}
              >
                <Ionicons name="add" size={18} color={palette.onPrimary} />
                <Text style={[styles.addBtnText, { color: palette.onPrimary }]}>
                  Add Bill
                </Text>
              </Pressable>
            </View>

            {sortedBills.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="repeat-outline" size={30} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                  No recurring bills yet
                </Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Track rent, broadband, SIPs, electricity, and OTT subscriptions with one-tap payment logging.
                </Text>
              </View>
            ) : (
              sortedBills.map((bill) => {
                const due = formatDueStatus(bill.nextDueDateISO);
                const acc = accountMap.get(bill.accountId);
                const cat = categoryMap.get(bill.categoryId);
                const dueColor =
                  due.severity === 'overdue'
                    ? palette.danger
                    : due.severity === 'soon'
                      ? palette.warning
                      : palette.textSecondary;
                const dueBg =
                  due.severity === 'overdue'
                    ? palette.dangerSoft
                    : due.severity === 'soon'
                      ? palette.warningSoft
                      : palette.surfaceAlt;

                return (
                  <View
                    key={bill.id}
                    style={[
                      styles.card,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        opacity: bill.active ? 1 : 0.6,
                      },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.titleIconRow}>
                        <View
                          style={[
                            styles.iconPill,
                            { backgroundColor: `${cat?.color ?? palette.primary}20` },
                          ]}
                        >
                          <Ionicons
                            name={(cat?.icon as keyof typeof Ionicons.glyphMap) ?? 'flash'}
                            size={18}
                            color={cat?.color ?? palette.primary}
                          />
                        </View>
                        <View>
                          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                            {bill.title}
                          </Text>
                          <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                            {bill.cadence.toUpperCase()} · {acc?.name ?? 'Account'}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.billAmt, { color: palette.textPrimary }]}>
                        {formatINR(bill.amountPaise)}
                      </Text>
                    </View>

                    <View style={styles.billBottomRow}>
                      <View style={[styles.statusBadge, { backgroundColor: dueBg }]}>
                        <Text style={[styles.statusText, { color: dueColor }]}>
                          {bill.active ? due.label : 'Paused'}
                        </Text>
                      </View>

                      <View style={styles.billActions}>
                        <Pressable
                          onPress={() => openBillModal(bill)}
                          style={[styles.iconActionBtn, { backgroundColor: palette.surfaceAlt }]}
                        >
                          <Ionicons name="create-outline" size={16} color={palette.textSecondary} />
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            updateRecurringBill(bill.id, { active: !bill.active })
                          }
                          style={[styles.iconActionBtn, { backgroundColor: palette.surfaceAlt }]}
                        >
                          <Ionicons
                            name={bill.active ? 'pause' : 'play'}
                            size={16}
                            color={palette.textSecondary}
                          />
                        </Pressable>
                        {bill.active && (
                          <Pressable
                            onPress={() => markBillPaid(bill.id)}
                            style={[styles.payBtn, { backgroundColor: palette.primarySoft }]}
                          >
                            <Text style={[styles.payBtnText, { color: palette.primaryText }]}>
                              Mark Paid
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}

        {subTab === 'goals' && (
          <>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View>
                <Text style={[styles.summaryLabel, { color: palette.textMuted }]}>
                  Saved Across Goals
                </Text>
                <Text style={[styles.summaryAmount, { color: palette.textPrimary }]}>
                  {formatINR(goalsTotals.saved)}{' '}
                  <Text style={{ fontSize: 13, color: palette.textMuted, fontWeight: '600' }}>
                    / {formatINR(goalsTotals.target)}
                  </Text>
                </Text>
              </View>
              <Pressable
                onPress={() => openGoalModal()}
                style={[styles.addBtn, { backgroundColor: palette.primary }]}
              >
                <Ionicons name="add" size={18} color={palette.onPrimary} />
                <Text style={[styles.addBtnText, { color: palette.onPrimary }]}>
                  New Goal
                </Text>
              </Pressable>
            </View>

            {state.savingsGoals.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="flag-outline" size={30} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                  No savings goals yet
                </Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Create targets for an emergency fund, travel, gadgets, or investments and track every ₹ saved.
                </Text>
              </View>
            ) : (
              state.savingsGoals.map((goal) => {
                const ratio =
                  goal.targetPaise > 0 ? goal.savedPaise / goal.targetPaise : 0;
                const completed = goal.savedPaise >= goal.targetPaise;
                const remaining = Math.max(0, goal.targetPaise - goal.savedPaise);

                return (
                  <View
                    key={goal.id}
                    style={[
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.titleIconRow}>
                        <View
                          style={[styles.iconPill, { backgroundColor: `${goal.color}20` }]}
                        >
                          <Ionicons
                            name={goal.icon as keyof typeof Ionicons.glyphMap}
                            size={18}
                            color={goal.color}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                            {goal.title}
                          </Text>
                          <Text style={[styles.cardSub, { color: palette.textMuted }]}>
                            {formatINR(goal.savedPaise)} of {formatINR(goal.targetPaise)}
                            {goal.targetDateISO ? ` · Target ${goal.targetDateISO}` : ''}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.pctText, { color: goal.color }]}>
                        {Math.min(100, Math.round(ratio * 100))}%
                      </Text>
                    </View>

                    <ProgressBar
                      ratio={ratio}
                      fillColor={completed ? palette.income : goal.color}
                      trackColor={palette.surfaceAlt}
                      height={10}
                    />

                    <View style={styles.billBottomRow}>
                      <Text style={[styles.footerHint, { color: palette.textSecondary }]}>
                        {completed ? 'Goal reached!' : `${formatINR(remaining)} to go`}
                      </Text>
                      <View style={styles.billActions}>
                        <Pressable
                          onPress={() => openGoalModal(goal)}
                          style={[styles.iconActionBtn, { backgroundColor: palette.surfaceAlt }]}
                        >
                          <Ionicons name="create-outline" size={16} color={palette.textSecondary} />
                        </Pressable>
                        <Pressable
                          onPress={() => openContributeModal(goal)}
                          style={[styles.payBtn, { backgroundColor: palette.primarySoft }]}
                        >
                          <Text style={[styles.payBtnText, { color: palette.primaryText }]}>
                            + Contribute
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Budget Modal */}
      {budgetModalOpen && (
        <Modal
          visible={budgetModalOpen && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={() => setBudgetModalOpen(false)}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            style={styles.modalScrim}
            onPress={() => setBudgetModalOpen(false)}
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: palette.surface,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              Set Monthly Budget
            </Text>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Scope
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              <Pressable
                onPress={() => setBudgetCategoryId(OVERALL_BUDGET_CATEGORY_ID)}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      budgetCategoryId === OVERALL_BUDGET_CATEGORY_ID
                        ? palette.primarySoft
                        : palette.surfaceAlt,
                    borderColor:
                      budgetCategoryId === OVERALL_BUDGET_CATEGORY_ID
                        ? palette.primary
                        : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color:
                        budgetCategoryId === OVERALL_BUDGET_CATEGORY_ID
                          ? palette.primaryText
                          : palette.textSecondary,
                    },
                  ]}
                >
                  Overall Monthly Cap
                </Text>
              </Pressable>

              {expenseCategories.map((cat) => {
                const active = budgetCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setBudgetCategoryId(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? `${cat.color}20` : palette.surfaceAlt,
                        borderColor: active ? cat.color : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.textPrimary : palette.textSecondary },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Monthly Limit (₹)
            </Text>
            <TextInput
              value={budgetLimitText}
              onChangeText={setBudgetLimitText}
              placeholder="e.g. 15000"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            {budgetError && (
              <Text style={[styles.errorText, { color: palette.danger }]}>
                {budgetError}
              </Text>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setBudgetModalOpen(false)}
                style={[styles.cancelBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <Text style={[styles.cancelBtnText, { color: palette.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveBudget}
                style={[styles.confirmBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.confirmBtnText, { color: palette.onPrimary }]}>
                  Save Budget
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      )}

      {/* Recurring Bill Modal */}
      {billModalOpen && (
        <Modal
          visible={billModalOpen && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={closeBillModal}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable style={styles.modalScrim} onPress={closeBillModal} />
          <ScrollView
            style={[styles.modalScrollCard, { backgroundColor: palette.surface }]}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              gap: spacing.md,
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.md,
            }}
          >
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              {editingBill ? 'Edit Recurring Bill' : 'New Recurring Bill'}
            </Text>

            <TextInput
              value={billTitle}
              onChangeText={setBillTitle}
              placeholder="Bill or subscription name (e.g. JioFiber)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <TextInput
              value={billAmountText}
              onChangeText={setBillAmountText}
              placeholder="Amount in ₹ (e.g. 1178)"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Cadence
            </Text>
            <View style={styles.cadenceRow}>
              {(['weekly', 'monthly', 'yearly'] as BillCadence[]).map((c) => {
                const active = billCadence === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setBillCadence(c)}
                    style={[
                      styles.cadenceChip,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.primaryText : palette.textSecondary },
                      ]}
                    >
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Next Due Date (YYYY-MM-DD)
            </Text>
            <TextInput
              value={billDueISO}
              onChangeText={setBillDueISO}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Pay From Account
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              {state.accounts.map((acc) => {
                const active = billAccountId === acc.id;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setBillAccountId(acc.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.primaryText : palette.textSecondary },
                      ]}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Category
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              {expenseCategories.map((cat) => {
                const active = billCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setBillCategoryId(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? `${cat.color}20` : palette.surfaceAlt,
                        borderColor: active ? cat.color : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.textPrimary : palette.textSecondary },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {billError && (
              <Text style={[styles.errorText, { color: palette.danger }]}>
                {billError}
              </Text>
            )}

            <View style={styles.modalActions}>
              {editingBill && (
                <Pressable
                  onPress={() => {
                    if (!confirmDeleteBill) {
                      setConfirmDeleteBill(true);
                      return;
                    }
                    deleteRecurringBill(editingBill.id);
                    closeBillModal();
                  }}
                  style={[
                    styles.cancelBtn,
                    {
                      backgroundColor: confirmDeleteBill
                        ? palette.danger
                        : palette.dangerSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.cancelBtnText,
                      { color: confirmDeleteBill ? '#FFFFFF' : palette.danger },
                    ]}
                  >
                    {confirmDeleteBill ? 'Confirm' : 'Delete'}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={closeBillModal}
                style={[styles.cancelBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <Text style={[styles.cancelBtnText, { color: palette.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveBill}
                style={[styles.confirmBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.confirmBtnText, { color: palette.onPrimary }]}>
                  Save Bill
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      )}

      {/* Savings Goal Modal */}
      {goalModalOpen && (
        <Modal
          visible={goalModalOpen && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={closeGoalModal}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable style={styles.modalScrim} onPress={closeGoalModal} />
          <ScrollView
            style={[styles.modalScrollCard, { backgroundColor: palette.surface }]}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              gap: spacing.md,
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.md,
            }}
          >
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              {editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
            </Text>

            <TextInput
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder="Goal title (e.g. Emergency Fund)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <TextInput
              value={goalTargetText}
              onChangeText={setGoalTargetText}
              placeholder="Target amount in ₹"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <TextInput
              value={goalSavedText}
              onChangeText={setGoalSavedText}
              placeholder="Already saved in ₹ (optional)"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <TextInput
              value={goalDateISO}
              onChangeText={setGoalDateISO}
              placeholder="Target date YYYY-MM-DD (optional)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Color & Icon
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              {COLOR_SWATCHES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setGoalColor(c)}
                  style={[
                    styles.swatchDot,
                    {
                      backgroundColor: c,
                      borderWidth: goalColor === c ? 3 : 0,
                      borderColor: palette.textPrimary,
                    },
                  ]}
                />
              ))}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              {ICON_SWATCHES.slice(0, 10).map((ic) => (
                <Pressable
                  key={ic}
                  onPress={() => setGoalIcon(ic)}
                  style={[
                    styles.iconOption,
                    {
                      backgroundColor:
                        goalIcon === ic ? palette.primarySoft : palette.surfaceAlt,
                      borderColor: goalIcon === ic ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Ionicons name={ic as keyof typeof Ionicons.glyphMap} size={18} color={goalColor} />
                </Pressable>
              ))}
            </ScrollView>

            {goalError && (
              <Text style={[styles.errorText, { color: palette.danger }]}>
                {goalError}
              </Text>
            )}

            <View style={styles.modalActions}>
              {editingGoal && (
                <Pressable
                  onPress={() => {
                    if (!confirmDeleteGoal) {
                      setConfirmDeleteGoal(true);
                      return;
                    }
                    deleteSavingsGoal(editingGoal.id);
                    closeGoalModal();
                  }}
                  style={[
                    styles.cancelBtn,
                    {
                      backgroundColor: confirmDeleteGoal
                        ? palette.danger
                        : palette.dangerSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.cancelBtnText,
                      { color: confirmDeleteGoal ? '#FFFFFF' : palette.danger },
                    ]}
                  >
                    {confirmDeleteGoal ? 'Confirm' : 'Delete'}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={closeGoalModal}
                style={[styles.cancelBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <Text style={[styles.cancelBtnText, { color: palette.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveGoal}
                style={[styles.confirmBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.confirmBtnText, { color: palette.onPrimary }]}>
                  Save Goal
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      )}

      {/* Contribute to Goal Modal */}
      {Boolean(contribGoal) && (
        <Modal
          visible={Boolean(contribGoal) && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={() => setContribGoal(null)}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable style={styles.modalScrim} onPress={() => setContribGoal(null)} />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: palette.surface,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              Add to {contribGoal?.title}
            </Text>

            <TextInput
              value={contribAmountText}
              onChangeText={setContribAmountText}
              placeholder="Amount in ₹"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <View style={styles.cadenceRow}>
              {[1000, 2500, 5000].map((amt) => (
                <Pressable
                  key={amt}
                  onPress={() => {
                    const next = rupeesToPaise(contribAmountText) + amt * 100;
                    setContribAmountText(paiseToInputString(next));
                  }}
                  style={[
                    styles.cadenceChip,
                    { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.chipText, { color: palette.primaryText }]}>
                    +₹{amt.toLocaleString('en-IN')}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: palette.textSecondary }]}>
                Also deduct from an account balance
              </Text>
              <Switch
                value={contribDeductAccount}
                onValueChange={setContribDeductAccount}
                trackColor={{ false: palette.border, true: palette.primarySoft }}
                thumbColor={contribDeductAccount ? palette.primary : palette.textMuted}
              />
            </View>

            {contribDeductAccount && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalChips}
              >
                {activeAccounts.map((acc) => {
                  const active = contribAccountId === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => setContribAccountId(acc.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.primaryText : palette.textSecondary },
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {contribError && (
              <Text style={[styles.errorText, { color: palette.danger }]}>
                {contribError}
              </Text>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setContribGoal(null)}
                style={[styles.cancelBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <Text style={[styles.cancelBtnText, { color: palette.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmContribution}
                style={[styles.confirmBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.confirmBtnText, { color: palette.onPrimary }]}>
                  Add Savings
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  screenTitle: { fontSize: 24, fontWeight: '800' },
  subTabBar: {
    flexDirection: 'row',
    borderRadius: radii.full,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    height: 36,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTabText: { fontSize: 13, fontWeight: '700' },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: 28,
    gap: spacing.md,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.sm,
  },
  bannerText: { fontSize: 13, fontWeight: '700', flex: 1 },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
  },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  copyBtnText: { fontSize: 13, fontWeight: '700' },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  iconPill: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSub: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  statusText: { fontSize: 11, fontWeight: '700' },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerHint: { fontSize: 12, fontWeight: '600' },
  deleteLink: { fontSize: 12, fontWeight: '700' },
  confirmDeletePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  summaryLabel: { fontSize: 12, fontWeight: '600' },
  summaryAmount: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  billAmt: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  billBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  billActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtn: {
    paddingHorizontal: spacing.md,
    height: 34,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnText: { fontSize: 12, fontWeight: '800' },
  pctText: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  emptyCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
  },
  modalScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    overflow: 'hidden',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalScrollCard: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '85%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  horizontalChips: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    height: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  input: {
    width: '100%',
    minWidth: 0,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  cadenceRow: { flexDirection: 'row', gap: spacing.sm },
  cadenceChip: {
    flex: 1,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  iconOption: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  switchLabel: { fontSize: 13, fontWeight: '600', flex: 1 },
  errorText: { fontSize: 13, fontWeight: '600' },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelBtn: {
    height: 46,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700' },
  confirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { fontSize: 14, fontWeight: '800' },
});
