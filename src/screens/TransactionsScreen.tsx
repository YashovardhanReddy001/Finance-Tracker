import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { TransactionRow } from '../components/TransactionRow';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import type { AccountType, Transaction, TransactionType } from '../types/finance';
import { formatINR } from '../utils/currency';
import { isGoalContribution } from '../utils/analytics';
import { formatDateHeader, getMonthKey } from '../utils/date';

interface TransactionsScreenProps {
  onEditTransaction: (tx: Transaction) => void;
}

interface DayGroup {
  dateISO: string;
  items: Transaction[];
  netPaise: number;
}

export function TransactionsScreen({ onEditTransaction }: TransactionsScreenProps) {
  const {
    state,
    palette,
    selectedMonthKey,
    setSelectedMonthKey,
  } = useFinance();

  const [searchQuery, setSearchQuery] = useState('');
  const [allMonths, setAllMonths] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );
  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.transactions
      .filter((tx) => {
        if (!allMonths && getMonthKey(tx.dateISO) !== selectedMonthKey) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (accountFilter !== 'all') {
          if (accountFilter.startsWith('type:')) {
            const targetType = accountFilter.slice(5) as AccountType;
            const fromType = accountMap.get(tx.accountId)?.type;
            const toType = tx.toAccountId
              ? accountMap.get(tx.toAccountId)?.type
              : undefined;
            if (fromType !== targetType && toType !== targetType) {
              return false;
            }
          } else if (
            tx.accountId !== accountFilter &&
            tx.toAccountId !== accountFilter
          ) {
            return false;
          }
        }
        if (q) {
          const catName = tx.categoryId
            ? categoryMap.get(tx.categoryId)?.name.toLowerCase() ?? ''
            : 'transfer';
          const accName = accountMap.get(tx.accountId)?.name.toLowerCase() ?? '';
          const toAccName = tx.toAccountId
            ? accountMap.get(tx.toAccountId)?.name.toLowerCase() ?? ''
            : '';
          const note = tx.note.toLowerCase();
          if (
            !note.includes(q) &&
            !catName.includes(q) &&
            !accName.includes(q) &&
            !toAccName.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.dateISO.localeCompare(a.dateISO) ||
          b.createdAt.localeCompare(a.createdAt)
      );
  }, [
    state.transactions,
    allMonths,
    selectedMonthKey,
    typeFilter,
    accountFilter,
    searchQuery,
    categoryMap,
    accountMap,
  ]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') inflow += tx.amountPaise;
      if (tx.type === 'expense' && !isGoalContribution(tx)) {
        outflow += tx.amountPaise;
      }
    }
    return { count: filtered.length, inflow, outflow };
  }, [filtered]);

  const groupedByDate = useMemo<DayGroup[]>(() => {
    const map = new Map<string, DayGroup>();
    for (const tx of filtered) {
      let group = map.get(tx.dateISO);
      if (!group) {
        group = { dateISO: tx.dateISO, items: [], netPaise: 0 };
        map.set(tx.dateISO, group);
      }
      group.items.push(tx);
      if (tx.type === 'income') group.netPaise += tx.amountPaise;
      if (tx.type === 'expense' && !isGoalContribution(tx)) {
        group.netPaise -= tx.amountPaise;
      }
    }
    return Array.from(map.values());
  }, [filtered]);

  return (
    <View style={[styles.screen, { backgroundColor: palette.bg }]}>
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <Text style={[styles.screenTitle, { color: palette.textPrimary }]}>
            Ledger
          </Text>
          <View style={styles.monthControls}>
            <Pressable
              onPress={() => setAllMonths((v) => !v)}
              style={[
                styles.allMonthsBtn,
                {
                  backgroundColor: allMonths ? palette.primarySoft : palette.surfaceAlt,
                  borderColor: allMonths ? palette.primary : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.allMonthsText,
                  { color: allMonths ? palette.primaryText : palette.textSecondary },
                ]}
              >
                All
              </Text>
            </Pressable>
            {!allMonths && (
              <MonthSwitcher
                monthKey={selectedMonthKey}
                onChange={setSelectedMonthKey}
                palette={palette}
              />
            )}
          </View>
        </View>

        {/* Search Input */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="search" size={18} color={palette.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search notes, categories, or accounts..."
            placeholderTextColor={palette.textMuted}
            style={[styles.searchInput, { color: palette.textPrimary }]}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Type Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {(['all', 'expense', 'income', 'transfer'] as const).map((t) => {
            const active = typeFilter === t;
            return (
              <Pressable
                key={t}
                onPress={() => setTypeFilter(t)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? palette.onPrimary : palette.textSecondary },
                  ]}
                >
                  {t === 'all'
                    ? 'All Types'
                    : t === 'expense'
                      ? 'Expenses'
                      : t === 'income'
                        ? 'Income'
                        : 'Transfers'}
                </Text>
              </Pressable>
            );
          })}

          <View style={[styles.chipDivider, { backgroundColor: palette.border }]} />

          <Pressable
            onPress={() => setAccountFilter('all')}
            style={[
              styles.filterChip,
              {
                backgroundColor:
                  accountFilter === 'all' ? palette.primarySoft : palette.surface,
                borderColor:
                  accountFilter === 'all' ? palette.primary : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterChipText,
                {
                  color:
                    accountFilter === 'all'
                      ? palette.primaryText
                      : palette.textSecondary,
                },
              ]}
            >
              All Accounts
            </Text>
          </Pressable>

          {(
            [
              { id: 'type:cash', label: 'Cash' },
              { id: 'type:bank', label: 'All Banks' },
              { id: 'type:wallet', label: 'All Wallets' },
              { id: 'type:card', label: 'Cards' },
            ] as const
          ).map((grp) => {
            const active = accountFilter === grp.id;
            return (
              <Pressable
                key={grp.id}
                onPress={() => setAccountFilter(grp.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? palette.primaryText : palette.textSecondary },
                  ]}
                >
                  {grp.label}
                </Text>
              </Pressable>
            );
          })}

          {state.accounts.map((acc) => {
            const active = accountFilter === acc.id;
            return (
              <Pressable
                key={acc.id}
                onPress={() => setAccountFilter(acc.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? palette.primaryText : palette.textSecondary },
                  ]}
                >
                  {acc.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Summary Strip */}
        <View
          style={[
            styles.summaryStrip,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.summaryMeta, { color: palette.textMuted }]}>
            {summary.count} {summary.count === 1 ? 'entry' : 'entries'}
          </Text>
          <View style={styles.summaryTotals}>
            <Text style={[styles.summaryVal, { color: palette.income }]}>
              +{formatINR(summary.inflow)}
            </Text>
            <Text style={[styles.summaryVal, { color: palette.expense }]}>
              -{formatINR(summary.outflow)}
            </Text>
          </View>
        </View>
      </View>

      <FlatList
        data={groupedByDate}
        keyExtractor={(item) => item.dateISO}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={Platform.OS === 'android'}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="document-text-outline" size={32} color={palette.textMuted} />
            <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
              No matching transactions
            </Text>
            <Text style={[styles.emptySub, { color: palette.textMuted }]}>
              Try switching months, clearing filters, or tapping + to log an entry.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const hasOnlyTransfers =
            item.items.length > 0 && item.items.every((t) => t.type === 'transfer');
          const hasOnlyGoals =
            item.items.length > 0 &&
            item.items.every((t) => isGoalContribution(t));
          const hasOnlyNeutral =
            item.items.length > 0 &&
            item.items.every(
              (t) => t.type === 'transfer' || isGoalContribution(t)
            );
          const dayHeaderLabel = hasOnlyTransfers
            ? 'Transfer'
            : hasOnlyGoals
              ? 'Goal Savings'
              : hasOnlyNeutral
                ? 'Transfer · Goal Savings'
                : formatINR(item.netPaise, { showSign: true });

          return (
            <View style={styles.dayGroup}>
              <View style={styles.dayHeader}>
                <Text style={[styles.dayLabel, { color: palette.textSecondary }]}>
                  {formatDateHeader(item.dateISO)}
                </Text>
                <Text
                  style={[
                    styles.dayNet,
                    {
                      color: hasOnlyNeutral
                        ? palette.textMuted
                        : item.netPaise > 0
                          ? palette.income
                          : item.netPaise < 0
                            ? palette.textSecondary
                            : palette.textMuted,
                    },
                  ]}
                >
                  {dayHeaderLabel}
                </Text>
              </View>
              <View style={styles.dayItems}>
                {item.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    category={tx.categoryId ? categoryMap.get(tx.categoryId) : undefined}
                    account={accountMap.get(tx.accountId)}
                    toAccount={
                      tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined
                    }
                    palette={palette}
                    onPress={() => onEditTransaction(tx)}
                  />
                ))}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  monthControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  allMonthsBtn: {
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allMonthsText: {
    fontSize: 13,
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  chipsRow: {
    gap: spacing.sm,
    paddingVertical: 2,
    alignItems: 'center',
  },
  filterChip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipDivider: {
    width: 1,
    height: 20,
    marginHorizontal: 2,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  summaryMeta: {
    fontSize: 12,
    fontWeight: '700',
  },
  summaryTotals: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  summaryVal: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 28,
    gap: spacing.lg,
  },
  dayGroup: {
    gap: spacing.xs,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginBottom: 4,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  dayNet: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dayItems: {
    gap: spacing.sm,
  },
  emptyCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
