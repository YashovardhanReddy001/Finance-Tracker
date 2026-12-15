import type { Account, Category, Transaction, TransactionType } from '../types/finance';
import { computeAccountTypeTotals, computeMonthCashflow, isGoalContribution } from './analytics';
import { formatINR } from './currency';
import { addDaysISO, formatMonthShortYear, getMonthKey, isValidISODate, todayISO } from './date';

export interface ParsedTransactionDraft {
  kind: 'transaction';
  type: TransactionType;
  amountPaise: number;
  dateISO: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  confidence: 'high' | 'medium';
}

export interface ParsedQueryCommand {
  kind: 'query';
  queryType:
    | 'help'
    | 'balances'
    | 'cash_balance'
    | 'bank_balance'
    | 'wallet_balance'
    | 'summary_today'
    | 'summary_month';
  accountId?: string;
}

export interface ParsedErrorResult {
  kind: 'error';
  message: string;
}

export type ParseMessageResult =
  | ParsedTransactionDraft
  | ParsedQueryCommand
  | ParsedErrorResult;

const EXPENSE_KEYWORD_MAP: { categoryId: string; keywords: string[] }[] = [
  {
    categoryId: 'cat_food',
    keywords: [
      'chip', 'chips', 'chai', 'tea', 'coffee', 'snack', 'snacks', 'biscuit',
      'biscuits', 'samosa', 'vada', 'dosa', 'idli', 'poha', 'biryani', 'meal',
      'lunch', 'dinner', 'breakfast', 'brunch', 'food', 'eat', 'ate', 'drank',
      'drink', 'juice', 'lassi', 'ice cream', 'icecream', 'cake', 'pastry',
      'sweet', 'sweets', 'pizza', 'burger', 'momos', 'noodles', 'maggi',
      'zomato', 'swiggy', 'restaurant', 'cafe', 'hotel', 'canteen', 'mess',
      'chocolate', 'namkeen', 'panipuri', 'chaat',
    ],
  },
  {
    categoryId: 'cat_groceries',
    keywords: [
      'grocery', 'groceries', 'grocer', 'milk', 'curd', 'paneer', 'bread',
      'egg', 'eggs', 'rice', 'atta', 'flour', 'dal', 'oil', 'sugar', 'salt',
      'sabzi', 'veg', 'veggie', 'veggies', 'vegetable', 'vegetables', 'fruit',
      'fruits', 'banana', 'apple', 'apples', 'tomato', 'onion', 'potato', 'ration',
      'kirana', 'dmart', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'supermarket',
    ],
  },
  {
    categoryId: 'cat_transport',
    keywords: [
      'auto', 'rickshaw', 'cab', 'taxi', 'uber', 'ola', 'rapido', 'metro',
      'bus', 'train', 'irctc', 'ticket', 'petrol', 'diesel', 'fuel', 'cng',
      'parking', 'toll', 'fastag', 'commute', 'ride', 'flight', 'travel',
    ],
  },
  {
    categoryId: 'cat_bills',
    keywords: [
      'bill', 'bills', 'electricity', 'power', 'bescom', 'water', 'gas',
      'cylinder', 'lpg', 'wifi', 'broadband', 'jio', 'airtel', 'vi', 'bsnl',
      'recharge', 'mobile', 'internet', 'dth', 'postpaid', 'prepaid', 'utility',
    ],
  },
  {
    categoryId: 'cat_rent',
    keywords: [
      'rent', 'flat', 'room', 'pg', 'hostel', 'maintenance', 'society', 'maid',
      'cook', 'landlord',
    ],
  },
  {
    categoryId: 'cat_health',
    keywords: [
      'medicine', 'medicines', 'med', 'meds', 'pharmacy', 'chemist', 'tablet',
      'tablets', 'syrup', 'doctor', 'clinic', 'hospital', 'checkup', 'test',
      'lab', 'blood', 'dental', 'dentist', 'health', 'apollo', '1mg', 'pharmeasy',
    ],
  },
  {
    categoryId: 'cat_shopping',
    keywords: [
      'shopping', 'amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'clothes',
      'shirt', 'tshirt', 'jeans', 'shoes', 'slippers', 'sandals', 'watch',
      'bag', 'earphones', 'charger', 'cable', 'cover', 'glass', 'gift',
      'gadget',
    ],
  },
  {
    categoryId: 'cat_entertainment',
    keywords: [
      'movie', 'movies', 'cinema', 'pvr', 'inox', 'bookmyshow', 'netflix',
      'prime', 'hotstar', 'spotify', 'youtube', 'ott', 'game', 'games',
      'concert', 'party', 'outing', 'fun',
    ],
  },
  {
    categoryId: 'cat_education',
    keywords: [
      'book', 'books', 'course', 'udemy', 'coursera', 'tuition', 'class',
      'classes', 'fees', 'exam', 'notebook', 'pen', 'stationery', 'stationary',
      'study',
    ],
  },
];

