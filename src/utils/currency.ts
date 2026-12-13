export interface FormatINROptions {
  showSign?: boolean;
  decimals?: 'auto' | 0 | 2;
}

/**
 * Formats an integer digit string using Indian numbering groups (e.g. 1234567 -> 12,34,567).
 */
export function formatIndianGrouping(integerDigits: string): string {
  const cleaned = integerDigits.replace(/^0+(?=\d)/, '') || '0';
  if (cleaned.length <= 3) return cleaned;
  const lastThree = cleaned.slice(-3);
  const remaining = cleaned.slice(0, -3);
  const pairs = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${pairs},${lastThree}`;
}

/**
 * Formats integer paise into Indian Rupee display string (e.g. 125050 -> ₹1,250.50).
 */
export function formatINR(paise: number, options: FormatINROptions = {}): string {
  const rounded = Math.round(Number.isFinite(paise) ? paise : 0);
  const isNegative = rounded < 0;
  const absPaise = Math.abs(rounded);

  const wholeRupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;

  const grouped = formatIndianGrouping(String(wholeRupees));
  const decimalsMode = options.decimals ?? 'auto';
  const showDecimals =
    decimalsMode === 2 || (decimalsMode === 'auto' && remPaise !== 0);

  const decimalPart = showDecimals ? `.${String(remPaise).padStart(2, '0')}` : '';

  let sign = '';
  if (isNegative) {
    sign = '-';
  } else if (options.showSign && rounded > 0) {
    sign = '+';
  }

  return `${sign}₹${grouped}${decimalPart}`;
}

/**
 * Compact Indian notation for chart axes and summary chips (K, L, Cr).
 */
export function formatCompactINR(paise: number): string {
  const rounded = Math.round(Number.isFinite(paise) ? paise : 0);
  const sign = rounded < 0 ? '-' : '';
  const rupees = Math.abs(rounded) / 100;

  if (rupees >= 10_000_000) {
    return `${sign}₹${(rupees / 10_000_000).toFixed(2).replace(/\.?0+$/, '')}Cr`;
  }
  if (rupees >= 100_000) {
    return `${sign}₹${(rupees / 100_000).toFixed(2).replace(/\.?0+$/, '')}L`;
  }
  if (rupees >= 1_000) {
    return `${sign}₹${(rupees / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${sign}₹${Math.round(rupees)}`;
}

/**
 * Parses a user-entered rupee string or number into integer paise.
 */
export function rupeesToPaise(input: string | number): number {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? Math.round(input * 100) : 0;
  }
  const normalized = input.replace(/[₹,\s]/g, '').trim();
  if (!normalized) return 0;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

/**
 * Converts integer paise back to an editable decimal string (without commas or ₹).
 */
export function paiseToInputString(paise: number): string {
  const rounded = Math.round(Number.isFinite(paise) ? paise : 0);
  if (rounded === 0) return '';
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  if (rem === 0) return `${sign}${whole}`;
  return `${sign}${whole}.${String(rem).padStart(2, '0')}`;
}
