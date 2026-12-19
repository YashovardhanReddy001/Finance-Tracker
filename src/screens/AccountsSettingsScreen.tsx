import React, { useMemo, useState } from 'react';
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
import { PinSetupModal, type PinModalMode } from '../components/PinSetupModal';
import { BrandAvatar } from '../components/BrandAvatar';
import {
  ACCOUNT_TYPE_META,
  COLOR_SWATCHES,
  DEFAULT_APP_BRANDING,
  ICON_SWATCHES,
} from '../constants/defaults';
import { radii, spacing } from '../constants/theme';
import { useFinance } from '../context/FinanceContext';
import type {
  Account,
  AccountType,
  AppAvatarPreset,
  AppBranding,
  CategoryKind,
  FinanceState,
  ThemePreference,
} from '../types/finance';
import { isCustomBranding } from '../utils/branding';
import {
  parseAndValidateBackup,
  serializeBackupJSON,
  transactionsToCSV,
} from '../utils/backup';
import { formatINR, paiseToInputString, rupeesToPaise } from '../utils/currency';
import { todayISO } from '../utils/date';
import {
  cleanupCustomAvatars,
  exportTextFile,
  pickCustomAvatarImage,
  pickTextFile,
} from '../utils/fileAdapter';
import type { AutoLockMode } from '../utils/pinLogic';

interface PendingRestorePreview {
  filename: string;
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

interface AccountsSettingsScreenProps {
  hideModals?: boolean;
}

export function AccountsSettingsScreen({
  hideModals = false,
}: AccountsSettingsScreenProps = {}) {
  const insets = useSafeAreaInsets();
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
    activeAccounts,
    balances,
    accountTypeTotals,
    netWorthPaise,
    addAccount,
    updateAccount,
    addCategory,
    deleteCategory,
    setThemePreference,
    updateBranding,
    resetBranding,
    loadSampleData,
    resetAllData,
    restoreState,
    lockStatus,
    lockNow,
    enableAppLockAfterPinSet,
    updateLockConfig,
    disableAppLock,
  } = useFinance();

  const [statusMessage, setStatusMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestorePreview | null>(
    null
  );

  // Account Modal
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<Account | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accOpeningText, setAccOpeningText] = useState('0');
  const [accColor, setAccColor] = useState(COLOR_SWATCHES[0]);
  const [accError, setAccError] = useState<string | null>(null);

  // Custom Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<CategoryKind>('expense');
  const [catIcon, setCatIcon] = useState('pricetag');
  const [catColor, setCatColor] = useState(COLOR_SWATCHES[1]);
  const [catError, setCatError] = useState<string | null>(null);

  // Security PIN Modal
  const [pinModalMode, setPinModalMode] = useState<PinModalMode | null>(null);

  // App Branding Modal
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [brandName, setBrandName] = useState(branding.appName);
  const [brandSubtitle, setBrandSubtitle] = useState(branding.appSubtitle);
  const [brandAvatarType, setBrandAvatarType] = useState<AppAvatarPreset>(
    branding.avatarType
  );
  const [brandAvatarColor, setBrandAvatarColor] = useState(
    branding.avatarColor ?? COLOR_SWATCHES[0]
  );
  const [brandAvatarIcon, setBrandAvatarIcon] = useState(
    branding.avatarIcon ?? 'wallet'
  );
  const [brandAvatarUri, setBrandAvatarUri] = useState<string | undefined>(
    branding.avatarUri
  );
  const [brandError, setBrandError] = useState<string | null>(null);
  const [pickingAvatar, setPickingAvatar] = useState(false);

  const brandDraftPreview: AppBranding = {
    appName: brandName.trim() || DEFAULT_APP_BRANDING.appName,
    appSubtitle: brandSubtitle.trim(),
    avatarType: brandAvatarType,
    avatarColor: brandAvatarColor,
    avatarIcon: brandAvatarIcon,
    avatarUri: brandAvatarType === 'image' ? brandAvatarUri : undefined,
  };

  const openBrandingModal = () => {
    setBrandName(branding.appName);
    setBrandSubtitle(branding.appSubtitle);
    setBrandAvatarType(branding.avatarType);
    setBrandAvatarColor(branding.avatarColor ?? COLOR_SWATCHES[0]);
    setBrandAvatarIcon(branding.avatarIcon ?? 'wallet');
    setBrandAvatarUri(branding.avatarUri);
    setBrandError(null);
    setBrandModalOpen(true);
  };

  const handlePickAvatarPhoto = async () => {
    setBrandError(null);
    setPickingAvatar(true);
    try {
      const picked = await pickCustomAvatarImage();
      if (picked.canceled) return;
      if ('error' in picked) {
        setBrandError(picked.error);
        return;
      }
      setBrandAvatarUri(picked.uri);
      setBrandAvatarType('image');
    } finally {
      setPickingAvatar(false);
    }
  };

