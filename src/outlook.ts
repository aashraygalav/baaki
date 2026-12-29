import { nextOccurrence, pending } from './bills.ts';
import type { ActivePeriod, Ledger, readDashboard } from './ledger.ts';
import { received } from './planning.ts';

type Summary = ReturnType<typeof readDashboard>['summary'];

// Planning only. Count overdue bills and recurrences through reset without
// creating transactions or scheduling notifications for projected occurrences.
export function outlook(ledger: Ledger, period: ActivePeriod, summary: Summary) {
  const bills = ledger.profile.bills ?? [];
  const billIds = new Set(bills.map(bill => bill.id));
  const advanced = new Set(bills.map(bill => bill.previous));
  let due = 0;
  for (let bill of pending(ledger)) {
    while (bill.due <= period.end) {
      due += bill.paise;
      if (!(bill.weekly || bill.monthly) || advanced.has(bill.id) || bill.due === period.end) break;
      const next = nextOccurrence(bill);
      if (next.due <= bill.due || billIds.has(next.id)) break;
      bill = next;
    }
  }

  let today = 0;
  let regular = 0;
  for (const entry of ledger.transactions) {
    // Goal purchases already release a reserve and reduce the budget.
    if (entry.kind !== 'expense' || entry.goalId || entry.date < period.start ||
      entry.date > period.date || billIds.has(entry.id)) continue;
    const net = entry.paise - received(entry.shares, period.date);
    regular += net;
    if (entry.date === period.date) today += net;
  }

  // Reconstruct today's starting pool so spending ₹80 from ₹120 leaves ₹40.
  // A paid bill is already reflected in both balances and drops out of "due".
  const pool = Math.min(summary.available, summary.budgetLeft) + today - due;
  const daily = Math.max(0, Math.floor(pool / summary.daysLeft) - today);
  const futureSpending = Math.round(regular * (summary.daysLeft - 1) / period.today);
  const forecast = summary.available - due - futureSpending;
  return { daily, due, today, forecast, futureSpending };
}
