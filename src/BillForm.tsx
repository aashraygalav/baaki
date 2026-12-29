import { AuroraCard } from './AuroraCard';
import { InkCheckbox } from './InkCheckbox';
import { Field, Choice } from './Fields';
import { useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useDashboard } from './Dashboard';
import { payBill, pending, saveBill, skipBill, reminderTime, type Bill } from './bills';
import { isDate, shortDate } from './ledger';
import { parseAmount } from './finance';
import { Page } from './Page';
import { Link } from './PeriodPage';
import { allowReminders } from './reminders';
import { sheetStyles as ui } from './Sheet';
import { colors, fonts } from './theme';

export function BillForm({ initial, close }: { initial: Partial<Bill> & { due: string }; close: () => void }) {
  const { book, busy, error, onChange, date, demo, ledger } = useDashboard();
  const categories = book.categories.filter(item => !item.archived || item.id === initial.category);
  const [title, name] = useState(initial.title ?? '');
  const [value, change] = useState(initial.paise ? String(initial.paise / 100) : '');
  const [due, select] = useState(initial.due);
  const [category, choose] = useState(initial.category ?? categories.find(item => item.id === 'Other')?.id ?? categories[0].id);
  const [interval, repeat] = useState(initial.weekly ? 'Weekly' : initial.monthly ? 'Monthly' : 'Once');
  const [remind, toggle] = useState(initial.remind ?? true);
  const [message, warn] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirm, confirmDelete] = useState(false);
  const blocked = busy || saving;

  async function save() {
    const paise = parseAmount(value);
    if (!paise || !title.trim()) return warn('Enter a bill name and a positive amount.');
    if (!isDate(due) || (due < date && due !== initial.due)) return warn('Choose today or a future date in YYYY-MM-DD format.');
    setSaving(true);
    try {
      if (remind && ledger.profile.billAlerts !== false && !demo && Platform.OS !== 'web') await allowReminders().catch(() => false);
      const bill = { ...initial, id: initial.id ?? randomUUID(), title: title.trim(), paise, category,
        due, monthly: interval === 'Monthly', weekly: interval === 'Weekly', remind, anchor: due === initial.due ? initial.anchor : undefined };
      if (await onChange(old => saveBill(old, bill))) close();
    } finally { setSaving(false); }
  }

  return <Page title={initial.id ? 'Edit bill' : 'Add bill'} onBack={blocked ? undefined : close}>
    <View style={ui.chipRow}>
      {['Rent', 'Recharge', 'Subscription'].map(label =>
        <Choice key={label} label={label} selected={title === label} press={() => {
          name(label);
          const match = categories.find(item => item.id === (label === 'Rent' ? 'Rent & hostel' : label === 'Recharge' ? 'Phone' : 'Other'));
          if (match) choose(match.id);
        }} />)}
    </View>
    <Field label="Bill name" value={title} change={name} hint="e.g. Spotify" />
    <Field label="Amount in rupees" value={value} change={change} numeric hint="₹0" />
    <Field label="Due date" value={due} change={select} hint="YYYY-MM-DD" />
    <Text style={ui.section}>Category</Text>
    <View style={ui.chipRow}>{categories.map(item =>
      <Choice key={item.id} label={item.label} selected={category === item.id} press={() => choose(item.id)} />)}</View>
    <Text style={ui.section}>Repeat</Text>
    <View style={ui.chipRow}>{['Once', 'Weekly', 'Monthly'].map(label =>
      <Choice key={label} label={label} selected={interval === label} press={() => repeat(label)} />)}</View>
    {interval !== 'Once' && <Text style={ui.paragraph}>The next bill appears when you pay or skip this one.</Text>}
    <InkCheckbox label="Remind me on the due date" value={remind} onValueChange={toggle} />
    <Text style={ui.paragraph}>{!remind ? 'You can still check the due list in Planner.'
      : ledger.profile.billAlerts === false ? 'Turn on bill notifications in Home settings for device reminders.'
      : isDate(due) && due === date && reminderTime(due).getTime() <= Date.now() && !demo ? '9 am has passed. This bill will appear in your due list immediately.'
      : demo || Platform.OS === 'web' ? 'In-app reminders only in this preview.'
      : '9 am local time with notification access. Due bills also appear in the app.'}</Text>
    {!!(message || error) && <Text accessibilityRole="alert" style={styles.warning}>{message || error}</Text>}
    <Pressable accessibilityRole="button" disabled={blocked} style={ui.primary} onPress={save}>
      <Text style={ui.primaryText}>{initial.id ? 'Save changes' : 'Save bill'}</Text>
    </Pressable>
    {initial.id && (initial.monthly || initial.weekly) && <Link label="Skip this occurrence" onPress={async () => {
      if (!blocked && await onChange(old => skipBill(old, initial.id!))) close();
    }} />}
    {initial.id && <Link label={confirm ? 'Confirm cancellation' : 'Cancel bill'} onPress={async () => {
      if (!confirm) return confirmDelete(true);
      if (!blocked && await onChange(old => ({ ...old, profile: { ...old.profile,
        bills: old.profile.bills?.filter(item => item.id !== initial.id) } }))) close();
    }} />}
  </Page>;
}

