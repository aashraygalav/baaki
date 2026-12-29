import type { Category, Expense, Period, Shortcut } from './finance';

export const period = {
  limit: 600_000,
  days: 30,
  today: 20,
} satisfies Period;

export const openingBalance = 610_000;
export const reserved = 50_000;

export const allocations: ReadonlyArray<{ category: Category; limit: number }> = [
  { category: 'Food', limit: 210_000 },
  { category: 'Travel', limit: 90_000 },
  { category: 'Rent & hostel', limit: 150_000 },
  { category: 'Study', limit: 60_000 },
  { category: 'Phone', limit: 30_000 },
  { category: 'Other', limit: 60_000 },
];

export const shortcuts = [
  { id: 'chai', title: 'Chai', paise: 4_000, category: 'Food', method: 'UPI' },
  { id: 'bus', title: 'Bus', paise: 2_000, category: 'Travel', method: 'Cash' },
  { id: 'lunch', title: 'Lunch', paise: 9_000, category: 'Food', method: 'UPI' },
] as const satisfies ReadonlyArray<Shortcut>;

const history: ReadonlyArray<[string, Category, number]> = [
  ['Canteen', 'Food', 100],
  ['Course reader', 'Study', 240],
  ['Bus pass top-up', 'Travel', 40],
  ['Lunch', 'Food', 150],
  ['Groceries', 'Food', 85],
  ['Lab supplies', 'Study', 485],
  ['Bus', 'Travel', 40],
  ['Dinner', 'Food', 120],
  ['Lunch', 'Food', 60],
  ['Groceries', 'Food', 310],
  ['Canteen', 'Food', 70],
  ['Hostel deposit', 'Rent & hostel', 480],
  ['Travel top-up', 'Travel', 50],
  ['Lunch', 'Food', 90],
  ['Mobile recharge', 'Phone', 280],
  ['Groceries', 'Food', 460],
  ['Bus pass top-up', 'Travel', 110],
  ['Canteen', 'Food', 30],
  ['Laundry and supplies', 'Other', 320],
];

export const sampleExpenses: readonly Expense[] = [
  { id: 'canteen', day: 20, title: 'Canteen', category: 'Food', paise: 8_500, method: 'UPI' },
  { id: 'printouts', day: 20, title: 'Printouts', category: 'Study', paise: 3_500, method: 'Cash' },
  { id: 'market', day: 20, title: 'Market', category: 'Other', paise: 32_000 },
  ...history.map(([title, category, rupees], index) => ({
    id: 'sample-' + (index + 1),
    day: index + 1,
    title,
    category,
    paise: rupees * 100,
  })).reverse(),
];