  const handleSaveBranding = () => {
    const cleanName = brandName.trim();
    if (!cleanName) {
      setBrandError('Enter an app name.');
      return;
    }
    if (brandAvatarType === 'image' && !brandAvatarUri) {
      setBrandError('Choose a photo or pick another avatar style.');
      return;
    }
    updateBranding({
      appName: cleanName,
      appSubtitle: brandSubtitle.trim(),
      avatarType: brandAvatarType,
      avatarColor: brandAvatarColor,
      avatarIcon: brandAvatarIcon,
      avatarUri: brandAvatarType === 'image' ? brandAvatarUri : undefined,
    });
    if (brandAvatarType !== 'image') {
      void cleanupCustomAvatars();
    }
    setBrandModalOpen(false);
    setStatusMessage({
      ok: true,
      text: `Saved branding "${cleanName}".`,
    });
  };

  const handleResetBranding = () => {
    resetBranding();
    void cleanupCustomAvatars();
    setBrandModalOpen(false);
    setStatusMessage({
      ok: true,
      text: 'Restored default KFT branding and logo.',
    });
  };

  const openAccountModal = (account?: Account, presetType: AccountType = 'bank') => {
    setAccError(null);
    if (account) {
      setEditingAcc(account);
      setAccName(account.name);
      setAccType(account.type);
      setAccOpeningText(paiseToInputString(account.openingBalancePaise) || '0');
      setAccColor(account.color);
    } else {
      setEditingAcc(null);
      setAccName('');
      setAccType(presetType);
      setAccOpeningText('0');
      setAccColor(ACCOUNT_TYPE_META[presetType].defaultColor);
    }
    setAccModalOpen(true);
  };

  const handleSaveAccount = () => {
    if (!accName.trim()) {
      setAccError('Enter an account name.');
      return;
    }
    const openingBalancePaise = rupeesToPaise(accOpeningText || '0');
    const icon = ACCOUNT_TYPE_META[accType].defaultIcon;

    if (editingAcc) {
      updateAccount(editingAcc.id, {
        name: accName,
        type: accType,
        openingBalancePaise,
        color: accColor,
        icon,
      });
    } else {
      addAccount({
        name: accName,
        type: accType,
        openingBalancePaise,
        color: accColor,
        icon,
      });
    }
    setAccModalOpen(false);
  };

  const handleSaveCategory = () => {
    if (!catName.trim()) {
      setCatError('Enter a category name.');
      return;
    }
    addCategory({
      name: catName,
      kind: catKind,
      icon: catIcon,
      color: catColor,
    });
    setCatName('');
    setCatError(null);
    setCatModalOpen(false);
  };

  const handleExportCSV = async () => {
    const csv = transactionsToCSV(
      state.transactions,
      state.accounts,
      state.categories
    );
    const res = await exportTextFile(
      `kft-ledger-${todayISO()}.csv`,
      csv,
      'text/csv'
    );
    setStatusMessage({ ok: res.ok, text: res.message });
  };

  const handleExportJSON = async () => {
    const json = serializeBackupJSON(state);
    const res = await exportTextFile(
      `kft-backup-${todayISO()}.json`,
      json,
      'application/json'
    );
    setStatusMessage({ ok: res.ok, text: res.message });
  };

  const handlePickBackup = async () => {
    setStatusMessage(null);
    const picked = await pickTextFile(['application/json', 'text/plain', '*/*']);
    if (picked.canceled) return;
    if ('error' in picked) {
      setStatusMessage({ ok: false, text: picked.error });
      return;
    }

    const result = parseAndValidateBackup(picked.content);
    if (!result.ok) {
      setStatusMessage({ ok: false, text: result.error });
      return;
    }

    setPendingRestore({
      filename: picked.name,
      state: result.state,
      summary: result.summary,
    });
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    restoreState(pendingRestore.state);
    setStatusMessage({
      ok: true,
      text: `Restored ${pendingRestore.summary.transactions} transactions from ${pendingRestore.filename}.`,
    });
    setPendingRestore(null);
  };

