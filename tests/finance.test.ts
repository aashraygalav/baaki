import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMoney, parseAmount, paceLabel, plannedThrough, summarize, type Expense } from '../src/finance.ts';
import { openingBalance, period, reserved, sampleExpenses, shortcuts } from '../src/sample.ts';
import { paceColors } from '../src/theme.ts';
import { activePeriod, isDate, readDashboard, suggestLimits, type Ledger } from '../src/ledger.ts';

const overview = (expenses: readonly Expense[]) => summarize(expenses, period, openingBalance, reserved);
const chai = (id: string): Expense => ({ ...shortcuts[0], id, day: period.today });

test('one and two chais cross the exact pace boundary and undo returns to the prior state', () => {
  const first = chai('chai-1');
  const second = chai('chai-2');
  const snapshots = [
    sampleExpenses,
    [first, ...sampleExpenses],
    [second, first, ...sampleExpenses],
    [first, ...sampleExpenses],
    sampleExpenses,
  ].map(overview);

  assert.deepEqual(snapshots.map(({ pace }) => paceColors[pace.status]),
    ['#64E4CC', '#FFCA69', '#FD1B1B', '#FFCA69', '#64E4CC']);
  assert.deepEqual(snapshots.map(({ budgetLeft }) => budgetLeft),
    [204_000, 200_000, 196_000, 200_000, 204_000]);
  assert.equal(snapshots[0].daysLeft, 11);
  assert.equal(snapshots[0].available, 164_000);
  assert.equal(snapshots[0].planned, 400_000);
  assert.equal(paceLabel(snapshots[2].pace), '₹40 above pace');
});

test('chart, category budget, and cash share the same ledger totals', () => {
  const snapshot = overview(sampleExpenses);
  assert.equal(snapshot.cumulative.at(-1), snapshot.spent);
  assert.equal(Object.values(snapshot.byCategory).reduce((total, value) => total + value, 0), snapshot.spent);
  assert.equal(snapshot.balance - reserved, snapshot.available);
  assert.equal(overview([]).spent, 0);
  assert.ok(Math.min(...snapshot.cumulative) >= 0);
});

test('rounds planned spending once and parses paise without decimal rounding', () => {
  assert.equal(plannedThrough(100, 2, 3), 67);
  assert.equal(plannedThrough(100, 3, 3), 100);
  assert.equal(parseAmount('249.07'), 24_907);
  assert.equal(parseAmount('0.01'), 1);
  assert.equal(parseAmount('0'), null);
  assert.equal(parseAmount('-5.00'), null);
  assert.equal(parseAmount('2.001'), null);
  assert.equal(formatMoney(-123_450_067), '−₹12,34,500.67');
  assert.equal(formatMoney(123_450_067, true), '••••');
});

test('monthly schedules clamp to February and return to the chosen date', () => {
  assert.deepEqual(activePeriod('2028-02-29', 600_000, 31), {
    start: '2028-02-29', end: '2028-03-30', today: 1, days: 31, limit: 600_000, date: '2028-02-29',
  });
  assert.equal(activePeriod('2028-03-31', 600_000, 31).start, '2028-03-31');
  assert.equal(isDate('2026-02-29'), false);
  assert.equal(isDate('2028-02-29'), true);
});

test('earlier entries carry into cash and income leaves the current budget unchanged', () => {
  const limit = 600_003;
  const limits = suggestLimits(limit);
  assert.equal(Object.values(limits).reduce((sum, value) => sum + value, 0), limit);
  const ledger: Ledger = {
    profile: {
      openingDate: '2026-04-01', resetDay: 1, openingBalance: 700_000, limit, limits,
      hideAmounts: false, appLock: false,
    },
    shortcuts: [],
    transactions: [
      { id: 'b', title: 'Allowance', kind: 'income', category: 'Other', date: '2026-05-02', paise: 30_000, created: 2 },
      { id: 'a', title: 'Chai', kind: 'expense', category: 'Food', date: '2026-04-20', paise: 4_000, created: 1 },
      { id: 'c', title: 'Bus', kind: 'expense', category: 'Travel', date: '2026-05-02', paise: 2_000, created: 3 },
    ],
  };
  const { summary } = readDashboard(ledger, '2026-05-02');
  assert.equal(summary.spent, 2_000);
  assert.equal(summary.budgetLeft, 598_003);
  assert.equal(summary.available, 724_000);
  assert.equal(summary.byCategory.Travel, 2_000);
});
