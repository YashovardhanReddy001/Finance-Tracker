import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radii, spacing, type ThemePalette } from '../constants/theme';
import { formatMonthShortYear, shiftMonthKey } from '../utils/date';

interface MonthSwitcherProps {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
  palette: ThemePalette;
}

export function MonthSwitcher({ monthKey, onChange, palette }: MonthSwitcherProps) {
  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        onPress={() => onChange(shiftMonthKey(monthKey, -1))}
        style={styles.arrowBtn}
      >
        <Ionicons name="chevron-back" size={18} color={palette.textPrimary} />
      </Pressable>

      <Text style={[styles.label, { color: palette.textPrimary }]}>
        {formatMonthShortYear(monthKey)}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next month"
        onPress={() => onChange(shiftMonthKey(monthKey, 1))}
        style={styles.arrowBtn}
      >
        <Ionicons name="chevron-forward" size={18} color={palette.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.full,
    borderWidth: 1,
    paddingHorizontal: spacing.xs,
    height: 40,
  },
  arrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
  },
});