const INCOME_KEYWORD_MAP: { categoryId: string; keywords: string[] }[] = [
  { categoryId: 'cat_salary', keywords: ['salary', 'paycheck', 'stipend', 'wages'] },
  {
    categoryId: 'cat_freelance',
    keywords: ['freelance', 'client', 'consulting', 'project', 'gig', 'commission'],
  },
  {
    categoryId: 'cat_investments',
    keywords: ['dividend', 'dividends', 'interest', 'mutual fund', 'mf', 'stock', 'profit', 'returns'],
  },
  {
    categoryId: 'cat_refund',
    keywords: ['refund', 'cashback', 'reward', 'reimbursement', 'reimbursed', 'cash back'],
  },
];

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

interface AccountAlias {
  alias: string;
  account: Account;
}

interface AccountMatch {
  account: Account;
  matchedSpan: string;
  start: number;
  end: number;
  isSpecific: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function titleCase(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function replaceSpanAt(text: string, start: number, end: number): string {
  return `${text.slice(0, start)} ${text.slice(end)}`;
}

function extractDate(
  lowerText: string,
  referenceISO: string
): { dateISO: string; cleanedText: string } {
  let working = lowerText;
  let dateISO = referenceISO;

  // Explicit YYYY-MM-DD
  const isoMatch = working.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch && isoMatch.index !== undefined && isValidISODate(isoMatch[1])) {
    dateISO = isoMatch[1];
    working = replaceSpanAt(working, isoMatch.index, isoMatch.index + isoMatch[0].length);
    return { dateISO, cleanedText: working };
  }

  // N days ago
  const daysAgoMatch = working.match(/\b(\d{1,3})\s+days?\s+ago\b/);
  if (daysAgoMatch && daysAgoMatch.index !== undefined) {
    const n = Number(daysAgoMatch[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 365) {
      dateISO = addDaysISO(referenceISO, -n);
      working = replaceSpanAt(
        working,
        daysAgoMatch.index,
        daysAgoMatch.index + daysAgoMatch[0].length
      );
      return { dateISO, cleanedText: working };
    }
  }

  // Yesterday / Today
  if (/\byesterday\b/.test(working)) {
    dateISO = addDaysISO(referenceISO, -1);
    working = working.replace(/\byesterday\b/g, ' ');
    return { dateISO, cleanedText: working };
  }
  if (/\btoday\b/.test(working)) {
    dateISO = referenceISO;
    working = working.replace(/\btoday\b/g, ' ');
    return { dateISO, cleanedText: working };
  }

  // "10 dec" or "10 dec 2026"
  const monthNames = Object.keys(MONTH_MAP).join('|');
  const dmyRegex = new RegExp(`\\b(\\d{1,2})\\s+(${monthNames})(?:\\s+(\\d{4}))?\\b`);
  const dmyMatch = working.match(dmyRegex);
  if (dmyMatch && dmyMatch.index !== undefined) {
    const day = Number(dmyMatch[1]);
    const month = MONTH_MAP[dmyMatch[2]];
    const refYear = Number(referenceISO.slice(0, 4));
    let year = dmyMatch[3] ? Number(dmyMatch[3]) : refYear;
    let candidate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (!dmyMatch[3] && candidate > addDaysISO(referenceISO, 7)) {
      year = refYear - 1;
      candidate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    if (isValidISODate(candidate)) {
      dateISO = candidate;
      working = replaceSpanAt(working, dmyMatch.index, dmyMatch.index + dmyMatch[0].length);
      return { dateISO, cleanedText: working };
    }
  }

  return { dateISO, cleanedText: working };
}

function buildAccountAliases(accounts: Account[]): AccountAlias[] {
  const active = accounts.filter((a) => !a.archived);
  const pool = active.length > 0 ? active : accounts;
  const entries: AccountAlias[] = [];

  for (const acc of pool) {
    const nameLower = acc.name.toLowerCase().trim();
    entries.push({ alias: nameLower, account: acc });

    // Strip parenthetical suffix e.g. "Wallet 1 (UPI App)" -> "wallet 1"
    const withoutParen = nameLower.replace(/\s*\([^)]*\)/g, '').trim();
    if (withoutParen && withoutParen !== nameLower) {
      entries.push({ alias: withoutParen, account: acc });
    }

    // Add meaningful individual brand tokens (>= 3 chars)
    const tokens = withoutParen.split(/[\s/,-]+/).filter((t) => t.length >= 3);
    for (const tok of tokens) {
      if (
        tok !== 'bank' &&
        tok !== 'account' &&
        tok !== 'wallet' &&
        tok !== 'card' &&
        tok !== 'cash' &&
        tok !== 'primary' &&
        tok !== 'secondary' &&
        tok !== 'hand' &&
        tok !== 'app' &&
        tok !== 'upi'
      ) {
        entries.push({ alias: tok, account: acc });
      }
    }
  }

  // Longest alias first so "wallet 2" beats "wallet", "primary bank" beats "bank"
  entries.sort((a, b) => b.alias.length - a.alias.length);
  return entries;
}

function findAccountMention(
  text: string,
  aliases: AccountAlias[],
  accounts: Account[]
): AccountMatch | null {
  const nonAccountCardPrefix =
    /(?:metro|gift|sim|pan|id|aadhaar|aadhar|visiting|business|birthday|greeting|sd|memory|playing|ration|voter|health|smart)\s+$/i;

  for (const item of aliases) {
    const suffixGuard = item.alias === 'cash' ? '(?!\\s*back\\b)' : '';
    const pattern = new RegExp(
      `(^|[^a-z0-9])(${escapeRegExp(item.alias)})${suffixGuard}(?=$|[^a-z0-9])`,
      'i'
    );
    const match = text.match(pattern);
    if (match && match.index !== undefined) {
      const prefixLen = match[1].length;
      const start = match.index + prefixLen;
      const matchedSpan = match[2];
      if (
        item.alias === 'card' &&
        nonAccountCardPrefix.test(text.slice(0, start))
      ) {
        continue;
      }
      return {
        account: item.account,
        matchedSpan,
        start,
        end: start + matchedSpan.length,
        isSpecific: true,
      };
    }
  }

  const active = accounts.filter((a) => !a.archived);
  const pool = active.length > 0 ? active : accounts;

  // Cash fallback: never match "cash back"
  const cashMatch = text.match(/\b((?:(?:by|in|via|from|to)\s+)?cash)\b(?!\s*back\b)/i);
  if (cashMatch && cashMatch.index !== undefined) {
    const cashAcc = pool.find((a) => a.type === 'cash');
    if (cashAcc) {
      return {
        account: cashAcc,
        matchedSpan: cashMatch[1],
        start: cashMatch.index,
        end: cashMatch.index + cashMatch[1].length,
        isSpecific: false,
      };
    }
  }

  // Card fallback: match explicit "credit card" / "debit card" or bare "card" after payment prepositions
  const explicitCardMatch = text.match(/\b((?:credit|debit)\s*card)\b/i);
  if (explicitCardMatch && explicitCardMatch.index !== undefined) {
    const cardAcc = pool.find((a) => a.type === 'card');
    if (cardAcc) {
      return {
        account: cardAcc,
        matchedSpan: explicitCardMatch[1],
        start: explicitCardMatch.index,
        end: explicitCardMatch.index + explicitCardMatch[1].length,
        isSpecific: false,
      };
    }
  }

  const prepCardMatch = text.match(/\b((?:by|via|on|using|with|from|to|in)\s+card)\b/i);
  if (prepCardMatch && prepCardMatch.index !== undefined) {
    const cardAcc = pool.find((a) => a.type === 'card');
    if (cardAcc) {
      return {
        account: cardAcc,
        matchedSpan: prepCardMatch[1],
        start: prepCardMatch.index,
        end: prepCardMatch.index + prepCardMatch[1].length,
        isSpecific: false,
      };
    }
  }

  // Wallet & Bank fallbacks
  const otherFallbacks: { pattern: RegExp; type: Account['type'] }[] = [
    { pattern: /\b(wallet|upi\s*lite)\b/i, type: 'wallet' },
    { pattern: /\b(bank|upi)\b/i, type: 'bank' },
  ];

  for (const fb of otherFallbacks) {
    const m = text.match(fb.pattern);
    if (m && m.index !== undefined) {
      const found = pool.find((a) => a.type === fb.type);
      if (found) {
        return {
          account: found,
          matchedSpan: m[1],
          start: m.index,
          end: m.index + m[1].length,
          isSpecific: false,
        };
      }
    }
  }

  return null;
}

function stripAllAccountMentions(
  text: string,
  aliases: AccountAlias[],
  accounts: Account[]
): string {
  let current = text;
  for (let i = 0; i < 4; i++) {
    const found = findAccountMention(current, aliases, accounts);
    if (!found) break;
    current = replaceSpanAt(current, found.start, found.end);
  }
  return current;
}

function detectQueryCommand(
  lower: string,
  aliases: AccountAlias[],
  accounts: Account[],
  referenceISO: string
): ParsedQueryCommand | null {
  const hasTransactionVerb =
    /\b(?:spent|spend|paid|pay|bought|buy|purchased|purchase|ordered|order|got|received|earned|credited|transferred|transfer|moved|move|withdrew|withdraw|deposited|deposit|add|log|record)\b/.test(
      lower
    );

  const withoutAccounts = stripAllAccountMentions(lower, aliases, accounts);
  const { cleanedText: withoutDateOrAcc } = extractDate(
    withoutAccounts,
    referenceISO
  );
  const hasNonAccountDigits = /\d/.test(withoutDateOrAcc);

  // Help / examples
  if (!hasNonAccountDigits && /\b(help|examples?|commands?)\b/.test(lower)) {
    return { kind: 'query', queryType: 'help' };
  }
  if (!hasNonAccountDigits && !hasTransactionVerb && /\bhow\b/.test(lower) && !/\bhow\s+much\b/.test(lower)) {
    return { kind: 'query', queryType: 'help' };
  }

  // Balance / Net worth / "how much left in <account>" queries (even when account name has digits like "wallet 2")
  const hasBalanceCue =
    /\b(balance|balances|net\s*worth)\b/.test(lower) ||
    (/\b(left|have|total|how\s+much)\b/.test(lower) && !hasNonAccountDigits);

  if (hasBalanceCue && !hasTransactionVerb) {
    const mentionedAcc = findAccountMention(lower, aliases, accounts);
    if (mentionedAcc) {
      const accountId = mentionedAcc.isSpecific
        ? mentionedAcc.account.id
        : undefined;
      if (mentionedAcc.account.type === 'cash') {
        return { kind: 'query', queryType: 'cash_balance', accountId };
      }
      if (mentionedAcc.account.type === 'bank') {
        return { kind: 'query', queryType: 'bank_balance', accountId };
      }
      if (mentionedAcc.account.type === 'wallet') {
        return { kind: 'query', queryType: 'wallet_balance', accountId };
      }
      return { kind: 'query', queryType: 'balances', accountId };
    }
    if (/\bcash\b(?!\s*back\b)/.test(lower)) {
      return { kind: 'query', queryType: 'cash_balance' };
    }
    if (/\bbank\b/.test(lower)) {
      return { kind: 'query', queryType: 'bank_balance' };
    }
    if (/\bwallet\b/.test(lower)) {
      return { kind: 'query', queryType: 'wallet_balance' };
    }
    return { kind: 'query', queryType: 'balances' };
  }

  // Spending summary / report queries (only when no amount digit is present)
  if (!hasNonAccountDigits) {
    if (/\btoday\b/.test(lower) && /\b(spent|spend|expense|summary|total)\b/.test(lower)) {
      return { kind: 'query', queryType: 'summary_today' };
    }
    if (/\b(month|summary|report|spent|spend)\b/.test(lower)) {
      return { kind: 'query', queryType: 'summary_month' };
    }
    if (/\baccounts?\b/.test(lower)) {
      return { kind: 'query', queryType: 'balances' };
    }
  }

  return null;
}

function extractAmountPaise(textWithoutDatesOrAccounts: string): {
  amountPaise: number;
  matchedSpan: string;
  start: number;
  end: number;
} | null {
  // Priority 1: Explicit ₹ / Rs / rupees / INR / k suffix (with word boundary after k)
  const explicitPatterns: { regex: RegExp; alwaysK: boolean }[] = [
    { regex: /₹\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(k)\b)?/i, alwaysK: false },
    { regex: /\b(?:rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(k)\b)?\b/i, alwaysK: false },
    { regex: /\b(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(k)\b)?\s*(?:rupees?|rs\.?|inr)\b/i, alwaysK: false },
    { regex: /\b(\d+(?:\.\d{1,2})?)\s*k\b/i, alwaysK: true },
  ];

  for (const { regex, alwaysK } of explicitPatterns) {
    const m = textWithoutDatesOrAccounts.match(regex);
    if (m && m.index !== undefined) {
      const base = Number(m[1].replace(/,/g, ''));
      const hasK = alwaysK || Boolean(m[2]);
      if (Number.isFinite(base) && base > 0) {
        return {
          amountPaise: Math.round(base * (hasK ? 1000 : 1) * 100),
          matchedSpan: m[0],
          start: m.index,
          end: m.index + m[0].length,
        };
      }
    }
  }

  // Priority 1.5: Number immediately following a price/spend preposition or verb
  const prepPriceRegex =
    /\b(?:for|of|at|worth|cost|spent|paid|got|received|earned|transferred|moved|@)\s+(\d[\d,]*(?:\.\d{1,2})?)\b/i;
  const prepMatch = textWithoutDatesOrAccounts.match(prepPriceRegex);
  if (prepMatch && prepMatch.index !== undefined) {
    const numText = prepMatch[1];
    const base = Number(numText.replace(/,/g, ''));
    if (Number.isFinite(base) && base > 0) {
      const fullIdx = prepMatch.index;
      const numOffset = prepMatch[0].lastIndexOf(numText);
      const start = fullIdx + numOffset;
      return {
        amountPaise: Math.round(base * 100),
        matchedSpan: numText,
        start,
        end: start + numText.length,
      };
    }
  }

  // Priority 2: Fallback standalone numbers -> pick the LAST valid number ("2 apples 50" -> 50)
  const genericRegex = /\b(\d[\d,]*(?:\.\d{1,2})?)\b/g;
  let lastValid: {
    amountPaise: number;
    matchedSpan: string;
    start: number;
    end: number;
  } | null = null;

  for (const match of textWithoutDatesOrAccounts.matchAll(genericRegex)) {
    if (match.index === undefined) continue;
    const base = Number(match[1].replace(/,/g, ''));
    if (Number.isFinite(base) && base > 0) {
      lastValid = {
        amountPaise: Math.round(base * 100),
        matchedSpan: match[1],
        start: match.index,
        end: match.index + match[1].length,
      };
    }
  }

  return lastValid;
}

function detectTransactionType(
  lowerText: string,
  aliases: AccountAlias[],
  accounts: Account[]
): TransactionType {
  if (
    /\b(?:transfer|transferred|moved|move|withdraw|withdrew|atm|deposit|deposited|top\s?-?up|topped\s+up)\b/.test(
      lowerText
    )
  ) {
    return 'transfer';
  }

  const fromToMatch = lowerText.match(/\bfrom\s+(.+?)\s+to\s+(.+?)(?:$|\s+(?:for|on|via)\b)/i);
  if (fromToMatch) {
    const a1 = findAccountMention(fromToMatch[1], aliases, accounts);
    const a2 = findAccountMention(fromToMatch[2], aliases, accounts);
    if (a1 && a2 && a1.account.id !== a2.account.id) {
      return 'transfer';
    }
  }

  if (
    /\b(?:received|got|earned|salary|credited|refund|refunded|cashback|dividend|bonus|stipend|income|reimbursed)\b/.test(
      lowerText
    ) ||
    /\bcredit\b(?!\s*card)/.test(lowerText)
  ) {
    return 'income';
  }

  return 'expense';
}

function matchCategory(
  lowerText: string,
  kind: 'expense' | 'income',
  categories: Category[]
): string | undefined {
  const kindCats = categories.filter((c) => c.kind === kind);

  // 1. Direct match against user's category names (longest first, supports custom categories)
  const sortedByLen = [...kindCats].sort((a, b) => b.name.length - a.name.length);
  for (const cat of sortedByLen) {
    const nameLower = cat.name.toLowerCase();
    if (new RegExp(`(^|[^a-z0-9])${escapeRegExp(nameLower)}(?=$|[^a-z0-9])`, 'i').test(lowerText)) {
      return cat.id;
    }
    const tokens = nameLower.split(/[\s&/]+/).filter((t) => t.length >= 3);
    for (const tok of tokens) {
      if (new RegExp(`\\b${escapeRegExp(tok)}\\b`, 'i').test(lowerText)) {
        return cat.id;
      }
    }
  }

  // 2. Keyword dictionary match
  const map = kind === 'income' ? INCOME_KEYWORD_MAP : EXPENSE_KEYWORD_MAP;
  for (const entry of map) {
    for (const kw of entry.keywords) {
      if (new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i').test(lowerText)) {
        if (kindCats.some((c) => c.id === entry.categoryId)) {
          return entry.categoryId;
        }
      }
    }
  }

  // 3. Fallback category
  const fallbackId = kind === 'income' ? 'cat_other_inc' : 'cat_other_exp';
  return kindCats.find((c) => c.id === fallbackId)?.id ?? kindCats[0]?.id;
}

function extractCleanNote(
  rawAfterRemovals: string,
  fallbackLabel: string
): string {
  const fillerPattern =
    /\b(?:i|me|my|we|just|spent|spend|paid|pay|bought|buy|purchased|purchase|ordered|order|got|received|earned|credited|transferred|transfer|moved|move|withdrew|withdraw|deposited|deposit|on|for|at|to|from|via|by|in|with|using|through|rupees?|rs\.?|inr|today|yesterday|please|log|add|record|a|an|the)\b/gi;

  const cleaned = rawAfterRemovals
    .replace(fillerPattern, ' ')
    .replace(/[₹,.:;!?-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return fallbackLabel;
  return titleCase(cleaned);
}

function removePrepAndAccountSpan(
  working: string,
  prep: 'from' | 'to',
  matchedSpan: string
): string {
  const prepRegex = new RegExp(
    `(^|[^a-z0-9])(${prep}\\s+${escapeRegExp(matchedSpan)})(?=$|[^a-z0-9])`,
    'i'
  );
  const prepMatch = working.match(prepRegex);
  if (prepMatch && prepMatch.index !== undefined) {
    const start = prepMatch.index + prepMatch[1].length;
    return replaceSpanAt(working, start, start + prepMatch[2].length);
  }

  const plainRegex = new RegExp(
    `(^|[^a-z0-9])(${escapeRegExp(matchedSpan)})(?=$|[^a-z0-9])`,
    'i'
  );
  const plainMatch = working.match(plainRegex);
  if (plainMatch && plainMatch.index !== undefined) {
    const start = plainMatch.index + plainMatch[1].length;
    return replaceSpanAt(working, start, start + plainMatch[2].length);
  }

  return working;
}

export function parseFinanceMessage(
  rawInput: string,
  accounts: Account[],
  categories: Category[],
  referenceISO = todayISO()
): ParseMessageResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'error', message: 'Type something like "spent 30 rupees on chips".' };
  }

