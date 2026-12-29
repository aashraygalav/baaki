import { received } from './planning.ts';
import { dateDistance, dateOffset, isDate } from './dates.ts';
import { paceAt, plannedThrough, summarize, type PaymentMethod } from './finance.ts';
import { calendarDays, limitTotal, type BudgetPeriod, type CategoryInfo } from './budget.ts';
import type { DatedExpense } from './ledger.ts';

export type Filters = {
  start?: string;
  end?: string;
  category?: string;
  kind?: DatedExpense['kind'];
  method?: PaymentMethod | 'unlabelled';
  query?: string;
};

export function filterError({ start, end }: Filters) {
  if ((start && !isDate(start)) || (end && !isDate(end))) return 'Enter dates as YYYY-MM-DD.';
  if (start && end && start > end) return 'The end date must be on or after the start date.';
  return '';
}

export function filterTransactions(entries: readonly DatedExpense[], filters: Filters) {
  if (filterError(filters)) return [];
  const query = filters.query?.trim().toLowerCase();
  return entries.filter((item) =>
    (!filters.start || item.date >= filters.start) && (!filters.end || item.date <= filters.end)
    && (!filters.kind || filters.kind === item.kind)
    && (!filters.category || (item.kind === 'expense' && item.category === filters.category))
    && (!filters.method || (item.method ?? 'unlabelled') === filters.method)
    && (!query || item.title.toLowerCase().includes(query)));
}

export function spendingReport(entries: readonly DatedExpense[], range: BudgetPeriod,
  date: string, categories: readonly CategoryInfo[]) {
  const through = date < range.end ? date : range.end;
  const period = {
    start: range.start, end: range.end, days: calendarDays(range.start, range.end),
    limit: limitTotal(range.limits), today: calendarDays(range.start, through),
  };
  const filter = { start: range.start, end: through, kind: 'expense' } as const;
  const purchases = filterTransactions(entries, filter);
  const summary = summarize(purchases.map((entry) => ({
    ...entry, paise: entry.paise - received(entry.shares, date),
    day: dateDistance(range.start, entry.date) + 1,
  })), period, 0, 0);
  const names = new Map(categories.map((category) => [category.id, category.label]));
  const ids = new Set([...names.keys(), ...Object.keys(range.limits), ...Object.keys(summary.byCategory)]);
  const groups = [...ids].map((id) => {
    const spent = summary.byCategory[id] ?? 0;
    const limit = range.limits[id] ?? 0;
    return { id, name: names.get(id) ?? id, spent, limit, left: limit - spent };
  }).filter((item) => item.spent > 0 || item.limit > 0)
    .sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));

  // Apportion rounding remainders so displayed slice percentages add to exactly 100.0%.
  const shares = groups.filter((item) => item.spent > 0).map((item) => ({
    ...item, tenths: Math.floor(item.spent * 1000 / summary.spent),
    remainder: (item.spent * 1000) % summary.spent,
  }));
  const missing = 1000 - shares.reduce((total, item) => total + item.tenths, 0);
  const ranked = [...shares].sort((a, b) => b.remainder - a.remainder);
  for (const item of ranked.slice(0, missing)) item.tenths++;
  const daily = summary.cumulative.map((amount, day) => day ? amount - summary.cumulative[day - 1] : 0);
  return { period, through, filter, purchases, summary, groups, shares, daily };
}

export type Report = ReturnType<typeof spendingReport>;

export function shareText(item: Report['shares'][number], total: number) {
  if (item.tenths === 0 && item.spent > 0) return '<0.1%';
  if (item.tenths === 1000 && item.spent < total) return '>99.9%';
  return (item.tenths / 10) + '%';
}

export function dayDetails(report: Report, day: number) {
  const date = dateOffset(report.period.start, day - 1);
  const actual = report.summary.cumulative[day];
  const planned = plannedThrough(report.period.limit, day, report.period.days);
  return { date, actual, planned, pace: paceAt(actual, planned), spent: report.daily[day] };
}

export function calendarPage(report: Pick<Report, 'period'>, day: number) {
  const selected = dateOffset(report.period.start, day - 1);
  const first = selected.slice(0, 7) + '-01';
  const offset = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const next = dateOffset(first, 32).slice(0, 7) + '-01';
  const start = dateDistance(report.period.start, first) + 1;
  const length = dateDistance(first, next);
  const cells = Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => {
    const index = start + i - offset;
    return i < offset || i >= offset + length || index < 1 || index > report.period.days
      ? null : { day: index, number: i - offset + 1, future: index > report.period.today };
  });
  return { cells, first, previous: start - 1, next: start + length };
}
