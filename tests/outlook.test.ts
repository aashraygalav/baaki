import assert from 'node:assert/strict';
import test from 'node:test';
import { payBill, saveBill } from '../src/bills.ts';
import { readDashboard, replacePurchase, suggestLimits, type Ledger } from '../src/ledger.ts';
import { outlook } from '../src/outlook.ts';

const date = '2026-04-21';
const base: Ledger = {
  profile: { openingDate: '2026-04-01', resetDay: 1, openingBalance: 210_000,
    limit: 200_000, limits: suggestLimits(200_000), appLock: false, hideAmounts: false,
    goals: [{ id: 'shoes', title: 'Shoes', saved: 50_000, target: 80_000 }] },
  transactions: [], shortcuts: [],
};
const bill = { id: 'rent', title: 'Rent', due: '2026-04-24', paise: 40_000,
  category: 'Rent & hostel', monthly: false, remind: true };
const ledger = saveBill(base, bill);
const meal = { id: 'meal', title: 'Lunch', category: 'Food', kind: 'expense' as const,
  date, created: 1, paise: 8_000 };

function read(data: Ledger, when = date) {
  const { period, summary } = readDashboard(data, when);
  return outlook(data, period!, summary);
}

test('the daily amount respects the lower of available cash and budget after unpaid bills', () => {
  assert.equal(read(ledger).daily, 12000);
  assert.equal(read({ ...ledger, profile: { ...ledger.profile, openingBalance: 500_000 } }).daily, 16000);
  assert.equal(read({ ...ledger, transactions: [meal] }).daily, 4000);
  assert.equal(read({ ...ledger, transactions: [{ ...meal, paise: 14000 }] }).daily, 0);
  assert.equal(read({ ...ledger, transactions: [meal] }, '2026-04-22').daily, 12444);
});

test('paying a planned bill does not reduce the allowance twice or inflate the forecast', () => {
  const paid = payBill(ledger, bill.id, date, 2);
  assert.deepEqual(read(paid), { daily: 12000, due: 0, today: 0, forecast: 120000, futureSpending: 0 });
  assert.equal(read(ledger).forecast, read(paid).forecast);
  assert.equal(read(ledger).due, 40000);
});

test('projected weekly bills include arrears, stop at reset and never write to the ledger', () => {
  const weekly = saveBill(base, { ...bill, weekly: true, due: '2026-04-16' });
  const before = JSON.stringify(weekly);
  assert.equal(read(weekly).due, 120000);
  assert.equal(read(payBill(weekly, bill.id, date, 1)).due, 80000);
  assert.equal(read(saveBill(base, { ...bill, due: '2026-05-01' })).due, 0);
  assert.equal(JSON.stringify(weekly), before);
});

test('the forecast uses actual net purchases, excludes income as spending and handles the last day', () => {
  const purchase = { ...meal, paise: 42000,
    shares: [{ name: 'A', owed: 21000, receipts: [{ date, paise: 21000 }] }] };
  const data: Ledger = { ...ledger, transactions: [purchase, { ...meal, id: 'in', kind: 'income' }] };
  assert.equal(read(data).futureSpending, 9000);
  assert.equal(read(data).forecast, 98000);
  assert.equal(read(data, '2026-04-30').futureSpending, 0);
  assert.equal(read(data, '2026-04-30').daily, 107000);
});

test('goal purchases consume reserved money without a second deduction from free cash', () => {
  const paid = replacePurchase(ledger, meal.id, { ...meal, goalId: 'shoes' });
  assert.equal(read(paid).daily, read(ledger).daily);
  assert.equal(read(paid).forecast, read(ledger).forecast);
});
