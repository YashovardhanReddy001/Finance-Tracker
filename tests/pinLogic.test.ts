import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COOLDOWN_MS,
  MAX_FAILED_ATTEMPTS,
  constantTimeEqual,
  getCooldownRemainingMs,
  isValidPinFormat,
  shouldLockOnResume,
  type AppLockConfig,
} from '../src/utils/pinLogic';

test('isValidPinFormat accepts only 4 numeric digits', () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('0000'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('12345'), false);
  assert.equal(isValidPinFormat('12ab'), false);
});

test('constantTimeEqual compares strings accurately', () => {
  assert.equal(constantTimeEqual('abc123', 'abc123'), true);
  assert.equal(constantTimeEqual('abc123', 'abc124'), false);
  assert.equal(constantTimeEqual('abc', 'abcd'), false);
});

test('shouldLockOnResume respects autoLock mode and suppression flag', () => {
  const immediateCfg: AppLockConfig = {
    enabled: true,
    biometricEnabled: true,
    autoLock: 'immediate',
  };
  assert.equal(shouldLockOnResume(immediateCfg, 1000, 1001, false), true);
  assert.equal(shouldLockOnResume(immediateCfg, 1000, 1001, true), false);
  assert.equal(shouldLockOnResume(immediateCfg, null, 1001, false), false);

  const oneMinCfg: AppLockConfig = { ...immediateCfg, autoLock: '1m' };
  assert.equal(shouldLockOnResume(oneMinCfg, 10_000, 50_000, false), false);
  assert.equal(shouldLockOnResume(oneMinCfg, 10_000, 70_000, false), true);

  const offCfg: AppLockConfig = { ...immediateCfg, autoLock: 'off' };
  assert.equal(shouldLockOnResume(offCfg, 10_000, 999_999, false), false);

  const disabledCfg: AppLockConfig = { ...immediateCfg, enabled: false };
  assert.equal(shouldLockOnResume(disabledCfg, 10_000, 999_999, false), false);
});

test('getCooldownRemainingMs enforces 30s lockout after 5 failed attempts', () => {
  assert.equal(getCooldownRemainingMs(4, 1000, 2000), 0);
  assert.equal(
    getCooldownRemainingMs(MAX_FAILED_ATTEMPTS, 10_000, 20_000),
    COOLDOWN_MS - 10_000
  );
  assert.equal(
    getCooldownRemainingMs(MAX_FAILED_ATTEMPTS, 10_000, 10_000 + COOLDOWN_MS),
    0
  );
  // Clock skew (device clock moved backward before lastFailedAtMs) stays capped at COOLDOWN_MS
  assert.equal(
    getCooldownRemainingMs(MAX_FAILED_ATTEMPTS, 50_000, 10_000),
    COOLDOWN_MS
  );
});
