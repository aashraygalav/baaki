import { outstanding, updateGoal, validSplit } from '../src/planning.ts';
import { replacePurchase } from '../src/ledger.ts';
import { skipBill } from '../src/bills.ts';
import { spendingReport } from '../src/insights.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { payBill, pending, reminderTime, saveBill } from '../src/bills.ts';
import { readDashboard, suggestLimits, type Ledger } from '../src/ledger.ts';
import { spentIn } from '../src/budget.ts';

const ledger: Ledger = {
  profile: { openingBalance: 100_000, openingDate: '2026-01-01', resetDay: 1,
    limit: 80_000, limits: suggestLimits(80_000), appLock: false, hideAmounts: false },
  transactions: [], shortcuts: [],
};
const bill = { id: 'first', title: 'Recharge', paise: 29900, due: '2026-01-31',
  category: 'Phone', monthly: false, remind: true };

test('due and overdue bills never spend money until paid, even across restarts', () => {
  const saved: Ledger = JSON.parse(JSON.stringify(saveBill(ledger, bill)));
  assert.equal(readDashboard(saved, '2026-02-02').summary.balance, 100000);
  assert.equal(saved.transactions.length, 0);
  const paid = payBill(saved, bill.id, '2026-02-02', 1);
  assert.equal(payBill(paid, bill.id, '2026-02-02', 2), paid);
  assert.equal(pending(paid).length, 0);
  assert.equal(readDashboard(paid, '2026-02-02').summary.balance, 70100);
  assert.equal(spentIn(paid.transactions, readDashboard(paid, '2026-02-02').book.periods.at(-1)!, 'Phone'), 29900);
  assert.equal(pending({ ...paid, transactions: [] }).length, 1);
});

test('monthly dates clamp to February and recover the original day in March', () => {
  const first = payBill(saveBill(ledger, { ...bill, monthly: true }), bill.id, '2026-01-31', 1);
  const [feb] = pending(first);
  assert.equal(feb.due, '2026-02-28');
  const next = payBill(first, feb.id, feb.due, 2);
  assert.deepEqual(pending(next).map(item => item.due), ['2026-03-31']);
  assert.equal(reminderTime(feb.due).getHours(), 9);
});

test('editing replaces the original plan and cancellation prevents stale confirmations', () => {
  const edited = saveBill(saveBill(ledger, bill), { ...bill, due: '2026-02-01' });
  assert.deepEqual(pending(edited).map(item => item.due), ['2026-02-01']);
  assert.equal(payBill(ledger, bill.id, bill.due, 1), ledger);
  assert.throws(() => saveBill(ledger, { ...bill, paise: -1 }));
});

test('skip a weekly bill without spending', () => {
  const next = skipBill(saveBill(ledger, { ...bill, weekly: true }), bill.id);
  assert.deepEqual(pending(next).map(item => item.due), ['2026-02-07']);
  assert.equal(next.transactions.length, 0);
});

test('partial and late repayments adjust the original food budget and cash on receipt', () => {
  const shares = ['Adi', 'Ria'].map(name => ({ name, owed: 20_000, receipts: [] as { date: string; paise: number }[] }));
  const purchase = { id: 'meal', title: 'Meal', category: 'Food', date: '2026-01-30',
    kind: 'expense' as const, created: 1, paise: 60000, shares };
  const shared = { ...ledger, transactions: [purchase] };
  assert.equal(readDashboard(shared, purchase.date).summary.spent, 60000);
  shares[0].receipts.push({ date: '2026-01-31', paise: 5000 });
  assert.equal(outstanding(shares[0]), 15000);
  assert.equal(readDashboard(shared, '2026-01-31').summary.spent, 55000);
  shares[0].receipts.push({ date: '2026-01-31', paise: 15000 });
  assert.equal(readDashboard(shared, '2026-01-31').summary.spent, 40000);
  shares[1].receipts.push({ date: '2026-02-03', paise: 20000 });
  const current = readDashboard(shared, '2026-02-03');
  assert.equal(current.summary.balance, 80000);
  assert.equal(current.expenses.filter(entry => entry.kind === 'income').length, 0);
  assert.equal(current.summary.spent, 0);
  assert.equal(readDashboard(shared, '2026-02-01').summary.balance, 60000);
  const jan = current.book.periods[0];
  assert.equal(spentIn(shared.transactions, jan, 'Food'), 20000);
  assert.equal(spendingReport(shared.transactions, jan, '2026-02-03', []).summary.spent, 20000);
  assert.ok(validSplit(shares, purchase.paise, purchase.date, '2026-02-03'));
  shares[1].receipts.push({ date: '2026-02-03', paise: 1 });
  assert.equal(validSplit(shares, purchase.paise, purchase.date, '2026-02-03'), false);
});

test('goals hold available cash, release funds, and consume reserves once for a purchase or undo', () => {
  const goal = { id: 'goal', title: 'Laptop', target: 100000, saved: 50000 };
  const date = '2026-01-30';
  const reserved = updateGoal(ledger, goal, 100000);
  assert.equal(readDashboard(reserved, date).summary.available, 50000);
  assert.equal(readDashboard(reserved, date).summary.spent, 0);
  const released = updateGoal(reserved, { ...goal, saved: 20000 }, 50000);
  assert.equal(readDashboard(released, date).summary.available, 80000);
  const entry = { id: 'buy', goalId: goal.id, date, created: 1, title: 'Laptop', kind: 'expense' as const,
    category: 'Other', paise: 50000 };
  const paid = replacePurchase(replacePurchase(reserved, entry.id, entry), entry.id, entry);
  assert.equal(readDashboard(paid, date).summary.available, 50000);
  assert.equal(readDashboard(paid, date).summary.spent, 50000);
  assert.equal(paid.profile.goals?.[0].saved, 0);
  assert.equal(replacePurchase(paid, entry.id).profile.goals?.[0].saved, 50000);
  assert.throws(() => replacePurchase(released, entry.id, entry));
});
