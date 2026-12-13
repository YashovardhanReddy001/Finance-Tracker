import type { ColorSchemeName } from 'react-native';
import type { ThemePreference } from '../types/finance';

export interface ThemePalette {
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceAlt: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  onPrimary: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  transfer: string;
  transferSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  heroBg: string;
  heroSurface: string;
  heroText: string;
  heroMuted: string;
  tabBarBg: string;
  shadowColor: string;
}

export const lightPalette: ThemePalette = {
  mode: 'light',
  bg: '#F4F7F6',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceAlt: '#ECF2F0',
  border: '#DCE5E2',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  primary: '#0F766E',
  primarySoft: '#CCFBF1',
  primaryText: '#115E59',
  onPrimary: '#FFFFFF',
  income: '#15803D',
  incomeSoft: '#DCFCE7',
  expense: '#BE123C',
  expenseSoft: '#FFE4E6',
  transfer: '#0369A1',
  transferSoft: '#E0F2FE',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  heroBg: '#0D4F4B',
  heroSurface: 'rgba(255,255,255,0.12)',
  heroText: '#F8FAFC',
  heroMuted: '#A7F3D0',
  tabBarBg: '#FFFFFF',
  shadowColor: '#0F172A',
};

export const darkPalette: ThemePalette = {
  mode: 'dark',
  bg: '#090F0E',
  surface: '#111A18',
  surfaceElevated: '#172321',
  surfaceAlt: '#1A2724',
  border: '#253632',
  textPrimary: '#F1F5F9',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  primary: '#2DD4BF',
  primarySoft: '#134E4A',
  primaryText: '#5EEAD4',
  onPrimary: '#042F2E',
  income: '#4ADE80',
  incomeSoft: '#14532D',
  expense: '#FB7185',
  expenseSoft: '#4C0519',
  transfer: '#38BDF8',
  transferSoft: '#0C4A6E',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  heroBg: '#0F3D39',
  heroSurface: 'rgba(255,255,255,0.10)',
  heroText: '#F8FAFC',
  heroMuted: '#99F6E4',
  tabBarBg: '#111A18',
  shadowColor: '#000000',
};

export function resolvePalette(
  preference: ThemePreference,
  systemScheme: ColorSchemeName | null | undefined
): ThemePalette {
  if (preference === 'dark') return darkPalette;
  if (preference === 'light') return lightPalette;
  return systemScheme === 'dark' ? darkPalette : lightPalette;
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 999,
} as const;
