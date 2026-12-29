import { received } from './planning.ts';
import { dateDistance, dateOffset, isDate, monthlyRange } from './dates.ts';
import type { DatedExpense, Ledger, Profile } from './ledger.ts';

export type Schedule =
  | { type: 'monthly'; day: number }
  | { type: 'weekly'; weekday: number }
  | { type: 'custom'; start: string; end: string };

export type Limits = Record<string, number>;
export type CategoryInfo = { id: string; label: string; archived?: boolean };
export type BudgetPeriod = { start: string; end: string; limits: Limits };
export type BudgetDraft = { period: string; total: string; limits: Record<string, string>; reuse: boolean };
export type Review =
  | { kind: 'fresh' }
  | { kind: 'carry'; amount: number; category: string; target: string }
  | { kind: 'reserve'; amount: number; goal: string; released?: boolean };

export type BudgetBook = {
  periods: BudgetPeriod[];
  categories: CategoryInfo[];
  schedule: Schedule;
  base: Limits;
  next?: { from: string; schedule: Schedule };
  draft?: BudgetDraft;
  reviews: Record<string, Review>;
};

export const starterCategoryNames = ['Food', 'Travel', 'Rent & hostel', 'Study', 'Phone', 'Other'] as const;

export function limitTotal(limits: Limits) {
  return Object.values(limits).reduce((total, amount) => total + amount, 0);
}

export function futureLimits(limits: Limits, categories: CategoryInfo[]) {
  const destination = categories.find(({ id, archived }) => id === 'Other' && !archived)
    ?? categories.find(({ archived }) => !archived);
  if (!destination) throw new Error('At least one category must be active');
  const archived = new Set(categories.filter((category) => category.archived).map(({ id }) => id));
  const retained = Object.fromEntries(Object.entries(limits).filter(([id]) => !archived.has(id)));
  const reallocated = Object.entries(limits).reduce((amount, [id, value]) => archived.has(id) ? amount + value : amount, 0);
  if (reallocated > 0) retained[destination.id] = (retained[destination.id] ?? 0) + reallocated;
  return retained;
}

export function scheduleRange(schedule: Schedule, date: string) {
  if (schedule.type === 'monthly') return monthlyRange(date, schedule.day);
  if (schedule.type === 'custom') return { start: schedule.start, end: schedule.end };
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
  const start = dateOffset(date, -((7 + weekday - schedule.weekday) % 7));
  return { start, end: dateOffset(start, 6) };
}

export function validateSchedule(schedule: Schedule) {
  if (schedule.type === 'monthly') return Number.isInteger(schedule.day) && schedule.day >= 1 && schedule.day <= 31;
  if (schedule.type === 'weekly') return Number.isInteger(schedule.weekday) && schedule.weekday >= 0 && schedule.weekday <= 6;
  return isDate(schedule.start) && isDate(schedule.end) && schedule.end >= schedule.start;
}

export function budgetBook(profile: Profile): BudgetBook {
  const schedule = profile.schedule ?? { type: 'monthly', day: profile.resetDay };
  const range = scheduleRange(schedule, profile.openingDate);
  return {
    schedule,
    base: profile.limits,
    categories: starterCategoryNames.map((label) => ({ id: label, label })),
    periods: [{ ...range, limits: profile.limits }],
    reviews: {},
  };
}

export function advanceBudget(book: BudgetBook, date: string): BudgetBook {
  let last = book.periods.at(-1);
  let schedule = book.schedule;
  let pending = book.next;
  const newPeriods: BudgetPeriod[] = [];
  while (last && date > last.end) {
    const afterLast = dateOffset(last.end, 1);
    const start = pending?.from ?? afterLast;
    if (date < start || (!pending && schedule.type === 'custom')) break;
    schedule = pending?.schedule ?? schedule;
    const range = scheduleRange(schedule, start);
    if (range.end < start) break;
    last = { start, end: range.end, limits: book.base };
    newPeriods.push(last);
    pending = undefined;
  }
  return newPeriods.length ? { ...book, schedule, next: pending, periods: [...book.periods, ...newPeriods] } : book;
}

export function ensureBudgets(ledger: Ledger, date: string): Ledger & { budgets: BudgetBook } {
  const budgets = advanceBudget(ledger.budgets ?? budgetBook(ledger.profile), date);
  return budgets === ledger.budgets ? ledger as Ledger & { budgets: BudgetBook } : { ...ledger, budgets };
}

