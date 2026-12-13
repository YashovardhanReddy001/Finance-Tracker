import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, spacing, type ThemePalette } from '../constants/theme';
import type { AppTab } from '../types/finance';

interface BottomNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onPressQuickAdd: () => void;
  palette: ThemePalette;
  dueBillsCount: number;
}

const LEFT_TABS: {
  id: AppTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'dashboard', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { id: 'transactions', label: 'Ledger', icon: 'receipt-outline', activeIcon: 'receipt' },
];

const RIGHT_TABS: {
  id: AppTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'planning', label: 'Plan', icon: 'calendar-outline', activeIcon: 'calendar' },
  { id: 'analytics', label: 'Charts', icon: 'pie-chart-outline', activeIcon: 'pie-chart' },
  { id: 'settings', label: 'Wallet', icon: 'wallet-outline', activeIcon: 'wallet' },
];

export function BottomNavBar({
  activeTab,
  onSelectTab,
  onPressQuickAdd,
  palette,
  dueBillsCount,
}: BottomNavBarProps) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  const renderTab = (tab: (typeof LEFT_TABS)[number]) => {
    const active = activeTab === tab.id;
    return (
      <Pressable
        key={tab.id}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => onSelectTab(tab.id)}
        style={styles.tabBtn}
      >
        <View
          style={[
            styles.pill,
            active && { backgroundColor: palette.primarySoft },
          ]}
        >
          <Ionicons
            name={active ? tab.activeIcon : tab.icon}
            size={20}
            color={active ? palette.primaryText : palette.textMuted}
          />
          {tab.id === 'planning' && dueBillsCount > 0 && (
            <View style={[styles.badge, { backgroundColor: palette.danger }]}>
              <Text style={styles.badgeText}>
                {dueBillsCount > 9 ? '9+' : dueBillsCount}
              </Text>
            </View>
          )}
        </View>
        <Text
          style={[
            styles.label,
            {
              color: active ? palette.primaryText : palette.textMuted,
              fontWeight: active ? '700' : '500',
            },
          ]}
          numberOfLines={1}
        >
          {tab.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: palette.tabBarBg,
          borderTopColor: palette.border,
          paddingBottom: bottomPad,
        },
      ]}
    >
      {LEFT_TABS.map(renderTab)}

      <View style={styles.addSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add transaction or transfer"
          onPress={onPressQuickAdd}
          style={({ pressed }) => [
            styles.addBtn,
            {
              backgroundColor: palette.primary,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Ionicons name="add" size={26} color={palette.onPrimary} />
        </Pressable>
      </View>

      {RIGHT_TABS.map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    gap: 2,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    position: 'relative',
  },
  label: {
    fontSize: 10,
  },
  addSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  addBtn: {
    width: 46,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 3,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
});
