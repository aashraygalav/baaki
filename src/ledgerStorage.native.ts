import { getRandomBytesAsync } from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { defaultDatabaseDirectory, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { DatedExpense, Ledger, Profile } from './ledger';
import type { Shortcut } from './finance';
import type { BudgetBook } from './budget';

const databaseName = 'baaki-ledger.db';
const keyName = 'baaki.ledger.key.v1';
const budgetSchema = `CREATE TABLE budget_state (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), data TEXT NOT NULL);
  PRAGMA user_version = 2;`;
const ledgerSchema = `CREATE TABLE profile (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), data TEXT NOT NULL);
  CREATE TABLE transactions (id TEXT PRIMARY KEY, date TEXT NOT NULL, created INTEGER NOT NULL, data TEXT NOT NULL);
  CREATE INDEX transactions_by_date ON transactions(date DESC, created DESC);
  CREATE TABLE shortcuts (id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
  ${budgetSchema}`;
let opened: Promise<SQLiteDatabase> | undefined;

async function initialize() {
  let key = await SecureStore.getItemAsync(keyName);
  const fileDirectory = defaultDatabaseDirectory.startsWith('file:')
    ? defaultDatabaseDirectory : 'file://' + defaultDatabaseDirectory;
  if (key === null && new File(fileDirectory, databaseName).exists) {
    throw new Error('The device key for this ledger is unavailable. Existing data was left in place.');
  }

  if (key === null) {
    const bytes = await getRandomBytesAsync(32);
    key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(keyName, key, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }

  if (!/^[a-f0-9]{64}$/.test(key)) {
    throw new Error('The device key could not be read. Existing data was left in place.');
  }

  const db = await openDatabaseAsync(databaseName);
  try {
    const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
    if (!cipher?.cipher_version) {
      throw new Error('Open baaki. in its Android development build to use the encrypted ledger.');
    }
    // SQLCipher uses a validated 32-byte raw key. Other values always use bound parameters.
    await db.execAsync(`PRAGMA key = "x'${key}'"`);
    const schema = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (!schema || schema.user_version > 2) {
      throw new Error('This ledger needs a newer version of baaki.');
    }
    if (schema.user_version === 0) await atomic(db, () => db.execAsync(ledgerSchema));
    else if (schema.user_version === 1) await atomic(db, () => db.execAsync(budgetSchema));
    return db;
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

function database() {
  opened ??= initialize().catch((error) => {
    opened = undefined;
    throw error;
  });
  return opened;
}

async function atomic(db: SQLiteDatabase, write: () => Promise<void>) {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    await write();
    await db.execAsync('COMMIT');
  } catch (error) {
    await db.execAsync('ROLLBACK').catch(() => {});
    throw error;
  }
}

type DataRow = { data: string };

export async function loadLedger(): Promise<Ledger | null> {
  return readRows(await database());
}

async function readRows(db: SQLiteDatabase): Promise<Ledger | null> {
  const row = await db.getFirstAsync<DataRow>('SELECT data FROM profile WHERE singleton = 1');
  if (!row) return null;
  const expenses = await db.getAllAsync<DataRow>('SELECT data FROM transactions ORDER BY date DESC, created DESC, id DESC');
  const shortcuts = await db.getAllAsync<DataRow>('SELECT data FROM shortcuts ORDER BY position');
  const budget = await db.getFirstAsync<DataRow>('SELECT data FROM budget_state WHERE singleton = 1');
  return {
    profile: JSON.parse(row.data) as Profile,
    transactions: expenses.map((entry) => JSON.parse(entry.data) as DatedExpense),
    shortcuts: shortcuts.map((entry) => JSON.parse(entry.data) as Shortcut),
    budgets: budget ? JSON.parse(budget.data) as BudgetBook : undefined,
  };
}

export async function saveLedger(next: Ledger, previous: Ledger | null) {
  return writeRows(await database(), next, previous);
}

export async function stageRestore(ledger: Ledger) {
  const db = await openDatabaseAsync(':memory:', { useNewConnection: true });
  try {
    await db.execAsync(ledgerSchema);
    await writeRows(db, ledger, null);
    const preview = await readRows(db);
    if (!preview) throw new Error('Empty restore');
    return preview;
  } finally {
    await db.closeAsync();
  }
}

async function writeRows(db: SQLiteDatabase, next: Ledger, previous: Ledger | null) {
  await atomic(db, async () => {
    if (next.profile !== previous?.profile) {
      await db.runAsync(
        'INSERT INTO profile (singleton, data) VALUES (1, ?) ON CONFLICT(singleton) DO UPDATE SET data = excluded.data',
        JSON.stringify(next.profile),
      );
    }
    if (next.budgets && next.budgets !== previous?.budgets) {
      await db.runAsync(
        'INSERT INTO budget_state (singleton, data) VALUES (1, ?) ON CONFLICT(singleton) DO UPDATE SET data = excluded.data',
        JSON.stringify(next.budgets),
      );
    }
    if (!next.budgets && previous?.budgets) await db.execAsync('DELETE FROM budget_state');
    if (next.transactions !== previous?.transactions) {
      const old = new Map(previous?.transactions.map((entry) => [entry.id, entry]));
      for (const entry of next.transactions) {
        if (old.get(entry.id) !== entry) {
          await db.runAsync(
            `INSERT INTO transactions (id, date, created, data) VALUES (?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET date = excluded.date, created = excluded.created, data = excluded.data`,
            entry.id, entry.date, entry.created, JSON.stringify(entry),
          );
        }
        old.delete(entry.id);
      }
      for (const id of old.keys()) await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
    }
    if (next.shortcuts !== previous?.shortcuts) {
      const old = new Map(previous?.shortcuts.map((shortcut, position) => [shortcut.id, { shortcut, position }]));
      for (const [position, shortcut] of next.shortcuts.entries()) {
        const was = old.get(shortcut.id);
        if (was?.shortcut !== shortcut || was.position !== position) {
          await db.runAsync(
            `INSERT INTO shortcuts (id, position, data) VALUES (?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET position = excluded.position, data = excluded.data`,
            shortcut.id, position, JSON.stringify(shortcut),
          );
        }
        old.delete(shortcut.id);
      }
      for (const id of old.keys()) await db.runAsync('DELETE FROM shortcuts WHERE id = ?', id);
    }
  });
}
