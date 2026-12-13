import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CashflowBarChart } from '../components/CashflowBarChart';
import { DonutChart } from '../components/DonutChart';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { ProgressBar } from '../components/ProgressBar';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import {
  computeCategoryBreakdown,
  computeSixMonthSeries,
  computeTopInsights,
} from '../utils/analytics';
import { formatINR } from '../utils/currency';
import { formatShortDate, shiftMonthKey } from '../utils/date';

export function AnalyticsScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const {
    state,
    palette,
    selectedMonthKey,
    setSelectedMonthKey,
    monthCashflow,
  } = useFinance();

  const [breakdownKind, setBreakdownKind] = useState<'expense' | 'income'>('expense');

  const slices = useMemo(
    () =>
      computeCategoryBreakdown(
        state.transactions,
        state.categories,
        selectedMonthKey,
        breakdownKind
      ),
    [state.transactions, state.categories, selectedMonthKey, breakdownKind]
  );

  const breakdownTotal = useMemo(
    () => slices.reduce((sum, s) => sum + s.totalPaise, 0),
    [slices]
  );

  const sixMonthSeries = useMemo(
    () => computeSixMonthSeries(state.transactions, selectedMonthKey, 6),
    [state.transactions, selectedMonthKey]
  );

  const insights = useMemo(
    () =>
      computeTopInsights(
        state.transactions,
        state.categories,
        selectedMonthKey,
        shiftMonthKey(selectedMonthKey, -1)
      ),
    [state.transactions, state.categories, selectedMonthKey]
  );

  const chartWidth = Math.max(240, Math.min(520, windowWidth - spacing.lg * 4));

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <Text style={[styles.screenTitle, { color: palette.textPrimary }]}>
          Insights
        </Text>
        <MonthSwitcher
          monthKey={selectedMonthKey}
          onChange={setSelectedMonthKey}
          palette={palette}
        />
      </View>

      {/* KPI Grid */}
      <View style={styles.kpiGrid}>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Income</Text>
          <Text style={[styles.kpiValue, { color: palette.income }]}>
            {formatINR(monthCashflow.incomePaise)}
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Expense</Text>
          <Text style={[styles.kpiValue, { color: palette.expense }]}>
            {formatINR(monthCashflow.expensePaise)}
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>
            Net Savings
          </Text>
          <Text
            style={[
              styles.kpiValue,
              {
                color:
                  monthCashflow.netPaise >= 0 ? palette.primaryText : palette.danger,
              },
            ]}
          >
            {formatINR(monthCashflow.netPaise, { showSign: true })}
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>
            Savings Rate
          </Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {monthCashflow.incomePaise > 0
              ? `${monthCashflow.savingsRatePercent}%`
              : '—'}
          </Text>
        </View>
      </View>

      {/* Category Breakdown Donut */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
            Category Breakdown
          </Text>
          <View
            style={[
              styles.kindToggle,
              { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
            ]}
          >
            {(['expense', 'income'] as const).map((k) => {
              const active = breakdownKind === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setBreakdownKind(k)}
                  style={[
                    styles.kindBtn,
                    active && { backgroundColor: palette.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.kindText,
                      { color: active ? palette.onPrimary : palette.textSecondary },
                    ]}
                  >
                    {k === 'expense' ? 'Spend' : 'Income'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {slices.length === 0 ? (
          <View style={styles.emptyChart}>
            <Ionicons name="pie-chart-outline" size={30} color={palette.textMuted} />
            <Text style={[styles.emptyText, { color: palette.textMuted }]}>
              No {breakdownKind} transactions in this month.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.donutContainer}>
              <DonutChart
                slices={slices}
                totalPaise={breakdownTotal}
                centerLabel={breakdownKind === 'expense' ? 'Spent' : 'Earned'}
                palette={palette}
              />
            </View>

            <View style={styles.sliceList}>
              {slices.map((slice) => (
                <View key={slice.category.id} style={styles.sliceRow}>
                  <View style={styles.sliceTopRow}>
                    <View style={styles.sliceNameRow}>
                      <View
                        style={[
                          styles.sliceDot,
                          { backgroundColor: slice.category.color },
                        ]}
                      />
                      <Text
                        style={[styles.sliceName, { color: palette.textPrimary }]}
                        numberOfLines={1}
                      >
                        {slice.category.name}
                      </Text>
                      <Text style={[styles.sliceCount, { color: palette.textMuted }]}>
                        ({slice.count})
                      </Text>
                    </View>
                    <Text style={[styles.sliceAmt, { color: palette.textPrimary }]}>
                      {formatINR(slice.totalPaise)}{' '}
                      <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                        {Math.round(slice.percentage)}%
                      </Text>
                    </Text>
                  </View>
                  <ProgressBar
                    ratio={slice.percentage / 100}
                    fillColor={slice.category.color}
                    trackColor={palette.surfaceAlt}
                    height={6}
                  />
                </View>
              ))}
            </View>
          </>
        )}
      </View>

      {/* 6-Month Cashflow Trend */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          6-Month Cashflow Trend
        </Text>
        <CashflowBarChart
          data={sixMonthSeries}
          palette={palette}
          width={chartWidth}
        />
      </View>

      {/* Highlights */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          Monthly Highlights
        </Text>

        <View style={styles.insightRow}>
          <View style={[styles.insightIcon, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="flame" size={18} color={palette.primaryText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.insightLabel, { color: palette.textMuted }]}>
              Top Spending Category
            </Text>
            <Text style={[styles.insightValue, { color: palette.textPrimary }]}>
              {insights.topCategory
                ? `${insights.topCategory.category.name} (${formatINR(insights.topCategory.totalPaise)})`
                : 'No expenses yet'}
            </Text>
          </View>
        </View>

        <View style={styles.insightRow}>
          <View style={[styles.insightIcon, { backgroundColor: palette.expenseSoft }]}>
            <Ionicons name="pricetag" size={18} color={palette.expense} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.insightLabel, { color: palette.textMuted }]}>
              Largest Single Expense
            </Text>
            <Text style={[styles.insightValue, { color: palette.textPrimary }]}>
              {insights.largestExpense
                ? `${formatINR(insights.largestExpense.amountPaise)} · ${
                    insights.largestExpense.note || 'Expense'
                  } (${formatShortDate(insights.largestExpense.dateISO)})`
                : 'No expenses yet'}
            </Text>
          </View>
        </View>

        <View style={styles.insightRow}>
          <View style={[styles.insightIcon, { backgroundColor: palette.transferSoft }]}>
            <Ionicons name="analytics" size={18} color={palette.transfer} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.insightLabel, { color: palette.textMuted }]}>
              Month-over-Month Spend
            </Text>
            <Text style={[styles.insightValue, { color: palette.textPrimary }]}>
              {insights.expenseChangePercent === null
                ? 'Need previous month data to compare'
                : `${insights.expenseChangePercent > 0 ? '+' : ''}${
                    insights.expenseChangePercent
                  }% vs last month (${formatINR(insights.previousMonthExpensePaise)})`}
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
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
  screenTitle: { fontSize: 24, fontWeight: '800' },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '48.5%',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: 4,
  },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  kindToggle: {
    flexDirection: 'row',
    borderRadius: radii.full,
    borderWidth: 1,
    padding: 2,
  },
  kindBtn: {
    paddingHorizontal: spacing.md,
    height: 30,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindText: { fontSize: 12, fontWeight: '700' },
  donutContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  sliceList: { gap: spacing.sm },
  sliceRow: { gap: 5 },
  sliceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sliceNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  sliceDot: { width: 10, height: 10, borderRadius: 5 },
  sliceName: { fontSize: 13, fontWeight: '700' },
  sliceCount: { fontSize: 12, fontWeight: '500' },
  sliceAmt: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyChart: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  emptyText: { fontSize: 13, fontWeight: '500' },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  insightIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightLabel: { fontSize: 12, fontWeight: '600' },
  insightValue: { fontSize: 14, fontWeight: '700', marginTop: 2 },
});
