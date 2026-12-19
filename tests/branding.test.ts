import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_APP_BRANDING,
  createEmptyFinanceState,
} from '../src/constants/defaults';
import { parseFinanceMessage } from '../src/utils/chatParser';
import {
  getBrandingInitials,
  isCustomBranding,
  resolveBranding,
} from '../src/utils/branding';
import { parseAndValidateBackup, serializeBackupJSON } from '../src/utils/backup';

test('resolveBranding falls back to default KFT branding when missing or partial', () => {
  const fromUndefined = resolveBranding(undefined);
  assert.deepEqual(fromUndefined, DEFAULT_APP_BRANDING);

  const blankName = resolveBranding({
    appName: '   ',
    appSubtitle: 'My Personal Tracker',
    avatarType: 'monogram',
    avatarColor: '#4F46E5',
  });
  assert.equal(blankName.appName, 'KFT');
  assert.equal(blankName.appSubtitle, 'My Personal Tracker');
  assert.equal(blankName.avatarType, 'monogram');
  assert.equal(blankName.avatarColor, '#4F46E5');

  // Empty subtitle explicitly hides subtitle instead of restoring default
  const hiddenSub = resolveBranding({
    appName: 'MyFin',
    appSubtitle: '   ',
    avatarType: 'default',
  });
  assert.equal(hiddenSub.appName, 'MyFin');
  assert.equal(hiddenSub.appSubtitle, '');
});

test('resolveBranding falls back image avatar without uri to default', () => {
  const noUri = resolveBranding({
    appName: 'YashFin',
    avatarType: 'image',
    avatarUri: '',
  });
  assert.equal(noUri.avatarType, 'default');
  assert.equal(noUri.avatarUri, undefined);

  const withUri = resolveBranding({
    appName: 'YashFin',
    avatarType: 'image',
    avatarUri: 'file:///data/user/0/com.kyr.kft/files/custom.png',
  });
  assert.equal(withUri.avatarType, 'image');
  assert.equal(withUri.avatarUri, 'file:///data/user/0/com.kyr.kft/files/custom.png');
});

test('getBrandingInitials and isCustomBranding work cleanly', () => {
  assert.equal(getBrandingInitials('KFT'), 'KF');
  assert.equal(getBrandingInitials('Yash Finance'), 'YF');
  assert.equal(getBrandingInitials('Ledger'), 'LE');
  assert.equal(getBrandingInitials('X'), 'X');

  assert.equal(isCustomBranding(DEFAULT_APP_BRANDING), false);
  assert.equal(
    isCustomBranding({ ...DEFAULT_APP_BRANDING, appName: 'My Tracker' }),
    true
  );
  assert.equal(
    isCustomBranding({ ...DEFAULT_APP_BRANDING, avatarType: 'icon' }),
    true
  );
});

test('backup round-trip preserves custom branding and stays compatible with legacy backups', () => {
  const state = createEmptyFinanceState();
  state.branding = {
    appName: 'YashLedger',
    appSubtitle: 'Daily Expenses',
    avatarType: 'icon',
    avatarIcon: 'rocket',
    avatarColor: '#DB2777',
  };

  const json = serializeBackupJSON(state);
  const restored = parseAndValidateBackup(json);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.deepEqual(restored.state.branding, {
      appName: 'YashLedger',
      appSubtitle: 'Daily Expenses',
      avatarType: 'icon',
      avatarIcon: 'rocket',
      avatarColor: '#DB2777',
      avatarUri: undefined,
    });
  }

  // Legacy rupeeflow payload without branding resolves to defaults
  const legacyPayload = JSON.stringify({
    app: 'rupeeflow',
    schemaVersion: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    data: {
      accounts: DEFAULT_ACCOUNTS,
      transactions: [],
    },
  });
  const legacyRestored = parseAndValidateBackup(legacyPayload);
  assert.equal(legacyRestored.ok, true);
  if (legacyRestored.ok) {
    assert.deepEqual(legacyRestored.state.branding, DEFAULT_APP_BRANDING);
  }
});

test('renamed Primary and Secondary bank accounts resolve dynamically in chat parser', () => {
  const renamedAccounts = DEFAULT_ACCOUNTS.map((acc) => {
    if (acc.id === 'acc_bank') return { ...acc, name: 'HDFC Salary' };
    if (acc.id === 'acc_bank_2') return { ...acc, name: 'ICICI Savings' };
    return acc;
  });

  const empty = createEmptyFinanceState();
  const parsedPrimary = parseFinanceMessage(
    'spent 450 on groceries via hdfc',
    renamedAccounts,
    empty.categories,
    '2026-12-19'
  );
  assert.equal(parsedPrimary.kind, 'transaction');
  if (parsedPrimary.kind === 'transaction') {
    assert.equal(parsedPrimary.accountId, 'acc_bank');
  }

  const parsedSecondary = parseFinanceMessage(
    'received 1200 refund in icici',
    renamedAccounts,
    empty.categories,
    '2026-12-19'
  );
  assert.equal(parsedSecondary.kind, 'transaction');
  if (parsedSecondary.kind === 'transaction') {
    assert.equal(parsedSecondary.accountId, 'acc_bank_2');
  }
});
