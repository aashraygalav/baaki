import { useState } from 'react';
import { getRandomBytesAsync } from 'expo-crypto';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { backupFile, decodeKey, recover, recoveryCode, validateSnapshot, type Snapshot } from './backup';
import { exportFile, importFile } from './backupFiles';
import { stageRestore } from './ledgerStorage';
import { readDashboard, sortTransactions, type Ledger } from './ledger';
import { currentDate } from './dates';
import { sheetStyles as ui } from './Sheet';
import { colors } from './theme';

export function BackupControls({ ledger, restore, busy, demo = false }: {
  demo?: boolean; ledger?: Ledger; restore: (data: Ledger) => Promise<boolean>; busy: boolean;
}) {
  const [key, setKey] = useState('');
  const [file, setFile] = useState('');
  const [preview, show] = useState<Snapshot>();
  const [working, wait] = useState(false);
  const [message, warn] = useState('');
  const [last, remember] = useState('');
  const disabled = busy || working;
  function clear() {
    setKey('');
    setFile('');
    show(undefined);
    warn('');
  }

  async function run(task: () => Promise<void>, problem: string) {
    if (disabled) return;
    wait(true);
    warn('');
    try { await task(); }
    catch { warn(problem); }
    finally { wait(false); }
  }

  function action(label: string, press: () => void, primary = false) {
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={press}
      style={[primary ? ui.primary : ui.chip, { marginVertical: 4, opacity: disabled ? 0.55 : 1 }]}>
      <Text style={primary ? ui.primaryText : ui.chipText}>{label}</Text>
    </Pressable>;
  }
  const info = (data: Ledger) => data.transactions.length + ' transactions · ' +
    (data.profile.bills?.length ?? 0) + ' bill records · ' + (data.profile.goals?.length ?? 0) + ' goals';

  return <View>
    {ledger && <Text style={ui.groupTitle}>Backup and recovery</Text>}
    {preview ? <>
      <Text style={ui.section}>Backup from {new Date(preview.savedAt).toLocaleString('en-IN')}</Text>
      <Text style={ui.paragraph}>{info(preview.ledger)}</Text>
      <Text style={ui.paragraph}>{ledger ? 'This replaces your current ledger (' + info(ledger) + '). Changes since the backup will be lost.' : 'Restore this ledger on this device?'} Your device lock setting stays local.</Text>
      {demo && <Text style={ui.paragraph}>This replaces only the temporary sample. Return to setup to restore a file permanently.</Text>}
      {action(demo ? 'Replace sample' : ledger ? 'Replace current ledger' : 'Confirm restore', () => run(async () => {
        if (await restore(preview.ledger)) {
          clear();
          warn('Backup restored. Check reminders in Settings.');
        } else warn('Restore failed. Your previous records are safe.');
      }, 'Couldn’t restore this ledger. Your previous records are safe.'), true)}
      {action('Cancel restore', clear)}
    </> : file ? <>
      <Text style={ui.section}>Recovery key</Text>
      <TextInput accessibilityLabel="Recovery key" value={key} onChangeText={setKey} autoCorrect={false}
        autoCapitalize="characters" secureTextEntry maxLength={100} autoComplete="off"
        style={ui.field} />
      {action('Preview backup', () => run(async () => {
        const snapshot = recover(file, key);
        snapshot.ledger.transactions = sortTransactions(snapshot.ledger.transactions);
        const staged = await stageRestore(snapshot.ledger);
        readDashboard(staged, currentDate());
        show(validateSnapshot({ ...snapshot, ledger: staged }));
        setKey('');
        setFile('');
      }, 'Check your key and file. A damaged or incompatible backup cannot be opened.'), true)}
      {action('Cancel restore', clear)}
    </> : key && ledger ? <>
      <Text style={ui.section}>Save this recovery key separately</Text>
      <Text selectable style={{ color: colors.text, fontFamily: 'monospace', fontSize: 16, lineHeight: 24 }}>{key}</Text>
      <Text style={ui.paragraph}>Each backup has its own key. Anyone with both can read your records. Losing the key makes this file unrecoverable.</Text>
      {action('Key saved · Export backup', () => run(async () => {
        const savedAt = new Date().toISOString();
        const content = backupFile({ savedAt, ledger }, decodeKey(key), await getRandomBytesAsync(12));
        await exportFile(content, 'baaki-' + savedAt.replace(/[:.]/g, '-') + '.jwe');
        clear();
        remember(new Date(savedAt).toLocaleString('en-IN'));
      }, 'Export cancelled or failed. Keep your previous backup until you verify the new file.'), true)}
      {action('Cancel backup', clear)}
    </> : <>
      {ledger && <Text style={ui.paragraph}>Keep an encrypted file off your phone and save its key separately. You’ll need both to recover your data.</Text>}
      {demo && <Text style={ui.paragraph}>This backup contains sample data only.</Text>}
      {ledger && action('Back up now', () => run(async () => {
        setKey(recoveryCode(await getRandomBytesAsync(32)));
      }, 'Couldn’t generate a key. Try again.'))}
      {!!last && <Text style={ui.paragraph}>{Platform.OS === 'android' ? 'File verified' : 'Export started'} · {last}</Text>}
      {action('Restore backup', () => run(async () => {
        const content = await importFile();
        if (content === null) return;
        if (!content) throw new Error('Empty file');
        setFile(content);
      }, 'Choose a readable backup up to 16 MB.'))}
    </>}
    {working && <Text style={ui.paragraph}>Working…</Text>}
    {!!message && <Text accessibilityLiveRegion="polite" style={ui.paragraph}>{message}</Text>}
  </View>;
}
