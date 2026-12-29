import { gcm } from '@noble/ciphers/aes';
import { bytesToUtf8, utf8ToBytes } from '@noble/ciphers/utils';
import { base32nopad, base64urlnopad } from '@scure/base';
import { validateSchedule, type Schedule } from './budget.ts';
import { isDate } from './dates.ts';
import type { Ledger } from './ledger.ts';

// Compact JWE with a direct 256-bit recovery key (RFC 7516).
const header = base64urlnopad.encode(utf8ToBytes(JSON.stringify({ alg: 'dir', enc: 'A256GCM', typ: 'baaki-v1' })));
const aad = utf8ToBytes(header);
export const maxBytes = 16 * 1024 * 1024;
export type Snapshot = { savedAt: string; ledger: Ledger };

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid backup');
}

function number(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function limits(value: Record<string, number>) {
  check(value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(number));
}

function schedule(value: Schedule) {
  check(['monthly', 'weekly', 'custom'].includes(value.type) && validateSchedule(value));
}

function unique(items: { id: string }[]) {
  check(Array.isArray(items) && items.every(item => typeof item.id === 'string' && item.id.length > 0)
    && new Set(items.map(item => item.id)).size === items.length);
}

export function validateSnapshot(data: Snapshot) {
  check(new Date(data.savedAt).toISOString() === data.savedAt);
  const { profile, transactions, shortcuts, budgets } = data.ledger;
  check(isDate(profile.openingDate) && profile.openingDate >= '1900-01-01' && Number.isSafeInteger(profile.openingBalance) && number(profile.limit)
    && Number.isInteger(profile.resetDay) && profile.resetDay >= 1 && profile.resetDay <= 31
    && typeof profile.hideAmounts === 'boolean' && typeof profile.appLock === 'boolean');
  for (const flag of [profile.billAlerts, profile.categoryAlerts]) check(flag === undefined || typeof flag === 'boolean');
  if (profile.schedule) schedule(profile.schedule);
  limits(profile.limits);
  unique(transactions);
  unique(shortcuts);
  unique(profile.bills ?? []);
  unique(profile.goals ?? []);
  for (const item of [...transactions, ...shortcuts, ...(profile.bills ?? [])]) {
    check(typeof item.title === 'string' && typeof item.category === 'string' && number(item.paise) && item.paise > 0);
  }
  for (const item of transactions) {
    check(isDate(item.date) && item.date >= profile.openingDate && number(item.created) && ['expense', 'income'].includes(item.kind));
    let total = 0;
    for (const share of item.shares ?? []) {
      check(typeof share.name === 'string' && number(share.owed) && Array.isArray(share.receipts));
      let paid = 0;
      for (const receipt of share.receipts) {
        check(isDate(receipt.date) && receipt.date >= item.date && number(receipt.paise));
        paid += receipt.paise;
      }
      check(paid <= share.owed);
      total += share.owed;
    }
    check(total <= item.paise);
  }
  for (const bill of profile.bills ?? []) {
    check(isDate(bill.due) && typeof bill.remind === 'boolean' && typeof bill.monthly === 'boolean'
      && (bill.weekly === undefined || typeof bill.weekly === 'boolean') && !(bill.monthly && bill.weekly));
  }
  for (const goal of profile.goals ?? []) check(typeof goal.title === 'string' && number(goal.saved) && number(goal.target));
  if (profile.logAt !== undefined) check(/^([01]\d|2[0-3]):[0-5]\d$/.test(profile.logAt));
  if (budgets !== undefined) {
    check(budgets && typeof budgets === 'object' && !Array.isArray(budgets.reviews));
    schedule(budgets.schedule);
    limits(budgets.base);
    unique(budgets.categories);
    check(budgets.categories.every(item => typeof item.label === 'string'));
    check(budgets.categories.some(category => !category.archived));
    check(Array.isArray(budgets.periods) && budgets.periods.length > 0);
    let last = '';
    for (const period of budgets.periods) {
      check(isDate(period.start) && period.start >= '1900-01-01' && isDate(period.end) && period.start > last && period.start <= period.end);
      limits(period.limits);
      last = period.end;
    }
    if (budgets.next) {
      check(isDate(budgets.next.from) && budgets.next.from > last);
      schedule(budgets.next.schedule);
      if (budgets.next.schedule.type === 'custom') check(budgets.next.schedule.start === budgets.next.from);
    }
    if (budgets.draft) {
      const draft = budgets.draft;
      check(isDate(draft.period) && typeof draft.total === 'string' && typeof draft.reuse === 'boolean'
        && Object.values(draft.limits).every(value => typeof value === 'string'));
    }
    for (const review of Object.values(budgets.reviews)) {
      check(review.kind === 'fresh' || (['carry', 'reserve'].includes(review.kind) && number(review.amount)));
    }
  }
  return data;
}

export function backupFile(snapshot: Snapshot, key: Uint8Array, nonce: Uint8Array) {
  check(key.length === 32 && nonce.length === 12);
  const encrypted = gcm(key, nonce, aad).encrypt(utf8ToBytes(JSON.stringify(validateSnapshot(snapshot))));
  const file = [header, '', base64urlnopad.encode(nonce), base64urlnopad.encode(encrypted.slice(0, -16)),
    base64urlnopad.encode(encrypted.slice(-16))].join('.');
  check(file.length <= maxBytes);
  return file;
}

export function recoveryCode(key: Uint8Array) {
  return base32nopad.encode(key).match(/.{4}/g)!.join('-');
}

export function decodeKey(code: string) {
  const key = base32nopad.decode(code.toUpperCase().replace(/[\s-]/g, ''));
  check(key.length === 32);
  return key;
}

export function recover(file: string, code: string): Snapshot {
  check(file.length <= maxBytes);
  const parts = file.trim().split('.');
  check(parts.length === 5 && parts[0] === header && parts[1] === '');
  const key = decodeKey(code);
  const [nonce, encrypted, tag] = parts.slice(2).map(value => base64urlnopad.decode(value));
  check(nonce.length === 12 && tag.length === 16);
  const data = new Uint8Array(encrypted.length + tag.length);
  data.set(encrypted);
  data.set(tag, encrypted.length);
  const plain = gcm(key, nonce, aad).decrypt(data);
  return validateSnapshot(JSON.parse(bytesToUtf8(plain)));
}