export function BillRow({ bill, edit }: { bill: Bill; edit: () => void }) {
  const { date, amount, onChange, busy, categoryName, ledger } = useDashboard();
  const [confirm, ask] = useState(false);
  return <AuroraCard compact style={styles.bill}>
    <View style={styles.head}>
      <Text style={[styles.title, { flex: 1 }]}>{bill.title}</Text>
      <Text style={styles.title}>{amount(bill.paise)}</Text>
    </View>
    <Text style={[styles.caption, bill.due < date && styles.warning]}>{bill.due < date ? 'Overdue' : bill.due === date ? 'Due today' : 'Due'} · {shortDate(bill.due)} · {categoryName(bill.category)}{bill.monthly ? ' · Monthly' : bill.weekly ? ' · Weekly' : ''}</Text>
    {ledger.transactions.some(entry => entry.kind === 'expense' && entry.date === date &&
      entry.title.trim().toLowerCase() === bill.title.toLowerCase() && entry.paise === bill.paise) &&
      <Text style={styles.warning}>A matching expense exists today. Check history before paying again.</Text>}
    {confirm && <Text style={ui.paragraph}>Record {amount(bill.paise)} as spent today, {shortDate(date)}?</Text>}
    <View style={styles.row}>
      <Link label={confirm ? 'Cancel' : 'Edit bill'} onPress={() => confirm ? ask(false) : edit()} />
      <Pressable accessibilityRole="button" disabled={busy} style={[ui.chip, confirm && ui.chipSelected]} onPress={async () => {
        if (!confirm) return ask(true);
        if (await onChange(old => payBill(old, bill.id, date, Date.now()))) ask(false);
      }}><Text style={ui.chipText}>{confirm ? 'Confirm payment' : 'Mark paid'}</Text></Pressable>
    </View>
  </AuroraCard>;
}

export function BillList({ selected, edit, exclude }: { selected?: string; exclude?: string; edit: (bill: Bill) => void }) {
  const { ledger, date, inAppOnly, error } = useDashboard();
  const items = pending(ledger).filter(item => selected ? item.due === selected : item.due <= date && item.due !== exclude);
  return <>
    {!selected && items.length > 0 && <Text style={ui.section}>Due & overdue</Text>}
    {items.map(item => <BillRow key={item.id} bill={item} edit={() => edit(item)} />)}
    {selected && items.some(item => item.remind) && inAppOnly && <Text style={ui.paragraph}>Only in-app reminders are available. Check notification access on your device.</Text>}
    {!!error && <Text style={styles.warning}>{error}</Text>}
  </>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  title: { color: colors.text, fontSize: 17, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  row: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 56 },
  caption: { color: colors.muted, marginBottom: 8, fontFamily: fonts.regular, fontSize: 13 },
  warning: { color: colors.warning, fontFamily: fonts.regular, fontSize: 14 },
  bill: { marginVertical: 8 },
});
