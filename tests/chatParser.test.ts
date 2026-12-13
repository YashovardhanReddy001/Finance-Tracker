import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '../src/constants/defaults';
import type { Account, Category, Transaction } from '../src/types/finance';
import { buildQueryReply, parseFinanceMessage } from '../src/utils/chatParser';

const REF_DATE = '2026-12-13';

test('parseFinanceMessage parses natural expense like "i spent 30 rupees on chips"', () => {
  const res = parseFinanceMessage(
    'i spent 30 rupees on chips',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(res.kind, 'transaction');
  if (res.kind === 'transaction') {
    assert.equal(res.type, 'expense');
    assert.equal(res.amountPaise, 3000);
    assert.equal(res.dateISO, REF_DATE);
    assert.equal(res.categoryId, 'cat_food');
    assert.equal(res.note, 'Chips');
  }
});

test('parseFinanceMessage resolves cash, secondary bank, credit card, and wallet 2 accurately', () => {
  const cashRes = parseFinanceMessage(
    'chai 20 cash',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(cashRes.kind, 'transaction');
  if (cashRes.kind === 'transaction') {
    assert.equal(cashRes.accountId, 'acc_cash');
    assert.equal(cashRes.amountPaise, 2000);
    assert.equal(cashRes.categoryId, 'cat_food');
  }

  const bank2Res = parseFinanceMessage(
    'yesterday paid 1200 for electricity bill via secondary bank',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(bank2Res.kind, 'transaction');
  if (bank2Res.kind === 'transaction') {
    assert.equal(bank2Res.dateISO, '2026-12-12');
    assert.equal(bank2Res.accountId, 'acc_bank_2');
    assert.equal(bank2Res.amountPaise, 120000);
    assert.equal(bank2Res.categoryId, 'cat_bills');
  }

  // "credit card" must stay an expense, not be misread as income "credit"
  const cardRes = parseFinanceMessage(
    'spent 500 on amazon using credit card',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(cardRes.kind, 'transaction');
  if (cardRes.kind === 'transaction') {
    assert.equal(cardRes.type, 'expense');
    assert.equal(cardRes.accountId, 'acc_card');
    assert.equal(cardRes.categoryId, 'cat_shopping');
  }

  // Account numbers ("Wallet 2") must not be mistaken for the rupee amount
  const wallet2Res = parseFinanceMessage(
    'received 500 cashback in wallet 2',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(wallet2Res.kind, 'transaction');
  if (wallet2Res.kind === 'transaction') {
    assert.equal(wallet2Res.type, 'income');
    assert.equal(wallet2Res.accountId, 'acc_wallet_2');
    assert.equal(wallet2Res.amountPaise, 50000);
    assert.equal(wallet2Res.categoryId, 'cat_refund');
  }
});

test('parseFinanceMessage handles k suffix, multi-account transfers, and avoids false transfers', () => {
  const rentRes = parseFinanceMessage(
    'paid 2.5k rent from primary bank',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(rentRes.kind, 'transaction');
  if (rentRes.kind === 'transaction') {
    assert.equal(rentRes.amountPaise, 250000);
    assert.equal(rentRes.accountId, 'acc_bank');
    assert.equal(rentRes.categoryId, 'cat_rent');
  }

  const transferRes = parseFinanceMessage(
    'transferred 3000 from primary bank to cash',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(transferRes.kind, 'transaction');
  if (transferRes.kind === 'transaction') {
    assert.equal(transferRes.type, 'transfer');
    assert.equal(transferRes.amountPaise, 300000);
    assert.equal(transferRes.accountId, 'acc_bank');
    assert.equal(transferRes.toAccountId, 'acc_cash');
  }

  const walletMoveRes = parseFinanceMessage(
    'moved 500 from secondary bank to wallet 2',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(walletMoveRes.kind, 'transaction');
  if (walletMoveRes.kind === 'transaction') {
    assert.equal(walletMoveRes.type, 'transfer');
    assert.equal(walletMoveRes.amountPaise, 50000);
    assert.equal(walletMoveRes.accountId, 'acc_bank_2');
    assert.equal(walletMoveRes.toAccountId, 'acc_wallet_2');
  }

  // "from cash to shopkeeper" should stay an expense, not a transfer
  const shopkeeperRes = parseFinanceMessage(
    'paid 50 from cash to shopkeeper',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(shopkeeperRes.kind, 'transaction');
  if (shopkeeperRes.kind === 'transaction') {
    assert.equal(shopkeeperRes.type, 'expense');
    assert.equal(shopkeeperRes.accountId, 'acc_cash');
    assert.equal(shopkeeperRes.amountPaise, 5000);
  }
});

test('parseFinanceMessage matches custom categories and conversational balance queries', () => {
  const customCats: Category[] = [
    ...DEFAULT_CATEGORIES,
    { id: 'cat_gym', name: 'Gym', kind: 'expense', icon: 'fitness', color: '#0F766E', isCustom: true },
  ];
  const gymRes = parseFinanceMessage('spent 800 on gym', DEFAULT_ACCOUNTS, customCats, REF_DATE);
  assert.equal(gymRes.kind, 'transaction');
  if (gymRes.kind === 'transaction') {
    assert.equal(gymRes.categoryId, 'cat_gym');
    assert.equal(gymRes.amountPaise, 80000);
  }

  const qRes = parseFinanceMessage('cash balance', DEFAULT_ACCOUNTS, customCats, REF_DATE);
  assert.equal(qRes.kind, 'query');
  if (qRes.kind === 'query') {
    assert.equal(qRes.queryType, 'cash_balance');
    const reply = buildQueryReply(
      qRes.queryType,
      DEFAULT_ACCOUNTS,
      { acc_cash: 350000 },
      [] as Transaction[],
      REF_DATE
    );
    assert.ok(reply.includes('₹3,500'));
  }
});

test('parseFinanceMessage regression fixes for k suffix, transfers, queries, phrase guards, qty/price, and substring clobbering', () => {
  const kiranaRes = parseFinanceMessage('₹30 kirana', DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES, REF_DATE);
  assert.equal(kiranaRes.kind, 'transaction');
  if (kiranaRes.kind === 'transaction') {
    assert.equal(kiranaRes.amountPaise, 3000);
    assert.equal(kiranaRes.note, 'Kirana');
  }

  const kfcRes = parseFinanceMessage('₹50 kfc', DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES, REF_DATE);
  assert.equal(kfcRes.kind, 'transaction');
  if (kfcRes.kind === 'transaction') {
    assert.equal(kfcRes.amountPaise, 5000);
  }

  const transferAfterAcc = parseFinanceMessage(
    'transfer from primary bank to cash 500',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(transferAfterAcc.kind, 'transaction');
  if (transferAfterAcc.kind === 'transaction') {
    assert.equal(transferAfterAcc.type, 'transfer');
    assert.equal(transferAfterAcc.amountPaise, 50000);
    assert.equal(transferAfterAcc.accountId, 'acc_bank');
    assert.equal(transferAfterAcc.toAccountId, 'acc_cash');
  }

  const wallet2Query = parseFinanceMessage(
    'wallet 2 balance',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(wallet2Query.kind, 'query');
  if (wallet2Query.kind === 'query') {
    assert.equal(wallet2Query.queryType, 'wallet_balance');
  }

  const cashBackRes = parseFinanceMessage(
    'got 500 cash back',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(cashBackRes.kind, 'transaction');
  if (cashBackRes.kind === 'transaction') {
    assert.equal(cashBackRes.type, 'income');
    assert.equal(cashBackRes.amountPaise, 50000);
    assert.notEqual(cashBackRes.accountId, 'acc_cash');
    assert.equal(cashBackRes.accountId, 'acc_bank');
  }

  const metroCardRes = parseFinanceMessage(
    'metro card 200',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(metroCardRes.kind, 'transaction');
  if (metroCardRes.kind === 'transaction') {
    assert.equal(metroCardRes.type, 'expense');
    assert.equal(metroCardRes.amountPaise, 20000);
    assert.notEqual(metroCardRes.accountId, 'acc_card');
  }

  const applesRes = parseFinanceMessage(
    'bought 2 apples for 50',
    DEFAULT_ACCOUNTS,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(applesRes.kind, 'transaction');
  if (applesRes.kind === 'transaction') {
    assert.equal(applesRes.amountPaise, 5000);
  }

  const customAccounts: Account[] = [
    ...DEFAULT_ACCOUNTS,
    {
      id: 'acc_one',
      name: 'One Bank',
      type: 'bank',
      openingBalancePaise: 0,
      color: '#0F766E',
      icon: 'business',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const clobberRes = parseFinanceMessage(
    'paid 400 for phone bill via primary bank',
    customAccounts,
    DEFAULT_CATEGORIES,
    REF_DATE
  );
  assert.equal(clobberRes.kind, 'transaction');
  if (clobberRes.kind === 'transaction') {
    assert.equal(clobberRes.accountId, 'acc_bank');
    assert.equal(clobberRes.amountPaise, 40000);
    assert.ok(clobberRes.note.includes('Phone'));
    assert.ok(!/\bPh\b/.test(clobberRes.note));
  }
});
