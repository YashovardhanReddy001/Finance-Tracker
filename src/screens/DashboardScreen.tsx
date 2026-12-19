import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandAvatar } from '../components/BrandAvatar';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { ProgressBar } from '../components/ProgressBar';
import { TransactionRow } from '../components/TransactionRow';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import type { AppTab, Transaction, TransactionType } from '../types/finance';
import { buildQueryReply, parseFinanceMessage } from '../utils/chatParser';
import { formatINR } from '../utils/currency';
import { formatDateHeader, formatDueStatus, getMonthKey } from '../utils/date';

interface DashboardScreenProps {
  onOpenQuickAdd: (initialType?: TransactionType, initialAccountId?: string) => void;
  onOpenChat: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigateTab: (tab: AppTab) => void;
}

interface QuickChatFeedback {
  ok: boolean;
  text: string;
  tx?: Transaction;
}

export function DashboardScreen({
  onOpenQuickAdd,
  onOpenChat,
  onEditTransaction,
  onNavigateTab,
}: DashboardScreenProps) {
  const {
    state,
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
    activeAccounts,
    primaryCashAccountId,
    balances,
    accountTypeTotals,
    netWorthPaise,
    monthCashflow,
    budgetStatuses,
    addTransaction,
    deleteTransaction,
    markBillPaid,
    loadSampleData,
  } = useFinance();

  const [chatInput, setChatInput] = useState('');
  const [chatFeedback, setChatFeedback] = useState<QuickChatFeedback | null>(null);

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );
  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const attentionBudgets = useMemo(() => {
    const flagged = budgetStatuses.filter((b) => b.level !== 'safe');
    if (flagged.length > 0) return flagged.slice(0, 3);
    return budgetStatuses.slice(0, 2);
  }, [budgetStatuses]);

  const upcomingBills = useMemo(() => {
    return [...state.recurringBills]
      .filter((b) => b.active)
      .sort((a, b) => a.nextDueDateISO.localeCompare(b.nextDueDateISO))
      .slice(0, 3);
  }, [state.recurringBills]);

  const recentTransactions = useMemo(() => {
    const inMonth = state.transactions.filter(
      (t) => getMonthKey(t.dateISO) === selectedMonthKey
    );
    const source = inMonth.length > 0 ? inMonth : state.transactions;
    return [...source]
      .sort(
        (a, b) =>
          b.dateISO.localeCompare(a.dateISO) ||
          b.createdAt.localeCompare(a.createdAt)
      )
      .slice(0, 5);
  }, [state.transactions, selectedMonthKey]);

  const showEmptyStarter = state.transactions.length === 0;

  const handleQuickChatSubmit = () => {
    const text = chatInput.trim();
    if (!text) return;
    setChatInput('');

    const parsed = parseFinanceMessage(text, state.accounts, state.categories);
    if (parsed.kind === 'error') {
      setChatFeedback({ ok: false, text: parsed.message });
      return;
    }

    if (parsed.kind === 'query') {
      const reply = buildQueryReply(
        parsed.queryType,
        state.accounts,
        balances,
        state.transactions,
        parsed.accountId
      );
      setChatFeedback({ ok: true, text: reply });
      return;
    }

    const created = addTransaction({
      type: parsed.type,
      amountPaise: parsed.amountPaise,
      dateISO: parsed.dateISO,
      accountId: parsed.accountId,
      toAccountId: parsed.toAccountId,
      categoryId: parsed.categoryId,
      note: parsed.note,
    });

    const accName = accountMap.get(created.accountId)?.name ?? 'Account';
    const toName = created.toAccountId
      ? accountMap.get(created.toAccountId)?.name ?? 'Account'
      : '';
    const catName = created.categoryId
      ? categoryMap.get(created.categoryId)?.name ?? 'Uncategorized'
      : 'Transfer';

    const msg =
      created.type === 'transfer'
        ? `Logged Transfer · ${formatINR(created.amountPaise)} (${accName} → ${toName})`
        : `Logged ${created.type === 'income' ? 'Income' : 'Expense'} · ${formatINR(created.amountPaise)} · ${created.note} (${catName} · ${accName} · ${formatDateHeader(created.dateISO)})`;

    setChatFeedback({ ok: true, text: msg, tx: created });
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Header */}
      <View style={styles.topRow}>
        <Pressable
          accessibilityLabel="Customize app name and avatar"
          onPress={() => onNavigateTab('settings')}
          style={styles.brandRow}
          hitSlop={4}
        >
          <BrandAvatar
            branding={branding}
            size={38}
            borderRadius={10}
            borderColor={palette.border}
          />
          <View style={styles.brandBlock}>
            <Text
              style={[styles.brandName, { color: palette.textPrimary }]}
              numberOfLines={1}
            >
              {branding.appName}
            </Text>
            {branding.appSubtitle.length > 0 && (
              <Text
                style={[styles.brandSub, { color: palette.textMuted }]}
                numberOfLines={1}
              >
                {branding.appSubtitle}
              </Text>
            )}
          </View>
        </Pressable>
        <MonthSwitcher
          monthKey={selectedMonthKey}
          onChange={setSelectedMonthKey}
          palette={palette}
        />
      </View>

      {storageError && (
        <View
          style={[
            styles.storageErrorBanner,
            { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
          ]}
        >
          <View style={styles.storageErrorTop}>
            <Ionicons name="alert-circle" size={18} color={palette.danger} />
            <Text style={[styles.storageErrorText, { color: palette.danger }]}>
              {storageError}
            </Text>
            {storageErrorKind !== 'load' && !isSaveBlocked && (
              <Pressable
                accessibilityLabel="Dismiss storage error"
                onPress={clearStorageError}
              >
                <Ionicons name="close" size={18} color={palette.danger} />
              </Pressable>
            )}
          </View>
          <View style={styles.chatFeedbackActions}>
            <Pressable
              onPress={() => {
                if (storageErrorKind === 'load' || isSaveBlocked) {
                  void retryLoadStorage();
                } else {
                  void retrySaveStorage();
                }
              }}
              style={[
                styles.feedbackBtn,
                { backgroundColor: palette.surface, borderColor: palette.danger },
              ]}
            >
              <Text style={[styles.feedbackBtnText, { color: palette.danger }]}>
                {storageErrorKind === 'load' || isSaveBlocked
                  ? 'Retry Load'
                  : 'Retry Save'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onNavigateTab('settings')}
              style={[
                styles.feedbackBtn,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.feedbackBtnText, { color: palette.textPrimary }]}>
                Backup & Reset
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Conversational Quick-Log Bar */}
      <View
        style={[
          styles.chatBar,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Ionicons
          name="chatbubble-ellipses-outline"
          size={18}
          color={palette.primary}
        />
        <TextInput
          value={chatInput}
          onChangeText={setChatInput}
          placeholder='Say "spent 30 rupees on chips"'
          placeholderTextColor={palette.textMuted}
          returnKeyType="send"
          onSubmitEditing={handleQuickChatSubmit}
          style={[styles.chatBarInput, { color: palette.textPrimary }]}
        />
        <Pressable
          accessibilityLabel="Log message"
          onPress={handleQuickChatSubmit}
          style={[styles.chatSendBtn, { backgroundColor: palette.primary }]}
        >
          <Ionicons name="arrow-up" size={16} color={palette.onPrimary} />
        </Pressable>
        <Pressable
          accessibilityLabel="Open chat assistant"
          onPress={onOpenChat}
          style={[styles.chatExpandBtn, { backgroundColor: palette.primarySoft }]}
        >
          <Text style={[styles.chatExpandText, { color: palette.primaryText }]}>
            Chat
          </Text>
        </Pressable>
      </View>

      {chatFeedback && (
        <View
          style={[
            styles.chatFeedbackBox,
            {
              backgroundColor: chatFeedback.ok
                ? palette.surface
                : palette.dangerSoft,
              borderColor: chatFeedback.ok ? palette.primary : palette.danger,
            },
          ]}
        >
          <View style={styles.chatFeedbackTop}>
            <Text
              style={[
                styles.chatFeedbackText,
                {
                  color: chatFeedback.ok ? palette.textPrimary : palette.danger,
                },
              ]}
            >
              {chatFeedback.text}
            </Text>
            <Pressable onPress={() => setChatFeedback(null)}>
              <Ionicons
                name="close"
                size={16}
                color={chatFeedback.ok ? palette.textMuted : palette.danger}
              />
            </Pressable>
          </View>
          {chatFeedback.tx && (
            <View style={styles.chatFeedbackActions}>
              <Pressable
                onPress={() => onEditTransaction(chatFeedback.tx!)}
                style={[
                  styles.feedbackBtn,
                  { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.feedbackBtnText, { color: palette.primaryText }]}>
                  Edit
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  deleteTransaction(chatFeedback.tx!.id);
                  setChatFeedback(null);
                }}
                style={[
                  styles.feedbackBtn,
                  { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
                ]}
              >
                <Text style={[styles.feedbackBtnText, { color: palette.danger }]}>
                  Undo
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Net Worth & Cashflow Hero */}
      <View style={[styles.heroCard, { backgroundColor: palette.heroBg }]}>
        <View style={styles.heroTopRow}>
          <View>
            <Text style={[styles.heroLabel, { color: palette.heroMuted }]}>
              Total Net Worth
            </Text>
            <Text style={[styles.heroAmount, { color: palette.heroText }]}>
              {formatINR(netWorthPaise)}
            </Text>
          </View>
          <View style={[styles.savingsPill, { backgroundColor: palette.heroSurface }]}>
            <Text style={[styles.savingsPillText, { color: palette.heroText }]}>
              {monthCashflow.incomePaise > 0
                ? `${monthCashflow.savingsRatePercent}% saved`
                : 'INR Ledger'}
            </Text>
          </View>
        </View>

        <View style={styles.heroMetricsRow}>
          <View style={[styles.heroMetricBox, { backgroundColor: palette.heroSurface }]}>
            <Text style={[styles.metricCaption, { color: palette.heroMuted }]}>
              Income
            </Text>
            <Text style={[styles.metricValue, { color: '#86EFAC' }]}>
              {formatINR(monthCashflow.incomePaise)}
            </Text>
          </View>
          <View style={[styles.heroMetricBox, { backgroundColor: palette.heroSurface }]}>
            <Text style={[styles.metricCaption, { color: palette.heroMuted }]}>
              Expense
            </Text>
            <Text style={[styles.metricValue, { color: '#FDA4AF' }]}>
              {formatINR(monthCashflow.expensePaise)}
            </Text>
          </View>
          <View style={[styles.heroMetricBox, { backgroundColor: palette.heroSurface }]}>
            <Text style={[styles.metricCaption, { color: palette.heroMuted }]}>
              Net
            </Text>
            <Text style={[styles.metricValue, { color: palette.heroText }]}>
              {formatINR(monthCashflow.netPaise, { showSign: true })}
            </Text>
          </View>
        </View>

        <View style={styles.quickActionRow}>
          <Pressable
            onPress={() => onOpenQuickAdd('expense')}
            style={[styles.quickBtn, { backgroundColor: palette.heroSurface }]}
          >
            <Ionicons name="remove-circle-outline" size={16} color="#FDA4AF" />
            <Text style={[styles.quickBtnText, { color: palette.heroText }]}>
              Expense
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onOpenQuickAdd('income')}
            style={[styles.quickBtn, { backgroundColor: palette.heroSurface }]}
          >
            <Ionicons name="add-circle-outline" size={16} color="#86EFAC" />
            <Text style={[styles.quickBtnText, { color: palette.heroText }]}>
              Income
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onOpenQuickAdd('transfer')}
            style={[styles.quickBtn, { backgroundColor: palette.heroSurface }]}
          >
            <Ionicons name="swap-horizontal" size={16} color="#7DD3FC" />
            <Text style={[styles.quickBtnText, { color: palette.heroText }]}>
              Transfer
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Money Buckets: Banks, Wallets & Cash */}
      <View style={styles.bucketRow}>
        <Pressable
          onPress={() => onNavigateTab('settings')}
          style={[
            styles.bucketCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.bucketHeader}>
            <Ionicons name="business" size={14} color={palette.primary} />
            <Text style={[styles.bucketLabel, { color: palette.textMuted }]}>
              Banks ({accountTypeTotals.bank.count})
            </Text>
          </View>
          <Text
            style={[styles.bucketAmount, { color: palette.textPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatINR(accountTypeTotals.bank.totalPaise)}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigateTab('settings')}
          style={[
            styles.bucketCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.bucketHeader}>
            <Ionicons name="wallet" size={14} color={palette.transfer} />
            <Text style={[styles.bucketLabel, { color: palette.textMuted }]}>
              Wallets ({accountTypeTotals.wallet.count})
            </Text>
          </View>
          <Text
            style={[styles.bucketAmount, { color: palette.textPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatINR(accountTypeTotals.wallet.totalPaise)}
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            primaryCashAccountId
              ? onOpenQuickAdd('expense', primaryCashAccountId)
              : onNavigateTab('settings')
          }
          style={[
            styles.bucketCard,
            { backgroundColor: palette.surface, borderColor: palette.income },
          ]}
        >
          <View style={styles.bucketHeader}>
            <Ionicons name="cash" size={14} color={palette.income} />
            <Text style={[styles.bucketLabel, { color: palette.income }]}>
              Cash · +Log
            </Text>
          </View>
          <Text
            style={[styles.bucketAmount, { color: palette.textPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatINR(accountTypeTotals.cash.totalPaise)}
          </Text>
        </Pressable>
      </View>

      {/* Starter Banner when empty */}
      {showEmptyStarter && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.starterHeader}>
            <View style={[styles.starterIcon, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="sparkles" size={20} color={palette.primaryText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                Ready to track your finances
              </Text>
              <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                Log your first transaction with + or load sample INR data to preview charts, budgets, and recurring bills.
              </Text>
            </View>
          </View>
          <View style={styles.starterActions}>
            <Pressable
              onPress={loadSampleData}
              style={[
                styles.secondaryActionBtn,
                { backgroundColor: palette.primarySoft, borderColor: palette.primary },
              ]}
            >
              <Text style={[styles.secondaryActionText, { color: palette.primaryText }]}>
                Load Sample INR Data
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onOpenQuickAdd('expense')}
              style={[styles.primaryActionBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={[styles.primaryActionText, { color: palette.onPrimary }]}>
                Log Expense
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Accounts Strip */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Accounts & Wallets
        </Text>
        <Pressable onPress={() => onNavigateTab('settings')}>
          <Text style={[styles.linkText, { color: palette.primaryText }]}>Manage</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.accountsStrip}
      >
        {activeAccounts.map((acc) => {
          const bal = balances[acc.id] ?? acc.openingBalancePaise;
          return (
            <Pressable
              key={acc.id}
              onPress={() => onOpenQuickAdd('expense', acc.id)}
              style={[
                styles.accountCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.accountCardTop}>
                <View style={[styles.accountDot, { backgroundColor: `${acc.color}20` }]}>
                  <Ionicons
                    name={acc.icon as keyof typeof Ionicons.glyphMap}
                    size={18}
                    color={acc.color}
                  />
                </View>
                <Text
                  style={[styles.accountType, { color: palette.textMuted }]}
                  numberOfLines={1}
                >
                  {acc.type.toUpperCase()}
                </Text>
              </View>
              <Text
                style={[styles.accountName, { color: palette.textSecondary }]}
                numberOfLines={1}
              >
                {acc.name}
              </Text>
              <Text
                style={[
                  styles.accountBal,
                  { color: bal < 0 ? palette.expense : palette.textPrimary },
                ]}
              >
                {formatINR(bal)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Budget Alerts */}
      {attentionBudgets.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Budget Watch
            </Text>
            <Pressable onPress={() => onNavigateTab('planning')}>
              <Text style={[styles.linkText, { color: palette.primaryText }]}>
                All Budgets
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            {attentionBudgets.map((b, index) => {
              const barColor =
                b.level === 'exceeded'
                  ? palette.danger
                  : b.level === 'warning'
                    ? palette.warning
                    : palette.primary;
              return (
                <View
                  key={b.budget.id}
                  style={[
                    styles.budgetItem,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: palette.border,
                      paddingTop: spacing.md,
                    },
                  ]}
                >
                  <View style={styles.budgetTopRow}>
                    <View style={styles.budgetTitleRow}>
                      <Ionicons
                        name={b.icon as keyof typeof Ionicons.glyphMap}
                        size={16}
                        color={b.color}
                      />
                      <Text style={[styles.budgetTitle, { color: palette.textPrimary }]}>
                        {b.title}
                      </Text>
                    </View>
                    <Text style={[styles.budgetNums, { color: barColor }]}>
                      {formatINR(b.spentPaise)} / {formatINR(b.limitPaise)}
                    </Text>
                  </View>
                  <ProgressBar
                    ratio={b.ratio}
                    fillColor={barColor}
                    trackColor={palette.surfaceAlt}
                  />
                  <Text style={[styles.budgetHint, { color: palette.textMuted }]}>
                    {b.level === 'exceeded'
                      ? `Over budget by ${formatINR(Math.abs(b.remainingPaise))}`
                      : `${formatINR(b.remainingPaise)} remaining (${Math.round(b.ratio * 100)}% used)`}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Upcoming Bills */}
      {upcomingBills.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Upcoming Bills
            </Text>
            <Pressable onPress={() => onNavigateTab('planning')}>
              <Text style={[styles.linkText, { color: palette.primaryText }]}>
                All Bills
              </Text>
            </Pressable>
          </View>

          <View style={styles.listGap}>
            {upcomingBills.map((bill) => {
              const due = formatDueStatus(bill.nextDueDateISO);
              const badgeBg =
                due.severity === 'overdue'
                  ? palette.dangerSoft
                  : due.severity === 'soon'
                    ? palette.warningSoft
                    : palette.surfaceAlt;
              const badgeColor =
                due.severity === 'overdue'
                  ? palette.danger
                  : due.severity === 'soon'
                    ? palette.warning
                    : palette.textSecondary;
              return (
                <View
                  key={bill.id}
                  style={[
                    styles.billRow,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={[styles.billTitle, { color: palette.textPrimary }]}>
                      {bill.title}
                    </Text>
                    <View style={styles.billMetaRow}>
                      <View style={[styles.dueBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.dueBadgeText, { color: badgeColor }]}>
                          {due.label}
                        </Text>
                      </View>
                      <Text style={[styles.billAmount, { color: palette.textSecondary }]}>
                        {formatINR(bill.amountPaise)}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => markBillPaid(bill.id)}
                    style={[styles.payBtn, { backgroundColor: palette.primarySoft }]}
                  >
                    <Text style={[styles.payBtnText, { color: palette.primaryText }]}>
                      Mark Paid
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Recent Activity */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Recent Activity
        </Text>
        <Pressable onPress={() => onNavigateTab('transactions')}>
          <Text style={[styles.linkText, { color: palette.primaryText }]}>
            See Ledger
          </Text>
        </Pressable>
      </View>

      {recentTransactions.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="receipt-outline" size={28} color={palette.textMuted} />
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            No transactions yet. Tap + to add one.
          </Text>
        </View>
      ) : (
        <View style={styles.listGap}>
          {recentTransactions.map((tx) => (
            <TransactionRow
              key={tx.id}
              transaction={tx}
              category={tx.categoryId ? categoryMap.get(tx.categoryId) : undefined}
              account={accountMap.get(tx.accountId)}
              toAccount={tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined}
              palette={palette}
              showDate
              onPress={() => onEditTransaction(tx)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: 28,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  brandLogo: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  brandBlock: {
    flexShrink: 1,
  },
  brandName: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  storageErrorBanner: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  storageErrorTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  storageErrorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  chatBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingLeft: spacing.md,
    paddingRight: 5,
    height: 46,
    gap: spacing.xs,
  },
  chatBarInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
  },
  chatSendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatExpandBtn: {
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatExpandText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chatFeedbackBox: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  chatFeedbackTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  chatFeedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  chatFeedbackActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  feedbackBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  feedbackBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '800',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  savingsPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  savingsPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroMetricsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  heroMetricBox: {
    flex: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
  metricCaption: {
    fontSize: 11,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: radii.full,
  },
  quickBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bucketRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bucketCard: {
    flex: 1,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    gap: 4,
  },
  bucketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bucketLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  bucketAmount: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  starterHeader: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  starterIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  cardSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  starterActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  primaryActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  accountsStrip: {
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  accountCard: {
    width: 158,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: 6,
  },
  accountCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountDot: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountType: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  accountName: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  accountBal: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  budgetItem: {
    gap: 6,
  },
  budgetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  budgetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  budgetTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  budgetNums: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  budgetHint: {
    fontSize: 12,
    fontWeight: '500',
  },
  listGap: {
    gap: spacing.sm,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  billTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  billMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dueBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  dueBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  billAmount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  payBtn: {
    paddingHorizontal: spacing.md,
    height: 38,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyBox: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
});
