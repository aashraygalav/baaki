const dayMs = 86_400_000;
const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function currentDate(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((value) => String(value).padStart(2, '0')).join('-');
}

export function dateOffset(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + dayMs * days).toISOString().slice(0, 10);
}

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function dateDistance(start: string, end: string) {
  return (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / dayMs;
}

export function shortDate(date: string) {
  return dayFormat.format(new Date(date + 'T00:00:00Z'));
}

export function dateRange(start: string, end: string) {
  const year = (date: string) => date.slice(0, 4);
  return year(start) === year(end)
    ? `${shortDate(start)} – ${shortDate(end)} ${year(end)}`
    : `${shortDate(start)} ${year(start)} – ${shortDate(end)} ${year(end)}`;
}

function resetDate(year: number, month: number, day: number) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function monthlyRange(date: string, resetDay: number) {
  const [year, month] = date.split('-').map(Number);
  const currentMonth = month - 1;
  const startMonth = date >= resetDate(year, currentMonth, resetDay) ? currentMonth : currentMonth - 1;
  const start = resetDate(year, startMonth, resetDay);
  const end = dateOffset(resetDate(year, startMonth + 1, resetDay), -1);
  return { start, end };
}
