export type AutoLockMode = 'immediate' | '1m' | 'off';

export interface AppLockConfig {
  enabled: boolean;
  biometricEnabled: boolean;
  autoLock: AutoLockMode;
}

export const DEFAULT_LOCK_CONFIG: AppLockConfig = {
  enabled: false,
  biometricEnabled: true,
  autoLock: 'immediate',
};

export const PIN_LENGTH = 4;
export const MAX_FAILED_ATTEMPTS = 5;
export const COOLDOWN_MS = 30_000;

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function shouldLockOnResume(
  config: AppLockConfig,
  backgroundedAtMs: number | null,
  nowMs: number,
  suppressAutoLock: boolean
): boolean {
  if (!config.enabled || suppressAutoLock || config.autoLock === 'off') {
    return false;
  }
  if (backgroundedAtMs === null) {
    return false;
  }
  if (config.autoLock === 'immediate') {
    return true;
  }
  return nowMs - backgroundedAtMs >= 60_000;
}

export function getCooldownRemainingMs(
  failedAttempts: number,
  lastFailedAtMs: number | null,
  nowMs: number
): number {
  if (failedAttempts < MAX_FAILED_ATTEMPTS || lastFailedAtMs === null) {
    return 0;
  }
  const elapsed = nowMs - lastFailedAtMs;
  if (elapsed < 0) return COOLDOWN_MS;
  if (elapsed >= COOLDOWN_MS) return 0;
  return COOLDOWN_MS - elapsed;
}
