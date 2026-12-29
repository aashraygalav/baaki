import { goalTotal, received, type Goal, type Share } from './planning.ts';
import type { Bill } from './bills.ts';
import { summarize, type Category, type Expense, type Period, type Shortcut } from './finance.ts';
import { calendarDays, ensureBudgets, findPeriod, limitTotal, reservedTotal, type BudgetBook, type Schedule } from './budget.ts';
import { dateDistance, monthlyRange } from './dates.ts';
export { currentDate, dateOffset, isDate, shortDate } from './dates.ts';

export type DatedExpense = Omit<Expense, 'day' | 'date' | 'kind'> & {
  date: string;
  kind: 'expense' | 'income';
  goalId?: string;
  shares?: Share[];
  created: number;
};
export type Profile = {
  logAt?: string;
  billAlerts?: boolean;
  categoryAlerts?: boolean;
  goals?: Goal[];
  bills?: Bill[];
  openingBalance: number;
  openingDate: string;
  resetDay: number;
  schedule?: Schedule;
  limit: number;
  limits: Record<Category, number>;
  hideAmounts: boolean;
  appLock: boolean;
};
export type Ledger = {
  profile: Profile;
  transactions: DatedExpense[];
  shortcuts: Shortcut[];
  budgets?: BudgetBook;
};
export type ActivePeriod = Period & { start: string; end: string; date: string };

export const categories: readonly Category[] = ['Food', 'Travel', 'Rent & hostel', 'Study', 'Phone', 'Other'];

export function activePeriod(date: string, limit: number, resetDay: number): ActivePeriod {
  const { start, end } = monthlyRange(date, resetDay);
  return {
    limit,
    start,
    end,
    date,
    today: calendarDays(start, date),
    days: calendarDays(start, end),
  };
}

export function suggestLimits(limit: number): Record<Category, number> {
  const food = Math.floor(limit * 35 / 100);
  const travel = Math.floor(limit * 15 / 100);
  const rent = Math.floor(limit * 25 / 100);
  const study = Math.floor(limit * 10 / 100);
  const phone = Math.floor(limit * 5 / 100);
  return { Food: food, Travel: travel, 'Rent & hostel': rent, Study: study, Phone: phone,
    Other: limit - food - travel - rent - study - phone };
}

export function sortTransactions(transactions: DatedExpense[]) {
  return transactions.sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created || b.id.localeCompare(a.id));
}

export function readDashboard(ledger: Ledger, date: string, reserved = 0) {
  const { profile, transactions } = ledger;
  const { budgets: book } = ensureBudgets(ledger, date);
  const selected = findPeriod(book, date);
  const period: ActivePeriod | null = selected ? {
    start: selected.start,
    end: selected.end,
    date,
    limit: limitTotal(selected.limits),
    today: calendarDays(selected.start, date),
    days: calendarDays(selected.start, selected.end),
  } : null;
  const expenses: Expense[] = [];
  let startingCash = profile.openingBalance;
  for (const entry of transactions) {
    if (entry.date > date) continue;
    if (!period || entry.date < period.start) {
      startingCash += entry.kind === 'income' ? entry.paise : -entry.paise + received(entry.shares, date);
    } else {
      expenses.push({ ...entry, paise: entry.paise - received(entry.shares, date), day: dateDistance(period.start, entry.date) + 1 });
    }
  }
  return {
    period, expenses, book, limits: selected?.limits ?? {},
    summary: summarize(expenses, period ?? { limit: 0, today: 0, days: 1 },
      startingCash, reserved + reservedTotal(book) + goalTotal(profile.goals)),
  };
}

export function replacePurchase(old: Ledger, id: string, entry?: DatedExpense): Ledger {
  const previous = old.transactions.find(item => item.id === id);
  const remaining = old.transactions.filter(item => item.id !== id);
  const transactions = entry ? sortTransactions([entry, ...remaining]) : remaining;
  if (!previous?.goalId && !entry?.goalId) return { ...old, transactions };
  const goals = old.profile.goals?.map(goal => {
    const restore = previous?.goalId === goal.id ? previous.paise : 0;
    const reserve = entry?.goalId === goal.id ? entry.paise : 0;
    const saved = goal.saved + restore - reserve;
    if (saved < 0) throw new Error('Insufficient goal funds');
    return { ...goal, saved };
  });
  return { ...old, transactions, profile: { ...old.profile, goals } };
}

export function categoryWarnings(ledger: Ledger, date: string) {
  if (!ledger.profile.categoryAlerts) return [];
  const { summary, limits } = readDashboard(ledger, date);
  return Object.keys(limits).filter(id => limits[id] > 0 && (summary.byCategory[id] ?? 0) * 5 >= limits[id] * 4);
}
