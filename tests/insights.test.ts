import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarPage, dayDetails, filterError, filterTransactions, shareText, spendingReport } from '../src/insights.ts';
import type { DatedExpense } from '../src/ledger.ts';
import { dateOffset } from '../src/dates.ts';

const range = { start: '2026-04-01', end: '2026-04-30', limits: { Food: 10_000, Travel: 3000 } };
const categories = [{ id: 'Food', label: 'Meals' }, { id: 'Travel', label: 'Travel', archived: true }];
const today = '2026-04-20';
const buy = (id: string, paise: number, date = today, category = 'Food'): DatedExpense => ({
  id, title: id, paise, date, category, kind: 'expense', created: 1,
});
const report = (items: DatedExpense[]) => spendingReport(items, range, today, categories);

test('every chart matches expense history through the inspection date, excluding all income', () => {
  const ledger = [
    buy('March', 3000, '2026-03-31'), buy('Future', 800, '2026-04-23'),
    buy('Tea', 3515, range.start), buy('Bus', 2180, today, 'Travel'),
    { ...buy('Allowance', 7000), kind: 'income' as const },
  ];
  const data = report(ledger);
  const filtered = filterTransactions(ledger, data.filter);
  const sum = filtered.reduce((total, item) => total + item.paise, 0);
  assert.equal(sum, 5695);
  assert.equal(dayDetails(data, 20).actual, sum);
  assert.equal(dayDetails(data, 20).spent, 2180);
  assert.equal(data.daily.reduce((n, value) => n + value, 0), sum);
  assert.equal(data.groups.reduce((n, group) => n + group.spent, 0), sum);
  assert.equal(data.shares.reduce((n, item) => n + item.spent, 0), sum);
  assert.equal(data.shares.reduce((n, item) => n + item.tenths, 0), 1000);
  for (const group of data.groups) {
    const rows = filterTransactions(ledger, { ...data.filter, category: group.id });
    assert.equal(rows.reduce((total, item) => total + item.paise, 0), group.spent);
  }
  assert.equal(data.groups.find((item) => item.id === 'Food')?.name, 'Meals');
  assert.equal(data.groups.find((item) => item.id === 'Travel')?.left, 820);
});

test('an edit, backdate and deletion recalculate both daily and cumulative purchases', () => {
  const original = buy('Course', 5000);
  const edited = { ...original, date: '2026-04-02', paise: 13_001, category: 'Travel' };
  const before = report([original]);
  const after = report([edited]);
  assert.equal(dayDetails(before, 2).spent, 0);
  assert.equal(dayDetails(after, 2).spent, 13_001);
  assert.equal(dayDetails(after, 20).spent, 0);
  assert.equal(dayDetails(after, 20).actual, 13_001);
  assert.equal(after.groups[0].left, -10_001);
  assert.equal(after.summary.budgetLeft, -1);
  assert.equal(after.summary.pace.status, 'above');
  assert.equal(after.shares[0].tenths, 1000);
  const empty = report([]);
  assert.deepEqual(empty.shares, []);
  assert.equal(empty.summary.spent, 0);
  assert.equal(empty.daily.every((value) => value === 0), true);
});

test('monthly calendar restricts custom dates, aligns Mondays and includes leap day', () => {
  const custom = { ...range, start: '2024-02-28', end: '2024-03-08' };
  const data = spendingReport([buy('Leap', 99_999_999, '2024-02-29')], custom, '2024-03-02', categories);
  const february = calendarPage(data, 1);
  assert.equal(february.cells.findIndex((cell) => cell?.number === 28) % 7, 2);
  assert.equal(february.cells.filter(Boolean).length, 2);
  assert.equal(february.next, 3);
  const march = calendarPage(data, february.next);
  assert.equal(march.previous, 2);
  assert.equal(march.cells.filter((cell) => cell && !cell.future).length, 2);
  assert.equal(march.cells.filter((cell) => cell?.future).length, 6);
  assert.equal(dayDetails(data, 2).actual, 99_999_999);
});

test('history search combines note, date, category, payment and type without mutating records', () => {
  const transactions: DatedExpense[] = [
    { ...buy('Chai stall', 1000), method: 'UPI' }, { ...buy('Chai stall', 1500), method: 'Cash' },
    { ...buy('Chai stall', 2000), kind: 'income' }, buy('Tickets', 1050, '2026-04-12', 'Travel'),
  ];
  const result = filterTransactions(transactions, {
    start: today, end: today, kind: 'expense', category: 'Food', method: 'Cash', query: ' CHAI ',
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].paise, 1500);
  assert.equal(filterTransactions(transactions, { kind: 'income', category: 'Food' }).length, 0);
  assert.equal(filterTransactions(transactions, { method: 'unlabelled' }).length, 2);
  assert.ok(filterError({ start: '2026-02-29' }));
  assert.ok(filterError({ start: today, end: dateOffset(today, -1) }));
  assert.equal(transactions.length, 4);
});

test('equal shares reconcile down to the final tenth of a percent', () => {
  const items = ['Food', 'Travel', 'Other'].map((id) => buy(id, 1, today, id));
  const data = report(items);
  assert.deepEqual(data.shares.map((item) => item.tenths).sort(), [333, 333, 334]);
});

test('a tiny purchase stays visible next to a very large one', () => {
  const data = report([buy('Fees', 99_999_999), buy('Rounding', 1, today, 'Other')]);
  assert.deepEqual(data.shares.map((item) => shareText(item, data.summary.spent)), ['>99.9%', '<0.1%']);
});
