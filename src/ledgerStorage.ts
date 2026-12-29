import type { Ledger } from './ledger';

const key = 'baaki.browser-preview.v1';

export async function loadLedger(): Promise<Ledger | null> {
  const data = globalThis.localStorage.getItem(key);
  return data === null ? null : JSON.parse(data) as Ledger;
}

export async function saveLedger(next: Ledger, _previous: Ledger | null) {
  globalThis.localStorage.setItem(key, JSON.stringify(next));
}

export async function stageRestore(ledger: Ledger): Promise<Ledger> {
  return JSON.parse(JSON.stringify(ledger));
}
