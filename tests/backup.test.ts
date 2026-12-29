import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createDecipheriv } from 'node:crypto';
import { backupFile, recover, recoveryCode, validateSnapshot, type Snapshot } from '../src/backup.ts';
import { ensureBudgets } from '../src/budget.ts';
import { sampleExpenses, shortcuts, openingBalance, period } from '../src/sample.ts';
import { dateOffset, suggestLimits } from '../src/ledger.ts';

function fixture(): Snapshot {
  const openingDate = '2026-04-01';
  const ledger = ensureBudgets({
    profile: {
      openingBalance, openingDate, resetDay: 1, limit: period.limit, limits: suggestLimits(period.limit),
      hideAmounts: false, appLock: true, logAt: '21:30',
      bills: [{ id: 'phone', title: 'Recharge', due: '2026-04-25', paise: 29900, monthly: true, remind: true, category: 'Phone' }],
      goals: [{ id: 'college', title: 'Study', saved: 1000, target: 8000 }],
    },
    shortcuts: shortcuts.map(item => ({ ...item })),
    transactions: sampleExpenses.map(({ day, ...entry }, index) => ({
      ...entry, kind: 'expense', date: dateOffset(openingDate, day - 1), created: sampleExpenses.length - index,
    })),
  }, '2026-04-20');
  return { ledger, savedAt: '2026-04-20T12:30:10.000Z' };
}

test('encrypted snapshot round trips with only the file and a user-held key', () => {
  const snapshot = fixture();
  const key = randomBytes(32);
  const file = backupFile(snapshot, key, randomBytes(12));
  const restored = recover(file, recoveryCode(key).toLowerCase());
  assert.deepEqual(restored, JSON.parse(JSON.stringify(snapshot)));
  const [header, , nonce, data, tag] = file.split('.');
  const cipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64url'));
  cipher.setAAD(Buffer.from(header));
  cipher.setAuthTag(Buffer.from(tag, 'base64url'));
  const plain = Buffer.concat([cipher.update(Buffer.from(data, 'base64url')), cipher.final()]);
  assert.deepEqual(JSON.parse(plain.toString()), restored);
});

test('wrong keys, tampered ciphertext, damaged files and invalid ledgers are rejected', () => {
  const snapshot = fixture();
  const key = randomBytes(32);
  const code = recoveryCode(key);
  const file = backupFile(snapshot, key, randomBytes(12));
  const parts = file.split('.');
  parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1);
  assert.throws(() => recover(file, recoveryCode(randomBytes(32))));
  assert.throws(() => recover(parts.join('.'), code));
  assert.throws(() => recover(file.slice(0, -5), code));
  assert.throws(() => recover('bad file', code));
  snapshot.ledger.transactions.push(snapshot.ledger.transactions[0]);
  assert.throws(() => validateSnapshot(snapshot));
  snapshot.ledger.transactions.pop();
  snapshot.ledger.profile.bills![0].due = '2026-02-31';
  assert.throws(() => validateSnapshot(snapshot));
  snapshot.ledger.profile.bills = [];
  snapshot.ledger.budgets!.periods[0].limits.Food = -100;
  assert.throws(() => validateSnapshot(snapshot));
});
