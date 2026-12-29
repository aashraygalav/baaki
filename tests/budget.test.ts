import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ensureBudgets, findPeriod, futureLimits, limitTotal, moveAllocation, releaseReserve, reviewPeriod,
  saveLimits, scheduleRange, setSchedule, spentIn,
} from '../src/budget.ts';
import { readDashboard, suggestLimits, type Ledger } from '../src/ledger.ts';

const initial: Ledger = {
  profile: {
    openingBalance: 700_000, openingDate: '2026-04-01', resetDay: 1, limit: 600_000,
    limits: suggestLimits(600_000), hideAmounts: false, appLock: false,
  },
  transactions: [
    { id: 'a', title: 'Dinner', date: '2026-04-20', created: 1, kind: 'expense', paise: 40_000, category: 'Food' },
  ],
  shortcuts: [],
};

test('transferring ₹50 changes two allocations and preserves total budget and cash', () => {
  const ledger = ensureBudgets(initial, '2026-04-20');
  const book = moveAllocation(ledger.budgets, '2026-04-01', 'Travel', 'Food', 5000, 0);
  const period = findPeriod(book, '2026-04-20')!;
  assert.equal(period.limits.Travel, 85_000);
  assert.equal(period.limits.Food, 215_000);
  assert.equal(limitTotal(period.limits), 600_000);
  assert.equal(readDashboard({ ...ledger, budgets: book }, '2026-04-20').summary.available, 660_000);
  assert.throws(() => moveAllocation(book, period.start, 'Food', 'Travel', 5_000, 213_000));
  assert.equal(book.base.Food, 210_000);
});

test('weekly boundaries are calendar days and schedules start after the prior period', () => {
  assert.deepEqual(scheduleRange({ type: 'weekly', weekday: 1 }, '2026-04-23'),
    { start: '2026-04-20', end: '2026-04-26' });
  const ledger = ensureBudgets(initial, '2026-04-20');
  const book = setSchedule(ledger.budgets, '2026-04-20', { type: 'weekly', weekday: 1 });
  const after = ensureBudgets({ ...ledger, budgets: book }, '2026-05-05').budgets;
  assert.deepEqual(after.periods.map(({ start, end }) => [start, end]), [
    ['2026-04-01', '2026-04-30'], ['2026-05-01', '2026-05-03'], ['2026-05-04', '2026-05-10'],
  ]);
});

test('custom periods can end or leave gaps without losing cash transactions', () => {
  const ledger = ensureBudgets(initial, '2026-04-20');
  const book = setSchedule(ledger.budgets, '2026-04-20', { type: 'custom', start: '2026-05-03', end: '2026-05-08' });
  assert.throws(() => setSchedule(book, '2026-04-20', { type: 'custom', start: '2026-04-30', end: '2026-05-04' }));
  const transaction = { ...initial.transactions[0], id: 'gap', date: '2026-05-01', paise: 3500 };
  const withGap = { ...ledger, budgets: book, transactions: [...ledger.transactions, transaction] };
  const gap = readDashboard(withGap, '2026-05-02');
  assert.equal(gap.period, null);
  assert.equal(gap.summary.available, 656_500);
  const active = readDashboard(withGap, '2026-05-03');
  assert.equal(active.period?.days, 6);
  assert.equal(active.summary.spent, 0);
  assert.equal(active.summary.available, gap.summary.available);
  assert.equal(readDashboard(withGap, '2026-05-09').period, null);
});

test('carryover is applied once and leaves both previous limits and available cash intact', () => {
  const date = '2026-05-01';
  const ledger = ensureBudgets(initial, date);
  const decision = { kind: 'carry', amount: 5000, target: date, category: 'Food' } as const;
  const book = reviewPeriod(ledger.budgets, ledger.transactions, '2026-04-01', date, 660_000, decision);
  const second = reviewPeriod(book, ledger.transactions, '2026-04-01', date, 660_000, decision);
  assert.equal(second, book);
  assert.equal(book.periods[0].limits.Food, 210_000);
  assert.equal(spentIn(ledger.transactions, book.periods[0]), 40_000);
  assert.equal(book.periods[1].limits.Food, 215_000);
  assert.equal(limitTotal(book.periods[1].limits), 605_000);
  assert.equal(readDashboard({ ...ledger, budgets: book }, date).summary.available, 660_000);
  assert.equal(limitTotal(book.base), 600_000);
});

test('reserving and releasing funds changes available cash without creating a transaction', () => {
  const date = '2026-05-01';
  const ledger = ensureBudgets(initial, date);
  const book = reviewPeriod(ledger.budgets, ledger.transactions, '2026-04-01', date, 660_000,
    { kind: 'reserve', amount: 5000, goal: 'Headphones' });
  const held = readDashboard({ ...ledger, budgets: book }, date).summary;
  assert.equal(held.available, 655_000);
  assert.equal(held.balance, 660_000);
  assert.equal(held.budgetLeft, 600_000);
  const released = releaseReserve(book, '2026-04-01');
  assert.equal(readDashboard({ ...ledger, budgets: released }, date).summary.available, 660_000);
  assert.equal(released.reviews['2026-04-01'].kind, 'reserve');
  assert.equal(releaseReserve(released, '2026-04-01'), released);
});

test('draft validation and archival preserve the budget total', () => {
  const ledger = ensureBudgets(initial, '2026-04-20');
  const book = ledger.budgets;
  assert.throws(() => saveLimits(book, '2026-04-01', 600_000, { Food: 5000 }, true));
  const categories = book.categories.map((category) => category.id === 'Travel' ? { ...category, archived: true } : category);
  const base = futureLimits(book.base, categories);
  assert.equal(base.Travel, undefined);
  assert.equal(base.Other, 150_000);
  assert.equal(limitTotal(base), limitTotal(book.base));
  assert.equal(book.periods[0].limits.Travel, 90_000);
});
