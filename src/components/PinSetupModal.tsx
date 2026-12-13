import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, spacing, type ThemePalette } from '../constants/theme';
import { setAppPin, verifyAppPin } from '../storage/appLock';
import { triggerLightHaptic, triggerSuccessHaptic } from '../utils/haptics';
import { PIN_LENGTH } from '../utils/pinLogic';

export type PinModalMode = 'setup' | 'change' | 'disable';

interface PinSetupModalProps {
  visible: boolean;
  mode: PinModalMode;
  palette: ThemePalette;
  onClose: () => void;
  onCompleted: (mode: PinModalMode) => void;
}

type PinStep = 'verify_current' | 'enter_new' | 'confirm_new';

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'back'],
];

export function PinSetupModal({
  visible,
  mode,
  palette,
  onClose,
  onCompleted,
}: PinSetupModalProps) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<PinStep>(
    mode === 'setup' ? 'enter_new' : 'verify_current'
  );
  const [digits, setDigits] = useState('');
  const [draftNewPin, setDraftNewPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setStep(mode === 'setup' ? 'enter_new' : 'verify_current');
    setDigits('');
    setDraftNewPin('');
    setError(null);
    setBusy(false);
  }, [visible, mode]);

  const title =
    step === 'verify_current'
      ? mode === 'disable'
        ? 'Verify PIN to Disable Lock'
        : 'Enter Current PIN'
      : step === 'enter_new'
        ? mode === 'change'
          ? 'Enter New 4-Digit PIN'
          : 'Create 4-Digit PIN'
        : 'Confirm 4-Digit PIN';

  const handleCompleteDigits = async (candidate: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (step === 'verify_current') {
        const ok = await verifyAppPin(candidate);
        if (!ok) {
          triggerLightHaptic();
          setDigits('');
          setError('Current PIN is incorrect.');
          return;
        }
        if (mode === 'disable') {
          triggerSuccessHaptic();
          onCompleted('disable');
          return;
        }
        triggerLightHaptic();
        setDigits('');
        setError(null);
        setStep('enter_new');
        return;
      }

      if (step === 'enter_new') {
        triggerLightHaptic();
        setDraftNewPin(candidate);
        setDigits('');
        setError(null);
        setStep('confirm_new');
        return;
      }

      if (candidate !== draftNewPin) {
        triggerLightHaptic();
        setDigits('');
        setError('PINs did not match. Enter new PIN again.');
        setStep('enter_new');
        setDraftNewPin('');
        return;
      }

      await setAppPin(candidate);
      triggerSuccessHaptic();
      onCompleted(mode);
    } finally {
      setBusy(false);
    }
  };

  const handleKey = (key: string) => {
    if (busy || !key) return;
    if (key === 'back') {
      triggerLightHaptic();
      setDigits((prev) => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (!/^\d$/.test(key) || digits.length >= PIN_LENGTH) return;
    triggerLightHaptic();
    const next = digits + key;
    setDigits(next);
    setError(null);
    if (next.length === PIN_LENGTH) {
      handleCompleteDigits(next);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.scrim} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: palette.surfaceAlt }]}
            >
              <Ionicons name="close" size={20} color={palette.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.dotsRow}>
            {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
              const filled = idx < digits.length;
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

          <View style={styles.msgSlot}>
            {error ? (
              <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
            ) : (
              <Text style={[styles.hintText, { color: palette.textMuted }]}>
                Stored as a salted SHA-256 hash in device SecureStore
              </Text>
            )}
          </View>

          <View style={styles.keypad}>
            {KEYPAD_ROWS.map((row, idx) => (
              <View key={idx} style={styles.keypadRow}>
                {row.map((key, kIdx) =>
                  key === '' ? (
                    <View key={`sp_${kIdx}`} style={styles.keySpacer} />
                  ) : (
                    <Pressable
                      key={key}
                      disabled={busy}
                      onPress={() => handleKey(key)}
                      style={({ pressed }) => [
                        styles.keyBtn,
                        {
                          backgroundColor: pressed
                            ? palette.primarySoft
                            : palette.surfaceAlt,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      {key === 'back' ? (
                        <Ionicons
                          name="backspace-outline"
                          size={22}
                          color={palette.textPrimary}
                        />
                      ) : (
                        <Text style={[styles.keyText, { color: palette.textPrimary }]}>
                          {key}
                        </Text>
                      )}
                    </Pressable>
                  )
                )}
              </View>
            ))}
          </View>
        </View>
      </View>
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
    overflow: 'hidden',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
    marginTop: spacing.sm,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  msgSlot: {
    minHeight: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  hintText: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
  keypad: {
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  keySpacer: {
    flex: 1,
    height: 52,
  },
  keyBtn: {
    flex: 1,
    height: 52,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 20,
    fontWeight: '700',
  },
});
