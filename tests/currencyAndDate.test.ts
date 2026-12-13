import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCompactINR,
  formatINR,
  paiseToInputString,
  rupeesToPaise,
} from '../src/utils/currency';
import {
  advanceDueDate,
  formatDateHeader,
  formatDueStatus,
  getRecentMonthKeys,
  isValidISODate,
  shiftMonthKey,
} from '../src/utils/date';

test('formatINR formats Indian numbering groups accurately', () => {
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR(99_900), '₹999');
  assert.equal(formatINR(1_000_00), '₹1,000');
  assert.equal(formatINR(1_00_000_00), '₹1,00,000');
  assert.equal(formatINR(12_34_567_50), '₹12,34,567.50');
  assert.equal(formatINR(-45_000_00), '-₹45,000');
  assert.equal(formatINR(25_000_00, { showSign: true }), '+₹25,000');
});

test('formatCompactINR handles K, L, and Cr suffixes', () => {
  assert.equal(formatCompactINR(850_00), '₹850');
  assert.equal(formatCompactINR(12_500_00), '₹12.5K');
  assert.equal(formatCompactINR(2_40_000_00), '₹2.4L');
  assert.equal(formatCompactINR(1_25_00_000_00), '₹1.25Cr');
});

test('rupeesToPaise and paiseToInputString round-trip cleanly', () => {
  assert.equal(rupeesToPaise('1,250.50'), 125050);
  assert.equal(rupeesToPaise('₹ 999'), 99900);
  assert.equal(rupeesToPaise('invalid'), 0);
  assert.equal(paiseToInputString(125050), '1250.50');
  assert.equal(paiseToInputString(50000), '500');
});

test('advanceDueDate clamps month-end and leap-year boundaries', () => {
  assert.equal(advanceDueDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceDueDate('2024-01-31', 'monthly'), '2024-02-29');
  assert.equal(advanceDueDate('2026-12-15', 'monthly'), '2027-01-15');
  assert.equal(advanceDueDate('2026-03-01', 'weekly'), '2026-03-08');
  assert.equal(advanceDueDate('2024-02-29', 'yearly'), '2025-02-28');
});

test('date validation, month shifting, and due status labels work deterministically', () => {
  assert.equal(isValidISODate('2026-02-28'), true);
  assert.equal(isValidISODate('2026-02-29'), false);
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.deepEqual(getRecentMonthKeys('2026-02', 3), ['2025-12', '2026-01', '2026-02']);
  assert.equal(formatDateHeader('2026-12-13', '2026-12-13'), 'Today');
  assert.equal(formatDateHeader('2026-12-12', '2026-12-13'), 'Yesterday');
  assert.deepEqual(formatDueStatus('2026-12-11', '2026-12-13'), {
    label: 'Overdue by 2 days',
    severity: 'overdue',
  });
  assert.deepEqual(formatDueStatus('2026-12-13', '2026-12-13'), {
    label: 'Due today',
    severity: 'soon',
  });
});