  const lower = trimmed.toLowerCase();
  const aliases = buildAccountAliases(accounts);

  // Check conversational queries BEFORE checking raw digit presence (supports "wallet 2 balance")
  const query = detectQueryCommand(lower, aliases, accounts, referenceISO);
  if (query) {
    return query;
  }

  if (!/\d/.test(lower)) {
    return {
      kind: 'error',
      message:
        'I did not spot an amount. Try "i spent 30 rupees on chips" or "cash balance".',
    };
  }

  const active = accounts.filter((a) => !a.archived);
  const accountPool = active.length > 0 ? active : accounts;
  if (accountPool.length === 0) {
    return { kind: 'error', message: 'Add at least one account in Wallet first.' };
  }

  // 1. Extract date first so date numbers aren't mistaken for rupee amounts
  const { dateISO, cleanedText: textWithoutDate } = extractDate(lower, referenceISO);

  // 2. Detect transaction type
  const txType = detectTransactionType(textWithoutDate, aliases, accounts);

  let workingText = textWithoutDate;
  let accountId =
    accountPool.find((a) => a.type === 'bank')?.id ?? accountPool[0].id;
  let toAccountId: string | undefined;

  if (txType === 'transfer') {
    const fromToMatch = workingText.match(/\bfrom\s+(.+?)\s+to\s+(.+?)(?:$|\s+(?:for|on|via)\b)/i);
    if (fromToMatch) {
      const fromAcc = findAccountMention(fromToMatch[1], aliases, accounts);
      const toAcc = findAccountMention(fromToMatch[2], aliases, accounts);
      if (fromAcc) {
        accountId = fromAcc.account.id;
        workingText = removePrepAndAccountSpan(workingText, 'from', fromAcc.matchedSpan);
      }
      if (toAcc) {
        toAccountId = toAcc.account.id;
        workingText = removePrepAndAccountSpan(workingText, 'to', toAcc.matchedSpan);
      }
    } else {
      // Check ATM withdrawal / cash deposit conventions
      const isAtm = /\b(?:atm|withdraw|withdrew)\b/i.test(workingText);
      const isDeposit = /\bdeposit(?:ed)?\b/i.test(workingText);
      const firstAcc = findAccountMention(workingText, aliases, accounts);
      if (firstAcc) {
        workingText = replaceSpanAt(workingText, firstAcc.start, firstAcc.end);
        const secondAcc = findAccountMention(workingText, aliases, accounts);
        if (secondAcc) {
          workingText = replaceSpanAt(workingText, secondAcc.start, secondAcc.end);
          accountId = firstAcc.account.id;
          toAccountId = secondAcc.account.id;
        } else if (isAtm) {
          accountId =
            firstAcc.account.type !== 'cash'
              ? firstAcc.account.id
              : accountPool.find((a) => a.type === 'bank')?.id ?? accountId;
          toAccountId = accountPool.find((a) => a.type === 'cash')?.id;
        } else if (isDeposit) {
          accountId = accountPool.find((a) => a.type === 'cash')?.id ?? firstAcc.account.id;
          toAccountId =
            firstAcc.account.type !== 'cash'
              ? firstAcc.account.id
              : accountPool.find((a) => a.type === 'bank')?.id;
        } else {
          accountId = firstAcc.account.id;
        }
      } else if (isAtm) {
        accountId = accountPool.find((a) => a.type === 'bank')?.id ?? accountId;
        toAccountId = accountPool.find((a) => a.type === 'cash')?.id;
      } else if (isDeposit) {
        accountId = accountPool.find((a) => a.type === 'cash')?.id ?? accountId;
        toAccountId = accountPool.find((a) => a.type === 'bank')?.id;
      }
    }

    if (!toAccountId || toAccountId === accountId) {
      toAccountId = accountPool.find((a) => a.id !== accountId)?.id;
    }
    if (!toAccountId || toAccountId === accountId) {
      return {
        kind: 'error',
        message: 'Add a second account in Wallet to log transfers between accounts.',
      };
    }
  } else {
    const matchedAcc = findAccountMention(workingText, aliases, accounts);
    if (matchedAcc) {
      accountId = matchedAcc.account.id;
      workingText = replaceSpanAt(workingText, matchedAcc.start, matchedAcc.end);
    }
  }

