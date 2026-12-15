import assert from 'node:assert/strict';
import test from 'node:test';
import { createSampleFinanceState } from '../src/storage/sampleData';
import {
  escapeCSVCell,
  parseAndValidateBackup,
  serializeBackupJSON,
  transactionsToCSV,
} from '../src/utils/backup';

test('escapeCSVCell quotes commas, quotes, and newlines per RFC 4180', () => {
  assert.equal(escapeCSVCell('Chai'), 'Chai');
  assert.equal(escapeCSVCell('Milk, Bread'), '"Milk, Bread"');
  assert.equal(escapeCSVCell('Say "Hi"'), '"Say ""Hi"""');
  assert.equal(escapeCSVCell('Line1\nLine2'), '"Line1\nLine2"');
});

test('transactionsToCSV renders header, transfer destinations, and INR amounts', () => {
  const sample = createSampleFinanceState('2026-12-13');
  const csv = transactionsToCSV(sample.transactions, sample.accounts, sample.categories);
  const lines = csv.split('\n');
  assert.equal(
    lines[0],
    'ID,Date,Type,Amount_INR,Category,Account,To_Account,Note'
  );
  assert.equal(lines.length, sample.transactions.length + 1);
  assert.ok(csv.includes('Transfer,HDFC Savings / UPI,Cash in Hand'));
  assert.ok(csv.includes('Transfer,SBI Reserve Bank,Paytm Wallet'));
});

test('serializeBackupJSON and parseAndValidateBackup round-trip full state', () => {
  const sample = createSampleFinanceState('2026-12-13');
  const json = serializeBackupJSON(sample);
  const rawObj = JSON.parse(json) as { app: string };
  assert.equal(rawObj.app, 'kft');
  const parsed = parseAndValidateBackup(json);

  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.summary.accounts, sample.accounts.length);
    assert.equal(parsed.summary.transactions, sample.transactions.length);
    assert.equal(parsed.summary.budgets, sample.budgets.length);
    assert.equal(parsed.summary.recurringBills, sample.recurringBills.length);
    assert.equal(parsed.summary.savingsGoals, sample.savingsGoals.length);
  }

  // Legacy rupeeflow backup envelopes also remain restorable
  const legacyJson = JSON.stringify({ app: 'rupeeflow', schemaVersion: 1, data: sample });
  const legacyParsed = parseAndValidateBackup(legacyJson);
  assert.equal(legacyParsed.ok, true);
});

test('parseAndValidateBackup rejects malformed JSON and invalid payloads', () => {
  const badJson = parseAndValidateBackup('{not json');
  assert.equal(badJson.ok, false);

  const missingArrays = parseAndValidateBackup('{"app":"rupeeflow","data":{}}');
  assert.equal(missingArrays.ok, false);

  const negativeTx = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amountPaise: -50,
          dateISO: '2026-12-13',
          accountId: 'a1',
        },
      ],
    })
  );
  assert.equal(negativeTx.ok, false);

  const emptyAccounts = parseAndValidateBackup(
    JSON.stringify({
      accounts: [],
      transactions: [],
    })
  );
  assert.equal(emptyAccounts.ok, false);

  const invalidCalendarDate = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amountPaise: 500,
          dateISO: '2026-02-30',
          accountId: 'a1',
        },
      ],
    })
  );
  assert.equal(invalidCalendarDate.ok, false);

  const invalidDateFormat = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amountPaise: 500,
          dateISO: 'not-a-date',
          accountId: 'a1',
        },
      ],
    })
  );
  assert.equal(invalidDateFormat.ok, false);

  const missingTransferDest = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'transfer',
          amountPaise: 500,
          dateISO: '2026-12-13',
          accountId: 'a1',
        },
      ],
    })
  );
  assert.equal(missingTransferDest.ok, false);

  const sameAccountTransfer = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'transfer',
          amountPaise: 500,
          dateISO: '2026-12-13',
          accountId: 'a1',
          toAccountId: 'a1',
        },
      ],
    })
  );
  assert.equal(sameAccountTransfer.ok, false);

  const sanitizedGoalDates = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [],
      savingsGoals: [
        {
          id: 'g_bad',
          title: 'Invalid Date Goal',
          targetPaise: 100_000,
          targetDateISO: '2026-02-30',
        },
        {
          id: 'g_good',
          title: 'Valid Date Goal',
          targetPaise: 100_000,
          targetDateISO: '2027-03-15',
        },
      ],
    })
  );
  assert.equal(sanitizedGoalDates.ok, true);
  if (sanitizedGoalDates.ok) {
    assert.equal(sanitizedGoalDates.state.savingsGoals[0].targetDateISO, undefined);
    assert.equal(sanitizedGoalDates.state.savingsGoals[1].targetDateISO, '2027-03-15');
  }
});

test('parseAndValidateBackup rejects dangling transaction accounts and falls back invalid recurring bill accountId', () => {
  const danglingTxAcc = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amountPaise: 500,
          dateISO: '2026-12-13',
          accountId: 'missing_acc',
        },
      ],
    })
  );
  assert.equal(danglingTxAcc.ok, false);

  const danglingTransferToAcc = parseAndValidateBackup(
    JSON.stringify({
      accounts: [{ id: 'a1', name: 'Bank', type: 'bank' }],
      transactions: [
        {
          id: 't1',
          type: 'transfer',
          amountPaise: 500,
          dateISO: '2026-12-13',
          accountId: 'a1',
          toAccountId: 'missing_dest',
        },
      ],
    })
  );
  assert.equal(danglingTransferToAcc.ok, false);

  const billFallback = parseAndValidateBackup(
    JSON.stringify({
      accounts: [
        { id: 'a_primary', name: 'Primary', type: 'bank' },
        { id: 'a_cash', name: 'Cash', type: 'cash' },
      ],
      transactions: [],
      recurringBills: [
        {
          id: 'bill_missing',
          title: 'Internet',
          amountPaise: 100_000,
          cadence: 'monthly',
          nextDueDateISO: '2026-12-20',
        },
        {
          id: 'bill_dangling',
          title: 'Rent',
          amountPaise: 1_500_000,
          cadence: 'monthly',
          nextDueDateISO: '2026-12-25',
          accountId: 'deleted_acc',
        },
        {
          id: 'bill_valid',
          title: 'Milk',
          amountPaise: 50_000,
          cadence: 'monthly',
          nextDueDateISO: '2026-12-15',
          accountId: 'a_cash',
        },
      ],
    })
  );
  assert.equal(billFallback.ok, true);
  if (billFallback.ok) {
    assert.equal(billFallback.state.recurringBills[0].accountId, 'a_primary');
    assert.equal(billFallback.state.recurringBills[1].accountId, 'a_primary');
    assert.equal(billFallback.state.recurringBills[2].accountId, 'a_cash');
  }
});
