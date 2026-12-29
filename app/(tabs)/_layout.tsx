import { categoryWarnings } from '../../src/ledger';
import { pending } from '../../src/bills';
import { syncReminders } from '../../src/reminders';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Dashboard, type LedgerUpdate } from '../../src/Dashboard';
import { ensureBudgets } from '../../src/budget';
import { authenticate, lockAvailable, protectPreviews } from '../../src/devicePrivacy';
import { Icon } from '../../src/Icon';
import { currentDate, dateOffset, suggestLimits, type Ledger, type Profile } from '../../src/ledger';
import { loadLedger, saveLedger } from '../../src/ledgerStorage';
import { Onboarding } from '../../src/Onboarding';
import { openingBalance, period, sampleExpenses, shortcuts } from '../../src/sample';
import { sheetStyles } from '../../src/Sheet';
import { colors, fonts, paceColors } from '../../src/theme';

const sampleDate = '2026-04-20';

function demoLedger(): Ledger {
  const openingDate = '2026-04-01';
  return {
    profile: {
      bills: [{ id: 'sample-recharge', title: 'Recharge', paise: 29_900, category: 'Phone',
        due: '2026-04-25', monthly: false, remind: false }],
      openingBalance, openingDate, resetDay: 1, limit: period.limit, limits: suggestLimits(period.limit),
      hideAmounts: false, appLock: false,
    },
    shortcuts: shortcuts.map((item) => ({ ...item })),
    transactions: sampleExpenses.map(({ day, ...entry }, index) => ({
      ...entry, kind: 'expense', date: dateOffset(openingDate, day - 1), created: sampleExpenses.length - index,
    })),
  };
}

