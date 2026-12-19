import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandAvatar } from './BrandAvatar';
import { DEFAULT_APP_BRANDING } from '../constants/defaults';
import { radii, spacing, type ThemePalette } from '../constants/theme';
import type { AppBranding } from '../types/finance';
import {
  loadPinLockoutState,
  promptBiometricUnlock,
  resetPinLockoutState,
  savePinLockoutState,
  verifyAppPin,
} from '../storage/appLock';
import { triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';
import {
  MAX_FAILED_ATTEMPTS,
  PIN_LENGTH,
  getCooldownRemainingMs,
} from '../utils/pinLogic';

interface LockScreenProps {
  palette: ThemePalette;
  branding?: AppBranding;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  biometricLabel: string;
  privacyCurtainOnly?: boolean;
  onUnlock: () => void;
}

const KEYPAD_ROWS: (string | 'bio' | 'back')[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['bio', '0', 'back'],
];

export function LockScreen({
  palette,
  branding = DEFAULT_APP_BRANDING,
  biometricEnabled,
  biometricAvailable,
  biometricLabel,
  privacyCurtainOnly = false,
  onUnlock,
}: LockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [isCheckingLockout, setIsCheckingLockout] = useState(!privacyCurtainOnly);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lastFailedAtMs, setLastFailedAtMs] = useState<number | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const promptedOnceRef = useRef(false);

  const canUseBiometric = biometricEnabled && biometricAvailable;

  useEffect(() => {
    if (privacyCurtainOnly) {
      setIsCheckingLockout(false);
      return;
    }
    let active = true;
    setIsCheckingLockout(true);
    loadPinLockoutState()
      .then((persisted) => {
        if (!active) return;
        const rem = getCooldownRemainingMs(
          persisted.failedAttempts,
          persisted.lastFailedAtMs,
          Date.now()
        );
        if (persisted.failedAttempts >= MAX_FAILED_ATTEMPTS && rem <= 0) {
          setCooldownSec(0);
          setFailedAttempts(0);
          setLastFailedAtMs(null);
          resetPinLockoutState().catch(() => {});
        } else {
          setCooldownSec(rem > 0 ? Math.ceil(rem / 1000) : 0);
          setFailedAttempts(persisted.failedAttempts);
          setLastFailedAtMs(persisted.lastFailedAtMs);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          setIsCheckingLockout(false);
        }
      });
    return () => {
      active = false;
    };
  }, [privacyCurtainOnly]);

  const clearLockoutAndUnlock = useCallback(() => {
    setPin('');
    setError(null);
    setFailedAttempts(0);
    setLastFailedAtMs(null);
    resetPinLockoutState().catch(() => {});
    onUnlock();
  }, [onUnlock]);

  const tryBiometric = useCallback(async () => {
    if (!canUseBiometric || privacyCurtainOnly) return;
    const res = await promptBiometricUnlock();
    if (res.success) {
      triggerSuccessHaptic();
      clearLockoutAndUnlock();
    }
  }, [canUseBiometric, privacyCurtainOnly, clearLockoutAndUnlock]);

  useEffect(() => {
    if (privacyCurtainOnly || promptedOnceRef.current) return;
    if (canUseBiometric) {
      promptedOnceRef.current = true;
      tryBiometric();
    }
  }, [canUseBiometric, privacyCurtainOnly, tryBiometric]);

  useEffect(() => {
    const remMs = getCooldownRemainingMs(failedAttempts, lastFailedAtMs, Date.now());
    if (remMs <= 0) {
      setCooldownSec(0);
      return;
    }
    setCooldownSec(Math.ceil(remMs / 1000));
    const timer = setInterval(() => {
      const left = getCooldownRemainingMs(failedAttempts, lastFailedAtMs, Date.now());
      if (left <= 0) {
        setCooldownSec(0);
        setFailedAttempts(0);
        setLastFailedAtMs(null);
        setError(null);
        resetPinLockoutState().catch(() => {});
        clearInterval(timer);
      } else {
        setCooldownSec(Math.ceil(left / 1000));
      }
    }, 500);
    return () => clearInterval(timer);
  }, [failedAttempts, lastFailedAtMs]);

  const submitPin = async (candidate: string) => {
    if (isCheckingLockout || verifying || cooldownSec > 0) return;
    setVerifying(true);
    try {
      const ok = await verifyAppPin(candidate);
      if (ok) {
        triggerSuccessHaptic();
        clearLockoutAndUnlock();
      } else {
        triggerLightHaptic();
        const nextFails = failedAttempts + 1;
        const now = Date.now();
        setFailedAttempts(nextFails);
        setLastFailedAtMs(now);
        setPin('');
        savePinLockoutState({
          failedAttempts: nextFails,
          lastFailedAtMs: now,
        }).catch(() => {});
        setError(
          nextFails >= MAX_FAILED_ATTEMPTS
            ? 'Too many attempts. Locked for 30 seconds.'
            : 'Incorrect PIN. Try again.'
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleKeyPress = (key: string) => {
    if (isCheckingLockout || verifying || cooldownSec > 0) return;
    if (key === 'bio') {
      tryBiometric();
      return;
    }
    if (key === 'back') {
      triggerLightHaptic();
      setPin((prev) => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (!/^\d$/.test(key) || pin.length >= PIN_LENGTH) return;

    triggerLightHaptic();
    const next = pin + key;
    setPin(next);
    setError(null);
    if (next.length === PIN_LENGTH) {
      submitPin(next);
    }
  };

  if (privacyCurtainOnly) {
    return (
      <SafeAreaView
        style={[styles.curtainRoot, { backgroundColor: '#000000' }]}
        edges={['top', 'bottom']}
      >
        <BrandAvatar
          branding={branding}
          size={72}
          borderRadius={22}
          style={styles.curtainLogo}
        />
        <Text style={styles.curtainTitle}>{branding.appName} Protected</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: palette.bg }]}
      edges={['top', 'bottom']}
    >
      <View style={styles.topSection}>
        <BrandAvatar
          branding={branding}
          size={64}
          borderRadius={20}
          borderColor={palette.border}
          style={styles.logo}
        />
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          {branding.appName} Locked
        </Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Enter your 4-digit PIN to view your finances
        </Text>

        {/* PIN Dots */}
        <View style={styles.dotsRow}>
          {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
            const filled = idx < pin.length;
            return (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    backgroundColor: filled ? palette.primary : 'transparent',
                    borderColor: error
                      ? palette.danger
                      : filled
                        ? palette.primary
                        : palette.border,
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={styles.statusSlot}>
          {cooldownSec > 0 ? (
            <Text style={[styles.errorText, { color: palette.danger }]}>
              Too many attempts. Wait {cooldownSec}s
            </Text>
          ) : error ? (
            <Text style={[styles.errorText, { color: palette.danger }]}>
              {error}
            </Text>
          ) : canUseBiometric ? (
            <Pressable onPress={tryBiometric} style={styles.bioChip}>
              <Ionicons name="finger-print" size={16} color={palette.primaryText} />
              <Text style={[styles.bioChipText, { color: palette.primaryText }]}>
                Tap for {biometricLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Numeric Keypad */}
      <View style={styles.keypad}>
        {KEYPAD_ROWS.map((row, rIdx) => (
          <View key={rIdx} style={styles.keypadRow}>
            {row.map((key) => {
              if (key === 'bio' && !canUseBiometric) {
                return <View key="empty" style={styles.keySpacer} />;
              }
              return (
                <Pressable
                  key={key}
                  disabled={isCheckingLockout || cooldownSec > 0 || verifying}
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    {
                      backgroundColor: pressed
                        ? palette.primarySoft
                        : palette.surface,
                      borderColor: palette.border,
                      opacity: isCheckingLockout || cooldownSec > 0 ? 0.45 : 1,
                    },
                  ]}
                >
                  {key === 'bio' ? (
                    <Ionicons
                      name="finger-print"
                      size={24}
                      color={palette.primary}
                    />
                  ) : key === 'back' ? (
                    <Ionicons
                      name="backspace-outline"
                      size={24}
                      color={palette.textPrimary}
                    />
                  ) : (
                    <Text style={[styles.keyText, { color: palette.textPrimary }]}>
                      {key}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  curtainRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  curtainLogo: {
    width: 84,
    height: 84,
    borderRadius: 20,
  },
  curtainTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  root: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  topSection: {
    alignItems: 'center',
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.lg,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  statusSlot: {
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  bioChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  keypad: {
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
    gap: spacing.md,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  keySpacer: {
    flex: 1,
    height: 60,
  },
  keyBtn: {
    flex: 1,
    height: 60,
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 22,
    fontWeight: '700',
  },
});
