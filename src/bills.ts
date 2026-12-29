import { isDate, dateOffset } from './dates.ts';
import { sortTransactions, type Ledger } from './ledger.ts';

export type Bill = {
  id: string;
  title: string;
  due: string;
  paise: number;
  category: string;
  remind: boolean;
  monthly: boolean;
  weekly?: boolean;
  anchor?: number;
  previous?: string;
  sequence?: number;
};

export function pending(ledger: Ledger) {
  const recorded = new Set(ledger.transactions.map(entry => entry.id));
  return (ledger.profile.bills ?? []).filter(bill => !recorded.has(bill.id))
    .sort((a, b) => a.due.localeCompare(b.due));
}

export function saveBill(ledger: Ledger, bill: Bill): Ledger {
  if (!isDate(bill.due) || !bill.title.trim() || !Number.isSafeInteger(bill.paise) || bill.paise <= 0
    || ledger.transactions.some(entry => entry.id === bill.id)) throw new Error('Invalid bill');
  const bills = [...(ledger.profile.bills ?? []).filter(item => item.id !== bill.id), bill];
  return { ...ledger, profile: { ...ledger.profile, bills } };
}

export function payBill(ledger: Ledger, id: string, date: string, created: number): Ledger {
  const bill = pending(ledger).find(item => item.id === id);
  if (!bill) return ledger;
  if (!isDate(date) || date < ledger.profile.openingDate) throw new Error('Invalid payment date');
  const { title, category, paise } = bill;
  const updated: Ledger = { ...ledger, transactions: sortTransactions([
    { id, title, category, paise, date, kind: 'expense', created }, ...ledger.transactions,
  ]) };
  return advanceBill(updated, bill);
}

export function skipBill(ledger: Ledger, id: string): Ledger {
  const bill = pending(ledger).find(item => item.id === id);
  if (!bill) return ledger;
  const bills = ledger.profile.bills?.filter(item => item.id !== id);
  return advanceBill({ ...ledger, profile: { ...ledger.profile, bills } }, bill);
}

function advanceBill(updated: Ledger, bill: Bill) {
  const { id } = bill;
  if ((!bill.monthly && !bill.weekly) || updated.profile.bills?.some(item => item.previous === id)) return updated;
  return saveBill(updated, nextOccurrence(bill));
}

export function nextOccurrence(bill: Bill): Bill {
  const { id } = bill;
  const anchor = bill.anchor ?? Number(bill.due.slice(-2));
  const monthEnd = new Date(bill.due + 'T00:00:00Z');
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 2, 0);
  monthEnd.setUTCDate(Math.min(anchor, monthEnd.getUTCDate()));
  const due = bill.weekly ? dateOffset(bill.due, 7) : monthEnd.toISOString().slice(0, 10);
  const sequence = (bill.sequence ?? 0) + 1;
  return { ...bill, due, anchor, previous: id, sequence, id: id.split(':')[0] + ':' + sequence };
}

export function reminderTime(due: string) {
  const [year, month, day] = due.split('-').map(Number);
  return new Date(year, month - 1, day, 9);
}
