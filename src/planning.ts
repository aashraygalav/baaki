import type { Ledger } from './ledger.ts';
import { isDate } from './dates.ts';

export type Share = { name: string; owed: number; receipts: { date: string; paise: number }[] };
export type Goal = { id: string; title: string; target: number; saved: number };

export function received(shares?: Share[], through?: string) {
  return shares?.reduce((sum, share) => sum + share.receipts.reduce((total, item) =>
    !through || item.date <= through ? total + item.paise : total, 0), 0) ?? 0;
}

export function outstanding(share: Share) {
  return share.owed - received([share]);
}

export function validSplit(shares: Share[], price: number, date: string, today: string) {
  return new Set(shares.map(item => item.name.trim().toLowerCase())).size === shares.length
    && shares.reduce((sum, item) => sum + item.owed, 0) <= price
    && shares.every(item => item.name.trim() && Number.isSafeInteger(item.owed) && item.owed > 0
      && outstanding(item) >= 0 && item.receipts.every(receipt => Number.isSafeInteger(receipt.paise)
        && receipt.paise > 0 && isDate(receipt.date) && receipt.date >= date && receipt.date <= today));
}

export function goalTotal(goals: Goal[] = []) {
  return goals.reduce((sum, goal) => sum + goal.saved, 0);
}

export function updateGoal(ledger: Ledger, goal: Goal, available: number): Ledger {
  const goals = ledger.profile.goals ?? [];
  const previous = goals.find(item => item.id === goal.id);
  const delta = goal.saved - (previous?.saved ?? 0);
  if (!goal.title.trim() || !Number.isSafeInteger(goal.target) || goal.target <= 0
    || !Number.isSafeInteger(goal.saved) || goal.saved < 0 || goal.saved > goal.target
    || delta > Math.max(available, 0)) throw new Error('Invalid goal balance');
  return { ...ledger, profile: { ...ledger.profile,
    goals: previous ? goals.map(item => item.id === goal.id ? goal : item) : [...goals, goal] } };
}