export default function App() {
  const saved = useRef<Ledger | null>(null);
  const writing = useRef(false);
  const authenticating = useRef(false);
  const lastAdvanceAttempt = useRef('');
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState<'april' | 'review' | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockSupported, setLockSupported] = useState(false);
  const [today, setToday] = useState(currentDate);
  const [resume, resync] = useState(0);
  const previousAlerts = useRef<string[] | null>(null);
  const [inAppOnly, setInAppOnly] = useState(false);
  useEffect(() => {
    if (!ledger || demo) return;
    const bills = ledger.profile.billAlerts === false ? [] : pending(ledger);
    const categories = categoryWarnings(ledger, today);
    const alert = previousAlerts.current !== null && categories.some(id => !previousAlerts.current?.includes(id));
    previousAlerts.current = categories;
    let active = true;
    void syncReminders(bills, ledger.profile.logAt, alert).then((ok) => {
      if (active) setInAppOnly(!ok && !!(ledger.profile.logAt || ledger.profile.categoryAlerts || bills.some(bill => bill.remind && bill.due >= today)));
    });
    return () => { active = false; };
  }, [ledger, demo, today, resume]);

  const demoDate = demo === 'review' ? '2026-05-01' : sampleDate;

  useEffect(() => {
    let active = true;
    setBootError('');
    async function boot() {
      try {
        const stored = await loadLedger();
        if (!active) return;
        const loaded = stored ? ensureBudgets(stored, currentDate()) : null;
        if (loaded && loaded !== stored) await saveLedger(loaded, stored);
        const capability = await lockAvailable().catch(() => false);
        if (!active) return;
        saved.current = loaded;
        setLocked(loaded?.profile.appLock === true);
        setLockSupported(capability);
        setLedger(loaded);
        setReady(true);
        if (loaded?.profile.appLock) await protectPreviews(true).catch(() => {});
      } catch {
        if (active) {
          setBootError(Platform.OS === 'web'
            ? 'Browser storage is unavailable. Check this browser’s site settings and retry.'
            : 'Couldn’t open the encrypted ledger. Use the baaki. development build and retry. Existing records are preserved.');
        }
      }
    }
    void boot();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        resync(count => count + 1);
        setToday(currentDate());
        void lockAvailable().then(setLockSupported).catch(() => {});
      } else if (saved.current?.profile.appLock && !authenticating.current) {
        setLocked(true);
      }
    });
    const clock = setInterval(() => setToday(currentDate()), 30_000);
    return () => {
      appState.remove();
      clearInterval(clock);
    };
  }, []);

  const commit = useCallback(async (update: (previous: Ledger | null) => Ledger) => {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      const previous = saved.current;
      const date = demo ? demoDate : currentDate();
      const next = ensureBudgets(update(previous ? ensureBudgets(previous, date) : null), date);
      if (!demo && next !== previous) await saveLedger(next, saved.current);
      saved.current = next;
      setLedger(next);
      return true;
    } catch {
      setError('Couldn’t save this change. Your previous records are intact. Try again.');
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }, [demo, demoDate]);

  function edit(update: LedgerUpdate) {
    return commit((previous) => {
      if (!previous) throw new Error();
      return update(previous);
    });
  }

  useEffect(() => {
    if (ready && ledger && !demo && !busy && lastAdvanceAttempt.current !== today
        && ensureBudgets(ledger, today) !== ledger) {
      lastAdvanceAttempt.current = today;
      void commit((previous) => previous ?? ledger);
    }
  }, [ready, ledger, demo, busy, today, commit]);

  async function changeAppLock(enabled: boolean) {
    if (authenticating.current || writing.current) return;
    authenticating.current = true;
    setError('');
    try {
      if (!await authenticate()) {
        setError('Device authentication was cancelled or unsuccessful.');
        return;
      }
      if (enabled) await protectPreviews(true);
      const updated = await edit((old) => ({ ...old, profile: { ...old.profile, appLock: enabled } }));
      if ((enabled && !updated) || (!enabled && updated)) await protectPreviews(false);
      if (enabled && updated && AppState.currentState !== 'active') setLocked(true);
    } catch {
      setError('Device authentication or screen protection is unavailable. Check your device settings and retry.');
    } finally {
      authenticating.current = false;
    }
  }

  async function unlock() {
    if (authenticating.current) return;
    authenticating.current = true;
    setBusy(true);
    setError('');
    try {
      await protectPreviews(true);
      if (await authenticate()) setLocked(false);
      else setError('Device authentication was cancelled or unsuccessful.');
    } catch {
      setError('Couldn’t use the device screen lock. Check your device settings and retry.');
    } finally {
      authenticating.current = false;
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <SafeAreaView style={styles.gate}>
        <Text accessibilityRole="header" style={styles.wordmark}>baaki<Text style={styles.accent}>.</Text></Text>
        {bootError ? (
          <>
            <Text accessibilityRole="alert" style={styles.description}>{bootError}</Text>
            <Pressable accessibilityRole="button" style={sheetStyles.primary} onPress={() => setAttempt((count) => count + 1)}>
              <Text style={sheetStyles.primaryText}>Retry</Text>
            </Pressable>
          </>
        ) : <ActivityIndicator accessibilityLabel="Opening local ledger" color={paceColors.below} />}
      </SafeAreaView>
    );
  }

  if (locked) {
    return (
      <SafeAreaView style={styles.gate}>
        <Icon name="lock" size={29} color={colors.muted} />
        <Text accessibilityRole="header" style={styles.wordmark}>baaki. is locked</Text>
        <Text style={styles.description}>Use your device screen lock to open your ledger.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.description}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} style={sheetStyles.primary} onPress={() => void unlock()}>
          <Text style={sheetStyles.primaryText}>{busy ? 'Unlocking…' : 'Unlock'}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (!ledger) {
    function finish(profile: Profile) {
      void commit(() => ({ profile, transactions: [], shortcuts: shortcuts.map((item) => ({ ...item })) }));
    }
    return <Onboarding restore={data => commit(previous => {
      if (previous) throw new Error('A ledger already exists');
      return { ...data, profile: { ...data.profile, appLock: false } };
    })} today={today} busy={busy} error={error} onFinish={finish} onDemo={(kind) => {
      const sample = demoLedger();
      saved.current = sample;
      setDemo(kind);
      setError('');
      setLedger(sample);
    }} />;
  }

  return <Dashboard inAppOnly={!demo && inAppOnly} ledger={ledger} date={demo ? demoDate : today} demo={demo !== null} busy={busy} error={error}
    lockSupported={lockSupported} onChange={edit} onLock={changeAppLock} onExitDemo={() => {
      saved.current = null;
      setLedger(null);
      setDemo(null);
      setError('');
    }} />;
}

const styles = StyleSheet.create({
  gate: {
    flex: 1, backgroundColor: colors.background, justifyContent: 'center',
    alignItems: 'center', paddingHorizontal: 28, paddingVertical: 24, gap: 12,
  },
  wordmark: { color: colors.text, fontSize: 28, fontFamily: fonts.strong, textAlign: 'center' },
  accent: { color: paceColors.below },
  description: { color: colors.muted, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, maxWidth: 390, textAlign: 'center' },
});
