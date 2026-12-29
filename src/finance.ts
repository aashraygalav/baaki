export type Category = string;
export type PaymentMethod = 'UPI' | 'Cash' | 'Card';

export type Expense = {
  id: string;
  title: string;
  paise: number;
  day: number;
  category: Category;
  method?: PaymentMethod;
  kind?: 'expense' | 'income';
  date?: string;
};

export type Shortcut = Omit<Expense, 'day' | 'kind' | 'date'>;

export type Period = {
  limit: number;
  days: number;
  today: number;
};

export type Pace = 'below' | 'on' | 'above';

export function plannedThrough(limit: number, day: number, days: number) {
  return Math.round((limit * day) / days);
}

export function paceAt(actual: number, planned: number) {
  const difference = actual - planned;
  const status: Pace = difference < 0 ? 'below' : difference > 0 ? 'above' : 'on';
  return { difference, status };
}

export function summarize(
  expenses: readonly Expense[],
  period: Period,
  openingBalance: number,
  reserved: number,
) {
  const perDay = Array<number>(period.today + 1).fill(0);
  const byCategory: Record<Category, number> = Object.create(null);

  for (const expense of expenses) {
    if (expense.day < 1 || expense.day > period.today) continue;
    if (expense.kind === 'income') continue;
    perDay[expense.day] += expense.paise;
    byCategory[expense.category] = (byCategory[expense.category] ?? 0) + expense.paise;
  }

  let spent = 0;
  const cumulative = perDay.map((amount) => {
    spent += amount;
    return spent;
  });
  const planned = plannedThrough(period.limit, period.today, period.days);
  const income = expenses.reduce((sum, entry) => (
    entry.kind === 'income' && entry.day >= 1 && entry.day <= period.today ? sum + entry.paise : sum
  ), 0);
  const balance = openingBalance + income - spent;

  return {
    cumulative,
    byCategory,
    spent,
    planned,
    pace: paceAt(spent, planned),
    balance,
    available: balance - reserved,
    budgetLeft: period.limit - spent,
    daysLeft: period.days - period.today + 1,
  };
}

const rupeeFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function formatMoney(paise: number, hidden = false) {
  if (hidden) return '••••';
  const absolute = Math.abs(paise);
  const rupees = rupeeFormat.format(Math.floor(absolute / 100));
  const remainder = absolute % 100;
  const decimals = remainder ? '.' + String(remainder).padStart(2, '0') : '';
  return (paise < 0 ? '−₹' : '₹') + rupees + decimals;
}

export function parseAmount(text: string): number | null {
  const paise = parseNonNegativeAmount(text);
  return paise !== null && paise > 0 ? paise : null;
}

export function parseNonNegativeAmount(text: string): number | null {
  const match = /^([0-9]{1,6})(?:\.([0-9]{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function paceLabel({ difference, status }: ReturnType<typeof paceAt>) {
  if (status === 'on') return 'On pace';
  return formatMoney(Math.abs(difference)) + ' ' + status + ' pace';
}