  const customCategories = state.categories.filter((c) => c.isCustom);
  const storageSizeKB = useMemo(
    () => Math.max(1, Math.round(JSON.stringify(state).length / 1024)),
    [state]
  );

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.screenTitle, { color: palette.textPrimary }]}>
        Accounts & Backup
      </Text>

      {storageError && (
        <View
          style={[
            styles.storageErrorBanner,
            {
              backgroundColor: palette.dangerSoft,
              borderColor: palette.danger,
            },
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
          <View style={styles.storageErrorActions}>
            <Pressable
              onPress={() => {
                if (storageErrorKind === 'load' || isSaveBlocked) {
                  void retryLoadStorage();
                } else {
                  void retrySaveStorage();
                }
              }}
              style={[
                styles.storageRetryBtn,
                { backgroundColor: palette.surface, borderColor: palette.danger },
              ]}
            >
              <Text style={[styles.storageRetryText, { color: palette.danger }]}>
                {storageErrorKind === 'load' || isSaveBlocked
                  ? 'Retry Load'
                  : 'Retry Save'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {statusMessage && (
        <View
          style={[
            styles.statusBanner,
            {
              backgroundColor: statusMessage.ok
                ? palette.incomeSoft
                : palette.dangerSoft,
              borderColor: statusMessage.ok ? palette.income : palette.danger,
            },
          ]}
        >
          <Ionicons
            name={statusMessage.ok ? 'checkmark-circle' : 'alert-circle'}
            size={18}
            color={statusMessage.ok ? palette.income : palette.danger}
          />
          <Text
            style={[
              styles.statusText,
              { color: statusMessage.ok ? palette.income : palette.danger },
            ]}
          >
            {statusMessage.text}
          </Text>
          <Pressable onPress={() => setStatusMessage(null)}>
            <Ionicons
              name="close"
              size={16}
              color={statusMessage.ok ? palette.income : palette.danger}
            />
          </Pressable>
        </View>
      )}

      {/* Restore Preview Banner */}
      {pendingRestore && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.primary },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
            Confirm Backup Restore
          </Text>
          <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
            File: {pendingRestore.filename}
          </Text>
          <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
            {pendingRestore.summary.accounts} accounts ·{' '}
            {pendingRestore.summary.transactions} transactions ·{' '}
            {pendingRestore.summary.budgets} budgets ·{' '}
            {pendingRestore.summary.recurringBills} bills ·{' '}
            {pendingRestore.summary.savingsGoals} goals
          </Text>
          <View style={styles.rowGap}>
            <Pressable
              onPress={() => setPendingRestore(null)}
              style={[styles.secondaryBtn, { backgroundColor: palette.surfaceAlt }]}
            >
              <Text style={[styles.secondaryBtnText, { color: palette.textSecondary }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={handleConfirmRestore}
              style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                Replace & Restore
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* App Profile & Branding */}
      <View
        style={[
          styles.brandCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <BrandAvatar
          branding={branding}
          size={46}
          borderRadius={12}
          borderColor={palette.border}
        />
        <View style={{ flex: 1 }}>
          <View style={styles.brandTitleRow}>
            <Text
              style={[styles.itemTitle, { color: palette.textPrimary }]}
              numberOfLines={1}
            >
              {branding.appName}
            </Text>
            <View
              style={[
                styles.brandBadge,
                {
                  backgroundColor: isCustomBranding(branding)
                    ? palette.primarySoft
                    : palette.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.brandBadgeText,
                  {
                    color: isCustomBranding(branding)
                      ? palette.primaryText
                      : palette.textMuted,
                  },
                ]}
              >
                {isCustomBranding(branding) ? 'Custom' : 'Default'}
              </Text>
            </View>
          </View>
          <Text
            style={[styles.itemSub, { color: palette.textMuted }]}
            numberOfLines={1}
          >
            {branding.appSubtitle || 'App name & avatar shown across screens'}
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Customize app name and avatar"
          onPress={openBrandingModal}
          style={[styles.smallAddBtn, { backgroundColor: palette.primarySoft }]}
        >
          <Ionicons name="create-outline" size={15} color={palette.primaryText} />
          <Text style={[styles.smallAddText, { color: palette.primaryText }]}>
            Customize
          </Text>
        </Pressable>
      </View>

      {/* Accounts Section */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, paddingRight: spacing.sm }}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Accounts & Wallets
          </Text>
          <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
            Net Worth: {formatINR(netWorthPaise)} · Tap any account to rename or edit
          </Text>
        </View>
        <Pressable
          onPress={() => openAccountModal()}
          style={[styles.smallAddBtn, { backgroundColor: palette.primary }]}
        >
          <Ionicons name="add" size={16} color={palette.onPrimary} />
          <Text style={[styles.smallAddText, { color: palette.onPrimary }]}>
            Add Account
          </Text>
        </Pressable>
      </View>

      {/* Account Buckets Overview */}
      <View style={styles.bucketGrid}>
        {(
          [
            { type: 'bank', label: 'Bank Accounts', icon: 'business', color: palette.primary },
            { type: 'wallet', label: 'Digital Wallets', icon: 'wallet', color: palette.transfer },
            { type: 'cash', label: 'Cash in Hand', icon: 'cash', color: palette.income },
            { type: 'card', label: 'Credit Cards', icon: 'card', color: '#7C3AED' },
          ] as const
        ).map((bucket) => {
          const info = accountTypeTotals[bucket.type];
          return (
            <Pressable
              key={bucket.type}
              onPress={() => openAccountModal(undefined, bucket.type)}
              style={[
                styles.bucketCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.bucketTop}>
                <Ionicons
                  name={bucket.icon as keyof typeof Ionicons.glyphMap}
                  size={16}
                  color={bucket.color}
                />
                <Text style={[styles.bucketCount, { color: palette.textMuted }]}>
                  {info.count} {info.count === 1 ? 'acc' : 'accs'}
                </Text>
              </View>
              <Text style={[styles.bucketName, { color: palette.textSecondary }]}>
                {bucket.label}
              </Text>
              <Text
                style={[
                  styles.bucketTotal,
                  {
                    color:
                      info.totalPaise < 0 ? palette.expense : palette.textPrimary,
                  },
                ]}
              >
                {formatINR(info.totalPaise)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.listGap}>
        {(
          [
            { type: 'bank', title: 'Bank Accounts' },
            { type: 'wallet', title: 'Digital Wallets' },
            { type: 'cash', title: 'Cash' },
            { type: 'card', title: 'Credit Cards' },
          ] as const
        ).map((group) => {
          const groupAccounts = state.accounts.filter((a) => a.type === group.type);
          if (groupAccounts.length === 0) return null;
          return (
            <View key={group.type} style={styles.groupBlock}>
              <View style={styles.groupHeaderRow}>
                <Text style={[styles.groupTitle, { color: palette.textSecondary }]}>
                  {group.title}
                </Text>
                <Pressable onPress={() => openAccountModal(undefined, group.type)}>
                  <Text style={[styles.groupAddLink, { color: palette.primaryText }]}>
                    + Add
                  </Text>
                </Pressable>
              </View>

              {groupAccounts.map((acc) => {
                const bal = balances[acc.id] ?? acc.openingBalancePaise;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => openAccountModal(acc)}
                    style={[
                      styles.itemRow,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        opacity: acc.archived ? 0.55 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.iconBox, { backgroundColor: `${acc.color}20` }]}>
                      <Ionicons
                        name={acc.icon as keyof typeof Ionicons.glyphMap}
                        size={20}
                        color={acc.color}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
                        {acc.name} {acc.archived ? '(Archived)' : ''}
                      </Text>
                      <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                        {ACCOUNT_TYPE_META[acc.type].label} · Opening{' '}
                        {formatINR(acc.openingBalancePaise)}
                      </Text>
                    </View>
                    <View style={styles.itemAmtCol}>
                      <Text
                        style={[
                          styles.itemAmt,
                          { color: bal < 0 ? palette.expense : palette.textPrimary },
                        ]}
                      >
                        {formatINR(bal)}
                      </Text>
                      <Ionicons
                        name="create-outline"
                        size={15}
                        color={palette.textMuted}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </View>

      {/* Custom Categories Section */}
      <View style={styles.sectionHeader}>
        <View>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Categories
          </Text>
          <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
            {state.categories.length} total ({customCategories.length} custom)
          </Text>
        </View>
        <Pressable
          onPress={() => {
            setConfirmDeleteCatId(null);
            setCatError(null);
            setCatModalOpen(true);
          }}
          style={[styles.smallAddBtn, { backgroundColor: palette.primarySoft }]}
        >
          <Ionicons name="add" size={16} color={palette.primaryText} />
          <Text style={[styles.smallAddText, { color: palette.primaryText }]}>
            Add Category
          </Text>
        </Pressable>
      </View>

      {customCategories.length > 0 && (
        <View style={styles.customCatWrap}>
          {customCategories.map((cat) => {
            const isConfirming = confirmDeleteCatId === cat.id;
            return (
              <View
                key={cat.id}
                style={[
                  styles.customCatChip,
                  {
                    backgroundColor: isConfirming
                      ? palette.dangerSoft
                      : palette.surface,
                    borderColor: isConfirming ? palette.danger : palette.border,
                  },
                ]}
              >
                <Ionicons
                  name={cat.icon as keyof typeof Ionicons.glyphMap}
                  size={15}
                  color={cat.color}
                />
                <Text style={[styles.customCatText, { color: palette.textPrimary }]}>
                  {cat.name}
                </Text>
                {isConfirming ? (
                  <>
                    <Pressable
                      onPress={() => {
                        deleteCategory(cat.id);
                        setConfirmDeleteCatId(null);
                      }}
                      style={[
                        styles.catConfirmBtn,
                        { backgroundColor: palette.danger },
                      ]}
                    >
                      <Text style={styles.catConfirmText}>Confirm</Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel="Cancel category delete"
                      onPress={() => setConfirmDeleteCatId(null)}
                    >
                      <Ionicons name="close" size={15} color={palette.textMuted} />
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    accessibilityLabel={`Delete ${cat.name} category`}
                    onPress={() => setConfirmDeleteCatId(cat.id)}
                  >
                    <Ionicons name="close-circle" size={16} color={palette.textMuted} />
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Export & Backup Section */}
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        Export & Backup
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Pressable onPress={handleExportCSV} style={styles.actionRow}>
          <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="document-text" size={20} color={palette.primaryText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
              Export Ledger as CSV
            </Text>
            <Text style={[styles.itemSub, { color: palette.textMuted }]}>
              Share spreadsheet of {state.transactions.length} transactions
            </Text>
          </View>
          <Ionicons name="share-outline" size={20} color={palette.textMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: palette.border }]} />

        <Pressable onPress={handleExportJSON} style={styles.actionRow}>
          <View style={[styles.iconBox, { backgroundColor: palette.transferSoft }]}>
            <Ionicons name="cloud-download" size={20} color={palette.transfer} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
              Export Full JSON Backup
            </Text>
            <Text style={[styles.itemSub, { color: palette.textMuted }]}>
              Includes accounts, budgets, bills, goals & ledger
            </Text>
          </View>
          <Ionicons name="share-outline" size={20} color={palette.textMuted} />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: palette.border }]} />

        <Pressable onPress={handlePickBackup} style={styles.actionRow}>
          <View style={[styles.iconBox, { backgroundColor: palette.warningSoft }]}>
            <Ionicons name="folder-open" size={20} color={palette.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
              Restore from JSON Backup
            </Text>
            <Text style={[styles.itemSub, { color: palette.textMuted }]}>
              Select a KFT .json backup file from Android storage
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={palette.textMuted} />
        </Pressable>
      </View>

      {/* Security & App Lock */}
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        Security & App Lock
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.actionRow}>
          <View
            style={[
              styles.iconBox,
              {
                backgroundColor: lockStatus.config.enabled
                  ? palette.incomeSoft
                  : palette.surfaceAlt,
              },
            ]}
          >
            <Ionicons
              name={lockStatus.config.enabled ? 'lock-closed' : 'lock-open-outline'}
              size={20}
              color={
                lockStatus.config.enabled ? palette.income : palette.textMuted
              }
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
              App Lock {lockStatus.config.enabled ? 'Active' : 'Off'}
            </Text>
            <Text style={[styles.itemSub, { color: palette.textMuted }]}>
              {lockStatus.config.enabled
                ? lockStatus.config.biometricEnabled && lockStatus.biometricAvailable
                  ? `Protected by 4-digit PIN + ${lockStatus.biometricLabel}`
                  : 'Protected by 4-digit PIN (SecureStore)'
                : 'Require a 4-digit PIN & biometrics to open KFT'}
            </Text>
          </View>
        </View>

        {!lockStatus.config.enabled ? (
          <Pressable
            onPress={() => setPinModalMode('setup')}
            style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
              Enable App Lock (4-Digit PIN)
            </Text>
          </Pressable>
        ) : (
          <>
            <View style={[styles.divider, { backgroundColor: palette.border }]} />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
                  {lockStatus.biometricLabel}
                </Text>
                <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                  {lockStatus.biometricAvailable
                    ? 'Unlock quickly using device sensor'
                    : 'Not enrolled or unavailable on this device'}
                </Text>
              </View>
              <Switch
                disabled={!lockStatus.biometricAvailable}
                value={
                  lockStatus.biometricAvailable &&
                  lockStatus.config.biometricEnabled
                }
                onValueChange={(val) =>
                  updateLockConfig({ biometricEnabled: val })
                }
                trackColor={{ false: palette.border, true: palette.primarySoft }}
                thumbColor={
                  lockStatus.biometricAvailable &&
                  lockStatus.config.biometricEnabled
                    ? palette.primary
                    : palette.textMuted
                }
              />
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Auto-Lock When Leaving App
            </Text>
            <View style={styles.themeRow}>
              {(
                [
                  { id: 'immediate', label: 'Immediate' },
                  { id: '1m', label: '1 min' },
                  { id: 'off', label: 'Launch only' },
                ] as { id: AutoLockMode; label: string }[]
              ).map((opt) => {
                const active = lockStatus.config.autoLock === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => updateLockConfig({ autoLock: opt.id })}
                    style={[
                      styles.themeChip,
                      {
                        backgroundColor: active
                          ? palette.primarySoft
                          : palette.surfaceAlt,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.themeChipText,
                        {
                          color: active
                            ? palette.primaryText
                            : palette.textSecondary,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setPinModalMode('change')}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: palette.surfaceAlt },
                ]}
              >
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: palette.textPrimary },
                  ]}
                >
                  Change PIN
                </Text>
              </Pressable>
              <Pressable
                onPress={lockNow}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: palette.primarySoft },
                ]}
              >
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: palette.primaryText },
                  ]}
                >
                  Lock Now
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPinModalMode('disable')}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: palette.dangerSoft },
                ]}
              >
                <Text
                  style={[styles.secondaryBtnText, { color: palette.danger }]}
                >
                  Disable
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>

      {/* Appearance & Data */}
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        Preferences & Data
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
          App Theme
        </Text>
        <View style={styles.themeRow}>
          {(['system', 'light', 'dark'] as ThemePreference[]).map((pref) => {
            const active = state.themePreference === pref;
            return (
              <Pressable
                key={pref}
                onPress={() => setThemePreference(pref)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.themeChipText,
                    { color: active ? palette.primaryText : palette.textSecondary },
                  ]}
                >
                  {pref.charAt(0).toUpperCase() + pref.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.rowGap}>
          <Pressable
            onPress={() => {
              loadSampleData();
              setConfirmReset(false);
              setStatusMessage({
                ok: true,
                text: 'Loaded sample Indian Rupee dataset.',
              });
            }}
            style={[styles.secondaryBtn, { backgroundColor: palette.primarySoft }]}
          >
            <Text style={[styles.secondaryBtnText, { color: palette.primaryText }]}>
              Load Sample Data
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              resetAllData();
              setConfirmReset(false);
              setStatusMessage({
                ok: true,
                text: 'Cleared all data to a clean starter slate.',
              });
            }}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: confirmReset ? palette.danger : palette.dangerSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.secondaryBtnText,
                { color: confirmReset ? '#FFFFFF' : palette.danger },
              ]}
            >
              {confirmReset ? 'Tap Again to Wipe' : 'Reset All Data'}
            </Text>
          </Pressable>
        </View>

        <View
          style={[
            styles.deviceInfoBox,
            { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
          ]}
        >
          <Ionicons name="hardware-chip-outline" size={16} color={palette.primaryText} />
          <Text style={[styles.deviceInfoText, { color: palette.textSecondary }]}>
            {branding.appName} · Foreground only (0 background tasks) · Local data ~{storageSizeKB} KB
          </Text>
        </View>
      </View>

      {/* Account Add/Edit Modal */}
      {accModalOpen && (
        <Modal
          visible={accModalOpen && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={() => setAccModalOpen(false)}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable style={styles.modalScrim} onPress={() => setAccModalOpen(false)} />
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
              {editingAcc ? 'Edit Account' : 'Add Account'}
            </Text>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Account Name
            </Text>
            <View
              style={[
                styles.inputWithClear,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                },
              ]}
            >
              <TextInput
                value={accName}
                onChangeText={setAccName}
                placeholder="Account name (e.g. HDFC Savings, SBI, Cash)"
                placeholderTextColor={palette.textMuted}
                selectTextOnFocus
                style={[styles.inputFlex, { color: palette.textPrimary }]}
              />
              {accName.length > 0 && (
                <Pressable
                  accessibilityLabel="Clear account name"
                  onPress={() => setAccName('')}
                  hitSlop={6}
                >
                  <Ionicons name="close-circle" size={18} color={palette.textMuted} />
                </Pressable>
              )}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Account Type
            </Text>
            <View style={styles.typeGrid}>
              {(['bank', 'cash', 'card', 'wallet'] as AccountType[]).map((t) => {
                const active = accType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setAccType(t)}
                    style={[
                      styles.typeChip,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.themeChipText,
                        { color: active ? palette.primaryText : palette.textSecondary },
                      ]}
                    >
                      {ACCOUNT_TYPE_META[t].label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              Opening Balance (₹)
            </Text>
            <TextInput
              value={accOpeningText}
              onChangeText={setAccOpeningText}
              placeholder="0"
              placeholderTextColor={palette.textMuted}
              keyboardType="numbers-and-punctuation"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm }}
            >
              {COLOR_SWATCHES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setAccColor(c)}
                  style={[
                    styles.swatchDot,
                    {
                      backgroundColor: c,
                      borderWidth: accColor === c ? 3 : 0,
                      borderColor: palette.textPrimary,
                    },
                  ]}
                />
              ))}
            </ScrollView>

            {accError && (
              <Text style={[styles.errorText, { color: palette.danger }]}>{accError}</Text>
            )}

            <View style={styles.rowGap}>
              {editingAcc && (editingAcc.archived || activeAccounts.length > 1) && (
                <Pressable
                  onPress={() => {
                    updateAccount(editingAcc.id, { archived: !editingAcc.archived });
                    setAccModalOpen(false);
                  }}
                  style={[styles.secondaryBtn, { backgroundColor: palette.surfaceAlt }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: palette.textSecondary }]}>
                    {editingAcc.archived ? 'Restore' : 'Archive'}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => setAccModalOpen(false)}
                style={[styles.secondaryBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveAccount}
                style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                  Save
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      )}

      {/* Custom Category Modal */}
      {catModalOpen && (
        <Modal
          visible={catModalOpen && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={() => setCatModalOpen(false)}
        >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable style={styles.modalScrim} onPress={() => setCatModalOpen(false)} />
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
              New Custom Category
            </Text>

            <View style={styles.rowGap}>
              {(['expense', 'income'] as CategoryKind[]).map((k) => {
                const active = catKind === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setCatKind(k)}
                    style={[
                      styles.typeChip,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.themeChipText,
                        { color: active ? palette.primaryText : palette.textSecondary },
                      ]}
                    >
                      {k === 'expense' ? 'Expense' : 'Income'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={catName}
              onChangeText={setCatName}
              placeholder="Category name (e.g. Pets, Gym)"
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

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm }}
            >
              {COLOR_SWATCHES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCatColor(c)}
                  style={[
                    styles.swatchDot,
                    {
                      backgroundColor: c,
                      borderWidth: catColor === c ? 3 : 0,
                      borderColor: palette.textPrimary,
                    },
                  ]}
                />
              ))}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm }}
            >
              {ICON_SWATCHES.map((ic) => (
                <Pressable
                  key={ic}
                  onPress={() => setCatIcon(ic)}
                  style={[
                    styles.iconOption,
                    {
                      backgroundColor:
                        catIcon === ic ? palette.primarySoft : palette.surfaceAlt,
                      borderColor: catIcon === ic ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={ic as keyof typeof Ionicons.glyphMap}
                    size={18}
                    color={catColor}
                  />
                </Pressable>
              ))}
            </ScrollView>

            {catError && (
              <Text style={[styles.errorText, { color: palette.danger }]}>{catError}</Text>
            )}

            <View style={styles.rowGap}>
              <Pressable
                onPress={() => setCatModalOpen(false)}
                style={[styles.secondaryBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.textSecondary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveCategory}
                style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                  Add Category
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      )}
      {/* App Branding Modal */}
      {brandModalOpen && (
        <Modal
          visible={brandModalOpen && !hideModals}
          transparent
          animationType="slide"
          onRequestClose={() => setBrandModalOpen(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalBackdrop}
          >
            <Pressable
              style={styles.modalScrim}
              onPress={() => setBrandModalOpen(false)}
            />
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: palette.surface,
                  maxHeight: '88%',
                  paddingBottom: Math.max(insets.bottom, spacing.lg),
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
                Customize App Name & Avatar
              </Text>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.md }}
              >

              <View
                style={[
                  styles.brandPreviewBox,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                ]}
              >
                <BrandAvatar
                  branding={brandDraftPreview}
                  size={44}
                  borderRadius={12}
                  borderColor={palette.border}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.brandPreviewName, { color: palette.textPrimary }]}
                    numberOfLines={1}
                  >
                    {brandDraftPreview.appName}
                  </Text>
                  {brandDraftPreview.appSubtitle.length > 0 && (
                    <Text
                      style={[styles.itemSub, { color: palette.textMuted }]}
                      numberOfLines={1}
                    >
                      {brandDraftPreview.appSubtitle}
                    </Text>
                  )}
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                App Name
              </Text>
              <TextInput
                value={brandName}
                onChangeText={setBrandName}
                maxLength={24}
                placeholder="e.g. KFT, MyFin, Yash Ledger"
                placeholderTextColor={palette.textMuted}
                selectTextOnFocus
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
                Subtitle (Optional)
              </Text>
              <TextInput
                value={brandSubtitle}
                onChangeText={setBrandSubtitle}
                maxLength={40}
                placeholder="e.g. KYRs Fin Tracker (or leave blank)"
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
                Avatar Style
              </Text>
              <View style={styles.themeRow}>
                {(
                  [
                    { id: 'default', label: 'Default' },
                    { id: 'monogram', label: 'Initials' },
                    { id: 'icon', label: 'Icon' },
                    { id: 'image', label: 'Photo' },
                  ] as { id: AppAvatarPreset; label: string }[]
                ).map((opt) => {
                  const active = brandAvatarType === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        setBrandAvatarType(opt.id);
                        setBrandError(null);
                      }}
                      style={[
                        styles.themeChip,
                        {
                          backgroundColor: active
                            ? palette.primarySoft
                            : palette.surfaceAlt,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.themeChipText,
                          {
                            color: active
                              ? palette.primaryText
                              : palette.textSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {(brandAvatarType === 'monogram' || brandAvatarType === 'icon') && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.sm }}
                >
                  {COLOR_SWATCHES.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setBrandAvatarColor(c)}
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: c,
                          borderWidth: brandAvatarColor === c ? 3 : 0,
                          borderColor: palette.textPrimary,
                        },
                      ]}
                    />
                  ))}
                </ScrollView>
              )}

              {brandAvatarType === 'icon' && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.sm }}
                >
                  {ICON_SWATCHES.map((ic) => (
                    <Pressable
                      key={ic}
                      onPress={() => setBrandAvatarIcon(ic)}
                      style={[
                        styles.iconOption,
                        {
                          backgroundColor:
                            brandAvatarIcon === ic
                              ? palette.primarySoft
                              : palette.surfaceAlt,
                          borderColor:
                            brandAvatarIcon === ic ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={ic as keyof typeof Ionicons.glyphMap}
                        size={18}
                        color={brandAvatarColor}
                      />
                    </Pressable>
                  ))}
                </ScrollView>
              )}

              {brandAvatarType === 'image' && (
                <Pressable
                  disabled={pickingAvatar}
                  onPress={() => void handlePickAvatarPhoto()}
                  style={[
                    styles.secondaryBtn,
                    {
                      flex: 0,
                      backgroundColor: palette.primarySoft,
                      flexDirection: 'row',
                      gap: spacing.sm,
                    },
                  ]}
                >
                  <Ionicons
                    name="image-outline"
                    size={18}
                    color={palette.primaryText}
                  />
                  <Text
                    style={[styles.secondaryBtnText, { color: palette.primaryText }]}
                  >
                    {pickingAvatar
                      ? 'Opening Picker...'
                      : brandAvatarUri
                        ? 'Change Custom Photo'
                        : 'Choose Photo from Device'}
                  </Text>
                </Pressable>
              )}

              {brandError && (
                <Text style={[styles.errorText, { color: palette.danger }]}>
                  {brandError}
                </Text>
              )}
              </ScrollView>

              <View style={styles.rowGap}>
                <Pressable
                  onPress={handleResetBranding}
                  style={[styles.secondaryBtn, { backgroundColor: palette.surfaceAlt }]}
                >
                  <Text
                    style={[styles.secondaryBtnText, { color: palette.textSecondary }]}
                  >
                    Reset
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setBrandModalOpen(false)}
                  style={[styles.secondaryBtn, { backgroundColor: palette.surfaceAlt }]}
                >
                  <Text
                    style={[styles.secondaryBtnText, { color: palette.textSecondary }]}
                  >
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveBranding}
                  style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
                >
                  <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                    Save
                  </Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {/* Security PIN Modal */}
      {pinModalMode && (
        <PinSetupModal
          visible={Boolean(pinModalMode) && !hideModals}
          mode={pinModalMode}
          palette={palette}
          onClose={() => setPinModalMode(null)}
          onCompleted={async (completedMode) => {
            if (completedMode === 'disable') {
              await disableAppLock();
              setStatusMessage({ ok: true, text: 'App Lock disabled.' });
            } else if (completedMode === 'change') {
              setStatusMessage({ ok: true, text: 'App Lock PIN updated.' });
            } else {
              await enableAppLockAfterPinSet();
              setStatusMessage({
                ok: true,
                text: 'App Lock enabled! KFT will now ask for PIN/Biometrics.',
              });
            }
            setPinModalMode(null);
          }}
        />
      )}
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
  screenTitle: { fontSize: 24, fontWeight: '800' },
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
  storageErrorActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  storageRetryBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  storageRetryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  statusText: { flex: 1, fontSize: 13, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionSub: { fontSize: 12, fontWeight: '500' },
  smallAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
  },
  smallAddText: { fontSize: 12, fontWeight: '700' },
  bucketGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  bucketCard: {
    width: '48.5%',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: 3,
  },
  bucketTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bucketCount: { fontSize: 11, fontWeight: '600' },
  bucketName: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  bucketTotal: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  groupBlock: { gap: spacing.sm, marginTop: spacing.xs },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  groupAddLink: { fontSize: 12, fontWeight: '700' },
  listGap: { gap: spacing.sm },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontSize: 15, fontWeight: '700' },
  itemSub: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  itemAmtCol: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemAmt: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  brandBadgeText: { fontSize: 10, fontWeight: '700' },
  brandPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  brandPreviewName: { fontSize: 18, fontWeight: '800' },
  inputWithClear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  inputFlex: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    height: '100%',
  },
  customCatWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  customCatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  customCatText: { fontSize: 12, fontWeight: '700' },
  catConfirmBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  catConfirmText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSub: { fontSize: 13, lineHeight: 18 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
  },
  divider: { height: 1 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  themeRow: { flexDirection: 'row', gap: spacing.sm },
  themeChip: {
    flex: 1,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeChipText: { fontSize: 13, fontWeight: '700' },
  rowGap: { flexDirection: 'row', gap: spacing.sm },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', width: '100%' },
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
  modalTitle: { fontSize: 18, fontWeight: '800' },
  input: {
    width: '100%',
    minWidth: 0,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  typeChip: {
    flex: 1,
    minWidth: '45%',
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: { width: 30, height: 30, borderRadius: 15 },
  iconOption: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  deviceInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  deviceInfoText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