  const textWithoutDateAndAccount = workingText;

  // 3. Extract amount from remaining text (free of dates & account numbers like "Wallet 2")
  const amt = extractAmountPaise(workingText);
  if (!amt || amt.amountPaise <= 0) {
    return {
      kind: 'error',
      message:
        'Could not find a valid ₹ amount. Try "i spent 30 rupees on chips" or "chai 20 cash".',
    };
  }
  workingText = replaceSpanAt(workingText, amt.start, amt.end);

  // 4. Match category & build note
  let categoryId: string | undefined;
  let fallbackNote = 'Transfer';
  if (txType !== 'transfer') {
    categoryId = matchCategory(textWithoutDateAndAccount, txType, categories);
    const catName =
      categories.find((c) => c.id === categoryId)?.name ??
      (txType === 'income' ? 'Income' : 'Expense');
    fallbackNote = catName;
  }

  const note = extractCleanNote(workingText, fallbackNote);

  return {
    kind: 'transaction',
    type: txType,
    amountPaise: amt.amountPaise,
    dateISO,
    accountId,
    toAccountId: txType === 'transfer' ? toAccountId : undefined,
    categoryId,
    note,
    confidence: txType === 'transfer' || categoryId ? 'high' : 'medium',
  };
}

export function buildQueryReply(
  queryType: ParsedQueryCommand['queryType'],
  accounts: Account[],
  balances: Record<string, number>,
  transactions: Transaction[],
  accountId?: string,
  referenceISO?: string
): string {
  const resolvedRefISO =
    referenceISO ??
    (accountId && isValidISODate(accountId) && !accounts.some((a) => a.id === accountId)
      ? accountId
      : todayISO());
  const resolvedAccountId =
    accountId && resolvedRefISO !== accountId ? accountId : undefined;

  const active = accounts.filter((a) => !a.archived);
  const totals = computeAccountTypeTotals(accounts, balances);

  if (queryType === 'help') {
    return [
      'Just message naturally to log or check balances:',
      '• "i spent 30 rupees on chips"',
      '• "chai 20 cash"',
      '• "paid 1200 electricity bill from secondary bank"',
      '• "got 50000 salary in primary bank"',
      '• "transferred 2000 from primary bank to cash"',
      '• "cash balance" or "spent today"',
    ].join('\n');
  }

  if (
    resolvedAccountId &&
    (queryType === 'balances' ||
      queryType === 'cash_balance' ||
      queryType === 'bank_balance' ||
      queryType === 'wallet_balance')
  ) {
    const matched = accounts.find((a) => a.id === resolvedAccountId);
    if (matched) {
      const bal = balances[matched.id] ?? matched.openingBalancePaise;
      return `${matched.name}: ${formatINR(bal)}`;
    }
  }

  const listBucket = (type: Account['type'], label: string) => {
    const items = active.filter((a) => a.type === type);
    if (items.length === 0) return `No active ${label.toLowerCase()} accounts.`;
    const lines = items.map(
      (a) => `• ${a.name}: ${formatINR(balances[a.id] ?? a.openingBalancePaise)}`
    );
    return `${label} total: ${formatINR(totals[type].totalPaise)}\n${lines.join('\n')}`;
  };

  if (queryType === 'cash_balance') return listBucket('cash', 'Cash');
  if (queryType === 'bank_balance') return listBucket('bank', 'Banks');
  if (queryType === 'wallet_balance') return listBucket('wallet', 'Wallets');

  if (queryType === 'balances') {
    const net = active.reduce(
      (s, a) => s + (balances[a.id] ?? a.openingBalancePaise),
      0
    );
    return [
      `Net Worth: ${formatINR(net)}`,
      `• Banks (${totals.bank.count}): ${formatINR(totals.bank.totalPaise)}`,
      `• Wallets (${totals.wallet.count}): ${formatINR(totals.wallet.totalPaise)}`,
      `• Cash (${totals.cash.count}): ${formatINR(totals.cash.totalPaise)}`,
      `• Cards (${totals.card.count}): ${formatINR(totals.card.totalPaise)}`,
    ].join('\n');
  }

  if (queryType === 'summary_today') {
    let inc = 0;
    let exp = 0;
    let goalSaved = 0;
    let count = 0;
    for (const tx of transactions) {
      if (tx.dateISO !== resolvedRefISO) continue;
      count += 1;
      if (tx.type === 'income') inc += tx.amountPaise;
      if (tx.type === 'expense') {
        if (isGoalContribution(tx)) {
          goalSaved += tx.amountPaise;
        } else {
          exp += tx.amountPaise;
        }
      }
    }
    const goalNote =
      goalSaved > 0 ? ` · Saved ${formatINR(goalSaved)} to goals` : '';
    return `Today (${count} ${count === 1 ? 'entry' : 'entries'}): Spent ${formatINR(exp)} · Received ${formatINR(inc)}${goalNote}`;
  }

  const mk = getMonthKey(resolvedRefISO);
  const cf = computeMonthCashflow(transactions, mk);
  return `${formatMonthShortYear(mk)}: Income ${formatINR(cf.incomePaise)} · Expense ${formatINR(cf.expensePaise)} · Net ${formatINR(cf.netPaise, { showSign: true })}`;
}
