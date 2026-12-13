import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import type { Transaction, TransactionType } from '../types/finance';
import { formatINR, paiseToInputString, rupeesToPaise } from '../utils/currency';
import { daysAgoISO, isValidISODate, todayISO } from '../utils/date';

interface QuickAddModalProps {
  visible: boolean;
  onClose: () => void;
  editingTransaction?: Transaction | null;
  initialType?: TransactionType;
  initialAccountId?: string;
}

const PRESET_AMOUNTS = [100, 500, 1000, 5000];

export function QuickAddModal({
  visible,
  onClose,
  editingTransaction,
  initialType = 'expense',
  initialAccountId,
}: QuickAddModalProps) {
  const insets = useSafeAreaInsets();
  const {
    state,
    palette,
    activeAccounts,
    balances,
    addTransaction,
    updateTransaction,
    deleteTransaction,
  } = useFinance();

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountText, setAmountText] = useState('');
  const [dateISO, setDateISO] = useState(todayISO());
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const accountList = useMemo(() => {
    const base = activeAccounts.length > 0 ? [...activeAccounts] : [...state.accounts];
    if (editingTransaction) {
      const seen = new Set(base.map((a) => a.id));
      for (const extraId of [
        editingTransaction.accountId,
        editingTransaction.toAccountId,
      ]) {
        if (extraId && !seen.has(extraId)) {
          const archivedAcc = state.accounts.find((a) => a.id === extraId);
          if (archivedAcc) {
            base.push(archivedAcc);
            seen.add(extraId);
          }
        }
      }
    }
    return base;
  }, [activeAccounts, state.accounts, editingTransaction]);

  const categoriesForType = useMemo(() => {
    if (type === 'transfer') return [];
    return state.categories.filter((c) => c.kind === type);
  }, [state.categories, type]);

  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const initKey = editingTransaction
      ? `edit:${editingTransaction.id}`
      : `new:${initialType}:${initialAccountId ?? ''}`;
    if (initializedKeyRef.current === initKey) return;
    initializedKeyRef.current = initKey;

    setError(null);
    setConfirmDelete(false);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountText(paiseToInputString(editingTransaction.amountPaise));
      setDateISO(editingTransaction.dateISO);
      setAccountId(editingTransaction.accountId);
      setToAccountId(
        editingTransaction.toAccountId ??
          accountList.find((a) => a.id !== editingTransaction.accountId)?.id ??
          ''
      );
      setCategoryId(editingTransaction.categoryId ?? '');
      setNote(editingTransaction.note);
    } else {
      const defaultAcc = initialAccountId ?? accountList[0]?.id ?? '';
      const secondAcc =
        accountList.find((a) => a.id !== defaultAcc)?.id ?? defaultAcc;
      const defaultCat =
        state.categories.find(
          (c) => c.kind === (initialType === 'income' ? 'income' : 'expense')
        )?.id ?? '';

      setType(initialType);
      setAmountText('');
      setDateISO(todayISO());
      setAccountId(defaultAcc);
      setToAccountId(secondAcc);
      setCategoryId(defaultCat);
      setNote('');
    }
  }, [visible, editingTransaction, initialType, initialAccountId, accountList, state.categories]);

  useEffect(() => {
    if (type === 'transfer') return;
    const valid = categoriesForType.some((c) => c.id === categoryId);
    if (!valid && categoriesForType.length > 0) {
      setCategoryId(categoriesForType[0].id);
    }
  }, [type, categoriesForType, categoryId]);

  const handlePresetAdd = (rupeesToAdd: number) => {
    const current = rupeesToPaise(amountText);
    const next = current + rupeesToAdd * 100;
    setAmountText(paiseToInputString(next));
  };

  const handleSave = () => {
    const amountPaise = rupeesToPaise(amountText);
    if (amountPaise <= 0) {
      setError('Enter an amount greater than ₹0.');
      return;
    }
    if (!isValidISODate(dateISO)) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    if (!accountId) {
      setError('Select an account.');
      return;
    }
    if (type === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setError('Select a different destination account for the transfer.');
        return;
      }
    } else if (!categoryId) {
      setError('Select a category.');
      return;
    }

    const payload = {
      type,
      amountPaise,
      dateISO,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId,
      note,
    };

    if (editingTransaction) {
      updateTransaction(editingTransaction.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  const handleDelete = () => {
    if (!editingTransaction) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteTransaction(editingTransaction.id);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={styles.scrim} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
            },
          ]}
        >
          {/* Sticky Header */}
          <View style={styles.header}>
            <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
              {editingTransaction ? 'Edit Entry' : 'New Entry'}
            </Text>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: palette.surfaceAlt }]}
            >
              <Ionicons name="close" size={20} color={palette.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            {/* Segmented Type Selector */}
            <View
              style={[
                styles.segmentRow,
                { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
              ]}
            >
              {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => {
                const active = type === t;
                const activeBg =
                  t === 'expense'
                    ? palette.expense
                    : t === 'income'
                      ? palette.income
                      : palette.transfer;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setType(t)}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: activeBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        { color: active ? '#FFFFFF' : palette.textSecondary },
                      ]}
                    >
                      {t === 'expense' ? 'Expense' : t === 'income' ? 'Income' : 'Transfer'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Amount Input */}
            <View
              style={[
                styles.amountCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.rupeePrefix, { color: palette.textMuted }]}>₹</Text>
              <TextInput
                value={amountText}
                onChangeText={(txt) => {
                  setAmountText(txt);
                  if (error) setError(null);
                }}
                placeholder="0"
                placeholderTextColor={palette.textMuted}
                keyboardType="decimal-pad"
                style={[styles.amountInput, { color: palette.textPrimary }]}
                autoFocus={!editingTransaction}
              />
            </View>

            <View style={styles.presetRow}>
              {PRESET_AMOUNTS.map((amt) => (
                <Pressable
                  key={amt}
                  onPress={() => handlePresetAdd(amt)}
                  style={[
                    styles.presetChip,
                    { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.presetText, { color: palette.primaryText }]}>
                    +₹{amt.toLocaleString('en-IN')}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Date Selector */}
            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Date</Text>
            <View style={styles.dateRow}>
              {[
                { label: 'Today', value: todayISO() },
                { label: 'Yesterday', value: daysAgoISO(1) },
              ].map((d) => {
                const active = dateISO === d.value;
                return (
                  <Pressable
                    key={d.label}
                    onPress={() => setDateISO(d.value)}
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
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
              <TextInput
                value={dateISO}
                onChangeText={setDateISO}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.dateInput,
                  {
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.textPrimary,
                  },
                ]}
              />
            </View>

            {/* Account Selection */}
            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              {type === 'transfer' ? 'From Account' : 'Account'}
            </Text>
            <View style={styles.chipWrapGrid}>
              {accountList.map((acc) => {
                const active = accountId === acc.id;
                const bal = balances[acc.id] ?? acc.openingBalancePaise;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setAccountId(acc.id)}
                    style={[
                      styles.accountChip,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={acc.icon as keyof typeof Ionicons.glyphMap}
                      size={15}
                      color={active ? palette.primaryText : acc.color}
                    />
                    <View style={{ minWidth: 0 }}>
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.primaryText : palette.textPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {acc.name}
                      </Text>
                      <Text style={[styles.chipSub, { color: palette.textMuted }]}>
                        {acc.archived ? 'ARCHIVED · ' : ''}
                        {acc.type.toUpperCase()} · {formatINR(bal)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {type === 'transfer' ? (
              <>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  To Account
                </Text>
                <View style={styles.chipWrapGrid}>
                  {accountList.map((acc) => {
                    const active = toAccountId === acc.id;
                    const disabled = acc.id === accountId;
                    const bal = balances[acc.id] ?? acc.openingBalancePaise;
                    return (
                      <Pressable
                        key={acc.id}
                        disabled={disabled}
                        onPress={() => setToAccountId(acc.id)}
                        style={[
                          styles.accountChip,
                          {
                            opacity: disabled ? 0.4 : 1,
                            backgroundColor: active
                              ? palette.transferSoft
                              : palette.surfaceAlt,
                            borderColor: active ? palette.transfer : palette.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={acc.icon as keyof typeof Ionicons.glyphMap}
                          size={15}
                          color={active ? palette.transfer : acc.color}
                        />
                        <View style={{ minWidth: 0 }}>
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? palette.transfer : palette.textPrimary },
                            ]}
                            numberOfLines={1}
                          >
                            {acc.name}
                          </Text>
                          <Text style={[styles.chipSub, { color: palette.textMuted }]}>
                            {acc.archived ? 'ARCHIVED · ' : ''}
                            {acc.type.toUpperCase()} · {formatINR(bal)}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  Category
                </Text>
                <View style={styles.categoryGrid}>
                  {categoriesForType.map((cat) => {
                    const active = categoryId === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setCategoryId(cat.id)}
                        style={[
                          styles.categoryChip,
                          {
                            backgroundColor: active ? `${cat.color}20` : palette.surfaceAlt,
                            borderColor: active ? cat.color : palette.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={cat.icon as keyof typeof Ionicons.glyphMap}
                          size={15}
                          color={cat.color}
                        />
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? palette.textPrimary : palette.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {/* Note */}
            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Note (optional)
            </Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={
                type === 'transfer'
                  ? 'e.g. ATM withdrawal or Card bill'
                  : 'e.g. BigBasket, Chai, Metro...'
              }
              placeholderTextColor={palette.textMuted}
              style={[
                styles.noteInput,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />
          </ScrollView>

          {/* Sticky Footer */}
          <View style={[styles.footer, { borderTopColor: palette.border }]}>
            {error && (
              <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
                <Ionicons name="alert-circle" size={16} color={palette.danger} />
                <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
              </View>
            )}

            <View style={styles.actionsRow}>
              {editingTransaction && (
                <Pressable
                  onPress={handleDelete}
                  style={[
                    styles.deleteBtn,
                    {
                      backgroundColor: confirmDelete ? palette.danger : palette.dangerSoft,
                    },
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={confirmDelete ? '#FFFFFF' : palette.danger}
                  />
                  <Text
                    style={[
                      styles.deleteBtnText,
                      { color: confirmDelete ? '#FFFFFF' : palette.danger },
                    ]}
                  >
                    {confirmDelete ? 'Confirm' : 'Delete'}
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={handleSave}
                style={[styles.saveBtn, { backgroundColor: palette.primary }]}
              >
                <Ionicons name="checkmark" size={20} color={palette.onPrimary} />
                <Text style={[styles.saveBtnText, { color: palette.onPrimary }]}>
                  {editingTransaction ? 'Update Entry' : 'Save Entry'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '90%',
    overflow: 'hidden',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexShrink: 1,
    width: '100%',
  },
  scrollContent: {
    gap: spacing.md,
    paddingBottom: spacing.md,
    width: '100%',
  },
  segmentRow: {
    flexDirection: 'row',
    borderRadius: radii.full,
    borderWidth: 1,
    padding: 3,
    gap: 4,
    width: '100%',
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  amountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    height: 64,
    width: '100%',
  },
  rupeePrefix: {
    fontSize: 28,
    fontWeight: '800',
    marginRight: spacing.sm,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 30,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  presetChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    width: '100%',
  },
  chip: {
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateInput: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    fontWeight: '600',
  },
  chipWrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    width: '100%',
  },
  accountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    minHeight: 46,
    maxWidth: '100%',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  chipSub: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    width: '100%',
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  noteInput: {
    width: '100%',
    minWidth: 0,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 14,
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radii.md,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
