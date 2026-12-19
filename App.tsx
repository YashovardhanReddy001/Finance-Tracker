import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Image,
  Platform,
  StyleSheet,
  View,
  type AppStateStatus,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BottomNavBar } from './src/components/BottomNavBar';
import { ChatLoggerModal } from './src/components/ChatLoggerModal';
import { LockScreen } from './src/components/LockScreen';
import { QuickAddModal } from './src/components/QuickAddModal';
import { FinanceProvider, useFinance } from './src/context/FinanceContext';
import { AccountsSettingsScreen } from './src/screens/AccountsSettingsScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { PlanningScreen } from './src/screens/PlanningScreen';
import { TransactionsScreen } from './src/screens/TransactionsScreen';
import { isAutoLockSuppressed } from './src/storage/appLock';
import type { AppTab, Transaction, TransactionType } from './src/types/finance';
import { cleanupExportCache } from './src/utils/fileAdapter';
import { shouldLockOnResume } from './src/utils/pinLogic';

function MainApp() {
  const {
    isLoading,
    palette,
    branding,
    dueBillsCount,
    lockStatus,
    isLocked,
    unlockApp,
    lockNow,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [quickAddInitialType, setQuickAddInitialType] =
    useState<TransactionType>('expense');
  const [quickAddInitialAccountId, setQuickAddInitialAccountId] = useState<
    string | undefined
  >(undefined);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isPrivacyCurtain, setIsPrivacyCurtain] = useState(false);
  const backgroundedAtRef = useRef<number | null>(null);

  const showLockOverlay = isLocked || (isPrivacyCurtain && lockStatus.config.enabled);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const lockActive = lockStatus.config.enabled && lockStatus.hasPin;
      if (!lockActive) {
        setIsPrivacyCurtain(false);
        backgroundedAtRef.current = null;
        return;
      }

      if (nextState !== 'active') {
        if (!isAutoLockSuppressed()) {
          setIsPrivacyCurtain(true);
        }
        if (nextState === 'background') {
          backgroundedAtRef.current = Date.now();
        }
      } else {
        setIsPrivacyCurtain(false);
        if (
          shouldLockOnResume(
            lockStatus.config,
            backgroundedAtRef.current,
            Date.now(),
            isAutoLockSuppressed()
          )
        ) {
          lockNow();
        }
        backgroundedAtRef.current = null;
      }
    });
    return () => sub.remove();
  }, [lockStatus, lockNow]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showLockOverlay) {
        return false;
      }
      if (quickAddOpen) {
        setQuickAddOpen(false);
        return true;
      }
      if (chatOpen) {
        setChatOpen(false);
        return true;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [showLockOverlay, quickAddOpen, chatOpen, activeTab]);

  const openQuickAdd = (
    initialType: TransactionType = 'expense',
    initialAccountId?: string
  ) => {
    setEditingTx(null);
    setQuickAddInitialType(initialType);
    setQuickAddInitialAccountId(initialAccountId);
    setQuickAddOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setQuickAddOpen(true);
  };

  if (isLoading) {
    return (
      <SafeAreaView
        style={[styles.loadingRoot, { backgroundColor: palette.bg }]}
        edges={['top', 'bottom']}
      >
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
        <Image
          source={require('./assets/kft-logo.png')}
          style={styles.loadingLogo}
          resizeMode="cover"
        />
        <ActivityIndicator size="large" color={palette.primary} />
      </SafeAreaView>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        style={
          showLockOverlay && isPrivacyCurtain && !isLocked
            ? 'light'
            : palette.mode === 'dark'
              ? 'light'
              : 'dark'
        }
      />

      <SafeAreaView
        style={[styles.root, { backgroundColor: palette.bg }]}
        edges={['top']}
        pointerEvents={showLockOverlay ? 'none' : 'auto'}
        accessibilityElementsHidden={showLockOverlay}
        importantForAccessibility={showLockOverlay ? 'no-hide-descendants' : 'auto'}
      >
        <View style={styles.screenArea}>
          {activeTab === 'dashboard' && (
            <DashboardScreen
              onOpenQuickAdd={openQuickAdd}
              onOpenChat={() => setChatOpen(true)}
              onEditTransaction={openEditTx}
              onNavigateTab={setActiveTab}
            />
          )}
          {activeTab === 'transactions' && (
            <TransactionsScreen onEditTransaction={openEditTx} />
          )}
          {activeTab === 'planning' && <PlanningScreen hideModals={showLockOverlay} />}
          {activeTab === 'analytics' && <AnalyticsScreen />}
          {activeTab === 'settings' && (
            <AccountsSettingsScreen hideModals={showLockOverlay} />
          )}
        </View>

        <BottomNavBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onPressQuickAdd={() => openQuickAdd('expense')}
          palette={palette}
          dueBillsCount={dueBillsCount}
        />

        {quickAddOpen && (
          <QuickAddModal
            visible={quickAddOpen && !showLockOverlay}
            onClose={() => {
              setQuickAddOpen(false);
              setEditingTx(null);
            }}
            editingTransaction={editingTx}
            initialType={quickAddInitialType}
            initialAccountId={quickAddInitialAccountId}
          />
        )}

        {chatOpen && (
          <ChatLoggerModal
            visible={chatOpen && !showLockOverlay}
            onClose={() => setChatOpen(false)}
            onEditTransaction={openEditTx}
          />
        )}
      </SafeAreaView>

      {showLockOverlay && (
        <View
          style={[StyleSheet.absoluteFill, styles.lockOverlay]}
          accessibilityViewIsModal
        >
          <LockScreen
            palette={palette}
            branding={branding}
            biometricEnabled={lockStatus.config.biometricEnabled}
            biometricAvailable={lockStatus.biometricAvailable}
            biometricLabel={lockStatus.biometricLabel}
            privacyCurtainOnly={isPrivacyCurtain && !isLocked}
            onUnlock={unlockApp}
          />
        </View>
      )}
    </View>
  );
}

export default function App() {
  useEffect(() => {
    void cleanupExportCache();
  }, []);

  return (
    <SafeAreaProvider>
      <FinanceProvider>
        <MainApp />
      </FinanceProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  loadingLogo: {
    width: 72,
    height: 72,
    borderRadius: 18,
  },
  root: {
    flex: 1,
  },
  screenArea: {
    flex: 1,
    position: 'relative',
  },
  lockOverlay: {
    zIndex: 9999,
    elevation: 9999,
  },
});
