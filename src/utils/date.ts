import type { BillCadence } from '../types/finance';

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayISO(): string {
  return toLocalISODate(new Date());
}

export function isValidISODate(dateISO: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return false;
  const [y, m, d] = dateISO.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function parseISODateParts(dateISO: string): {
  year: number;
  month: number;
  day: number;
} {
  const [y, m, d] = dateISO.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function addDaysISO(dateISO: string, days: number): string {
  const { year, month, day } = parseISODateParts(dateISO);
  const d = new Date(year, month - 1, day + days);
  return toLocalISODate(d);
}

export function daysAgoISO(days: number, referenceISO = todayISO()): string {
  return addDaysISO(referenceISO, -days);
}

export function getMonthKey(dateISO: string): string {
  return dateISO.slice(0, 7);
}

export function currentMonthKey(): string {
  return getMonthKey(todayISO());
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getRecentMonthKeys(endMonthKey: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(shiftMonthKey(endMonthKey, -i));
  }
  return keys;
}

export function formatMonthLabel(monthKey: string, compact = false): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  if (compact) {
    return `${MONTH_SHORT[m - 1]} '${String(y).slice(-2)}`;
  }
  return `${MONTH_LONG[m - 1]} ${y}`;
}

export function formatMonthShortYear(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTH_SHORT[m - 1]} ${y}`;
}

export function formatShortDate(dateISO: string): string {
  if (!isValidISODate(dateISO)) return dateISO;
  const { month, day } = parseISODateParts(dateISO);
  return `${day} ${MONTH_SHORT[month - 1]}`;
}

export function formatDateHeader(dateISO: string, referenceISO = todayISO()): string {
  if (dateISO === referenceISO) return 'Today';
  if (dateISO === addDaysISO(referenceISO, -1)) return 'Yesterday';
  if (!isValidISODate(dateISO)) return dateISO;
  const { year, month, day } = parseISODateParts(dateISO);
  return `${day} ${MONTH_SHORT[month - 1]} ${year}`;
}

/**
 * Advances a recurring due date safely, clamping end-of-month days (e.g. Jan 31 -> Feb 28/29).
 */
export function advanceDueDate(dateISO: string, cadence: BillCadence): string {
  if (!isValidISODate(dateISO)) return todayISO();
  if (cadence === 'weekly') {
    return addDaysISO(dateISO, 7);
  }
  const { year, month, day } = parseISODateParts(dateISO);
  if (cadence === 'monthly') {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const clampedDay = Math.min(day, daysInMonth(nextYear, nextMonth));
    return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }
  const nextYear = year + 1;
  const clampedDay = Math.min(day, daysInMonth(nextYear, month));
  return `${nextYear}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function getDueDaysDelta(dueDateISO: string, referenceISO = todayISO()): number {
  const due = parseISODateParts(dueDateISO);
  const ref = parseISODateParts(referenceISO);
  const utcDue = Date.UTC(due.year, due.month - 1, due.day);
  const utcRef = Date.UTC(ref.year, ref.month - 1, ref.day);
  return Math.round((utcDue - utcRef) / 86_400_000);
}

export function formatDueStatus(
  dueDateISO: string,
  referenceISO = todayISO()
): { label: string; severity: 'overdue' | 'soon' | 'upcoming' } {
  const delta = getDueDaysDelta(dueDateISO, referenceISO);
  if (delta < 0) {
    const days = Math.abs(delta);
    return {
      label: days === 1 ? 'Overdue by 1 day' : `Overdue by ${days} days`,
      severity: 'overdue',
    };
  }
  if (delta === 0) {
    return { label: 'Due today', severity: 'soon' };
  }
  if (delta === 1) {
    return { label: 'Due tomorrow', severity: 'soon' };
  }
  if (delta <= 5) {
    return { label: `Due in ${delta} days`, severity: 'soon' };
  }
  return { label: `Due ${formatShortDate(dueDateISO)}`, severity: 'upcoming' };
}
