import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  DEFAULT_LOCK_CONFIG,
  constantTimeEqual,
  isValidPinFormat,
  type AppLockConfig,
} from '../utils/pinLogic';

const SECURE_PIN_KEY = 'kft_app_lock_pin_v1';
const LOCK_CONFIG_KEY = 'kft_app_lock_config_v1';
const LOCK_ATTEMPTS_KEY = 'kft_app_lock_attempts_v1';
const HASH_ROUNDS = 250;

let suppressionDepth = 0;
let suppressedUntilMs = 0;

export function beginAutoLockSuppression(): void {
  suppressionDepth += 1;
}

export function endAutoLockSuppression(graceMs = 1500): void {
  suppressionDepth = Math.max(0, suppressionDepth - 1);
  suppressedUntilMs = Math.max(suppressedUntilMs, Date.now() + graceMs);
}

export function setAutoLockSuppressed(suppressed: boolean): void {
  if (suppressed) {
    beginAutoLockSuppression();
  } else {
    endAutoLockSuppression(1500);
  }
}

export function isAutoLockSuppressed(nowMs = Date.now()): boolean {
  return suppressionDepth > 0 || nowMs < suppressedUntilMs;
}

export interface LockStatus {
  config: AppLockConfig;
  hasPin: boolean;
  biometricAvailable: boolean;
  biometricLabel: string;
}

export interface PinLockoutState {
  failedAttempts: number;
  lastFailedAtMs: number | null;
}

async function readProtectedItem(key: string): Promise<string | null> {
  if (Platform.OS !== 'web' && (await SecureStore.isAvailableAsync())) {
    return SecureStore.getItemAsync(key);
  }
  return AsyncStorage.getItem(key);
}

async function writeProtectedItem(key: string, value: string): Promise<void> {
  if (Platform.OS !== 'web' && (await SecureStore.isAvailableAsync())) {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return;
  }
  await AsyncStorage.setItem(key, value);
}

async function deleteProtectedItem(key: string): Promise<void> {
  if (Platform.OS !== 'web' && (await SecureStore.isAvailableAsync())) {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  await AsyncStorage.removeItem(key);
}

export async function loadPinLockoutState(): Promise<PinLockoutState> {
  try {
    const raw = await readProtectedItem(LOCK_ATTEMPTS_KEY);
    if (!raw) {
      return { failedAttempts: 0, lastFailedAtMs: null };
    }
    const parsed = JSON.parse(raw) as Partial<PinLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' &&
      Number.isFinite(parsed.failedAttempts) &&
      parsed.failedAttempts >= 0
        ? Math.floor(parsed.failedAttempts)
        : 0;
    const lastFailedAtMs =
      typeof parsed.lastFailedAtMs === 'number' &&
      Number.isFinite(parsed.lastFailedAtMs)
        ? parsed.lastFailedAtMs
        : null;
    return { failedAttempts, lastFailedAtMs };
  } catch {
    return { failedAttempts: 0, lastFailedAtMs: null };
  }
}

export async function savePinLockoutState(state: PinLockoutState): Promise<void> {
  await writeProtectedItem(LOCK_ATTEMPTS_KEY, JSON.stringify(state));
}

export async function resetPinLockoutState(): Promise<void> {
  await deleteProtectedItem(LOCK_ATTEMPTS_KEY);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function stretchPinHash(pin: string, saltHex: string): Promise<string> {
  let current = `${saltHex}:${pin}:kft_lock`;
  for (let i = 0; i < HASH_ROUNDS; i++) {
    current = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      current
    );
  }
  return current;
}

export async function loadLockConfig(): Promise<AppLockConfig> {
  try {
    let raw = await readProtectedItem(LOCK_CONFIG_KEY);
    if (raw === null) {
      const legacyRaw = await AsyncStorage.getItem(LOCK_CONFIG_KEY);
      if (legacyRaw !== null) {
        await writeProtectedItem(LOCK_CONFIG_KEY, legacyRaw);
        await AsyncStorage.removeItem(LOCK_CONFIG_KEY);
        raw = legacyRaw;
      }
    }
    if (!raw) return { ...DEFAULT_LOCK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      biometricEnabled: parsed.biometricEnabled !== false,
      autoLock:
        parsed.autoLock === '1m' || parsed.autoLock === 'off'
          ? parsed.autoLock
          : 'immediate',
    };
  } catch {
    return { ...DEFAULT_LOCK_CONFIG };
  }
}

export async function saveLockConfig(config: AppLockConfig): Promise<void> {
  await writeProtectedItem(LOCK_CONFIG_KEY, JSON.stringify(config));
}

export async function loadLockStatus(): Promise<LockStatus> {
  const [config, pinRecord] = await Promise.all([
    loadLockConfig(),
    readProtectedItem(SECURE_PIN_KEY),
  ]);

  let biometricAvailable = false;
  let biometricLabel = 'Biometric Unlock';

  if (Platform.OS !== 'web') {
    try {
      const [hasHw, enrolled, types] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
        LocalAuthentication.supportedAuthenticationTypesAsync(),
      ]);
      biometricAvailable = hasHw && enrolled;
      if (
        types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT) &&
        types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
      ) {
        biometricLabel = 'Fingerprint / Face Unlock';
      } else if (
        types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
      ) {
        biometricLabel = 'Fingerprint Unlock';
      } else if (
        types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
      ) {
        biometricLabel = 'Face Unlock';
      }
    } catch {
      biometricAvailable = false;
    }
  }

  return {
    config: pinRecord ? config : { ...config, enabled: false },
    hasPin: Boolean(pinRecord),
    biometricAvailable,
    biometricLabel,
  };
}

export async function setAppPin(pin: string): Promise<void> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const saltBytes = await Crypto.getRandomBytesAsync(16);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await stretchPinHash(pin, saltHex);
  await writeProtectedItem(SECURE_PIN_KEY, `${saltHex}:${hashHex}`);
  await resetPinLockoutState();
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  const record = await readProtectedItem(SECURE_PIN_KEY);
  if (!record) return false;
  const parts = record.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, storedHash] = parts;
  const candidateHash = await stretchPinHash(pin, saltHex);
  return constantTimeEqual(candidateHash, storedHash);
}

export async function removeAppPin(): Promise<void> {
  await deleteProtectedItem(SECURE_PIN_KEY);
  await resetPinLockoutState();
  await deleteProtectedItem(LOCK_CONFIG_KEY);
  await AsyncStorage.removeItem(LOCK_CONFIG_KEY).catch(() => {});
}

export async function promptBiometricUnlock(): Promise<{
  success: boolean;
  error?: string;
}> {
  if (Platform.OS === 'web') {
    return { success: false, error: 'Biometrics are only available on mobile.' };
  }
  beginAutoLockSuppression();
  try {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock KFT (KYRs Fin Tracker)',
      cancelLabel: 'Use PIN',
      fallbackLabel: 'Use Device Lock',
      disableDeviceFallback: false,
    });
    if (res.success) {
      return { success: true };
    }
    return { success: false, error: res.error };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Biometric authentication failed',
    };
  } finally {
    endAutoLockSuppression(1500);
  }
}
