import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radii, spacing, type ThemePalette } from '../constants/theme';
import type { Account, Category, Transaction } from '../types/finance';
import { isGoalContribution } from '../utils/analytics';
import { formatINR } from '../utils/currency';
import { formatShortDate } from '../utils/date';

interface TransactionRowProps {
  transaction: Transaction;
  category?: Category;
  account?: Account;
  toAccount?: Account;
  palette: ThemePalette;
  onPress?: () => void;
  showDate?: boolean;
}

export function TransactionRow({
  transaction,
  category,
  account,
  toAccount,
  palette,
  onPress,
  showDate = false,
}: TransactionRowProps) {
  const isTransfer = transaction.type === 'transfer';
  const isIncome = transaction.type === 'income';
  const isGoal = isGoalContribution(transaction);

  const badgeColor = isTransfer
    ? palette.transfer
    : category?.color ?? (isIncome ? palette.income : palette.expense);
  const badgeBg = isTransfer
    ? palette.transferSoft
    : isIncome
      ? palette.incomeSoft
      : palette.expenseSoft;
  const iconName = isTransfer
    ? 'swap-horizontal'
    : (category?.icon as keyof typeof Ionicons.glyphMap) ?? 'pricetag';

  const title = isTransfer
    ? `${account?.name ?? 'Account'} → ${toAccount?.name ?? 'Account'}`
    : transaction.note || category?.name || 'Transaction';

  const subtitleParts: string[] = [];
  if (isTransfer) {
    if (transaction.note) subtitleParts.push(transaction.note);
    subtitleParts.push('Transfer');
  } else {
    subtitleParts.push(category?.name ?? 'Uncategorized');
    if (account) subtitleParts.push(account.name);
  }
  if (showDate) {
    subtitleParts.push(formatShortDate(transaction.dateISO));
  }

  const amountColor = isTransfer
    ? palette.transfer
    : isIncome
      ? palette.income
      : palette.textPrimary;

  const formattedAmount = isTransfer
    ? formatINR(transaction.amountPaise)
    : formatINR(isIncome ? transaction.amountPaise : -transaction.amountPaise, {
        showSign: true,
      });

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? palette.surfaceAlt : palette.surface,
          borderColor: palette.border,
        },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
        <Ionicons name={iconName} size={20} color={badgeColor} />
      </View>

      <View style={styles.middle}>
        <Text
          style={[styles.title, { color: palette.textPrimary }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <View style={styles.subtitleRow}>
          {isGoal && (
            <View
              style={[
                styles.goalTag,
                { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.goalTagText, { color: palette.textSecondary }]}>
                Goal Savings
              </Text>
            </View>
          )}
          <Text
            style={[styles.subtitle, { color: palette.textMuted }]}
            numberOfLines={1}
          >
            {subtitleParts.join(' · ')}
          </Text>
        </View>
      </View>

      <Text style={[styles.amount, { color: amountColor }]}>
        {formattedAmount}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.md,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goalTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  goalTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  subtitle: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  amount: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