export function findPeriod(book: BudgetBook, date: string) {
  return book.periods.find((period) => period.start <= date && period.end >= date);
}

export function setSchedule(book: BudgetBook, date: string, schedule: Schedule): BudgetBook {
  if (!validateSchedule(schedule)) throw new Error('Invalid budget schedule');
  const last = book.periods.at(-1);
  if (!last) throw new Error('No budget exists');
  const earliest = dateOffset(last.end, 1);
  const from = schedule.type === 'custom' ? schedule.start : earliest > date ? earliest : date;
  if (from < earliest) throw new Error('Budget dates overlap');
  return advanceBudget({ ...book, next: { from, schedule } }, date);
}

export function spentIn(entries: readonly DatedExpense[], period: BudgetPeriod, category?: string) {
  return entries.reduce((sum, item) => {
    if (item.kind === 'expense' && item.date >= period.start && item.date <= period.end
      && (category === undefined || category === item.category)) return sum + item.paise - received(item.shares);
    return sum;
  }, 0);
}

export function saveLimits(book: BudgetBook, start: string, total: number, limits: Limits, reuse: boolean) {
  if (!book.periods.some((period) => period.start === start)
    || !Number.isSafeInteger(total) || total <= 0 || limitTotal(limits) !== total
    || Object.values(limits).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
    throw new Error('Invalid budget allocations');
  }
  return {
    ...book,
    draft: undefined,
    base: reuse ? futureLimits(limits, book.categories) : book.base,
    periods: book.periods.map((period) => period.start === start ? { ...period, limits } : period),
  };
}

export function moveAllocation(book: BudgetBook, start: string, from: string, to: string, amount: number, spent: number) {
  const period = book.periods.find((candidate) => candidate.start === start);
  if (!period || from === to || !Number.isSafeInteger(amount) || amount <= 0
    || (period.limits[from] ?? 0) - spent < amount
    || !book.categories.some((category) => category.id === to && !category.archived)) {
    throw new Error('Invalid allocation transfer');
  }
  const updated = saveLimits(book, start, limitTotal(period.limits), {
    ...period.limits,
    [from]: (period.limits[from] ?? 0) - amount,
    [to]: (period.limits[to] ?? 0) + amount,
  }, false);
  return { ...updated, draft: book.draft };
}

export function reservedTotal(book: BudgetBook) {
  return Object.values(book.reviews).reduce((sum, review) =>
    review.kind === 'reserve' && !review.released ? sum + review.amount : sum, 0);
}

export function releaseReserve(book: BudgetBook, period: string): BudgetBook {
  const review = book.reviews[period];
  if (review?.kind !== 'reserve' || review.released) return book;
  return { ...book, reviews: { ...book.reviews, [period]: { ...review, released: true } } };
}

export function reviewPeriod(book: BudgetBook, entries: readonly DatedExpense[], start: string,
  today: string, availableCash: number, decision: Review): BudgetBook {
  const position = book.periods.findIndex((period) => period.start === start);
  const period = book.periods[position];
  if (!period || period.end >= today) throw new Error('The period is still open');
  if (book.reviews[start]) return book;
  const unspent = Math.max(0, limitTotal(period.limits) - spentIn(entries, period));
  if (decision.kind !== 'fresh' && (!Number.isSafeInteger(decision.amount)
    || decision.amount <= 0 || decision.amount > unspent)) throw new Error('Invalid review amount');
  if (decision.kind === 'reserve' && (decision.amount > availableCash || !decision.goal.trim())) {
    throw new Error('Invalid savings reserve');
  }
  let periods = book.periods;
  if (decision.kind === 'carry') {
    const next = periods[position + 1];
    if (!next || next.start !== decision.target || next.end < today
      || !book.categories.some((category) => category.id === decision.category && !category.archived)) {
      throw new Error('A current next period and category are required');
    }
    const category = decision.category;
    periods = periods.map((item) => item !== next ? item : {
      ...item, limits: { ...item.limits, [category]: (item.limits[category] ?? 0) + decision.amount },
    });
  }
  return { ...book, periods, reviews: { ...book.reviews, [start]: decision } };
}

export function calendarDays(start: string, end: string) {
  return dateDistance(start, end) + 1;
}
