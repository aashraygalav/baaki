import { TickScale } from './TickScale';
import { useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { Pressable, Text, View } from 'react-native';
import { useDashboard } from './Dashboard';
import { Field, Choice } from './Fields';
import { parseAmount } from './finance';
import { outstanding, updateGoal, type Goal } from './planning';
import { Link } from './PeriodPage';
import { DetailRow, sheetStyles as ui } from './Sheet';

export function Receivables() {
  const { transactions, amount, entryRow } = useDashboard();
  const open = transactions.filter(entry => entry.shares?.some(share => outstanding(share) > 0));
  if (!open.length) return null;
  return <>
    <Text style={ui.groupTitle}>Friends owe you</Text>
    {open.map(entry => <View key={entry.id}>
      {entryRow(entry)}
      {entry.shares?.filter(share => outstanding(share) > 0).map(share =>
        <DetailRow key={share.name} label={share.name} value={amount(outstanding(share))} />)}
    </View>)}
    <Text style={ui.paragraph}>Tap a purchase to record a repayment.</Text>
  </>;
}

export function Goals() {
  const { ledger, amount, onChange, busy, error, summary } = useDashboard();
  const [active, select] = useState<Goal | null>(null);
  const [title, name] = useState('');
  const [value, change] = useState('');
  const [release, withdraw] = useState(false);
  const [message, warn] = useState('');
  function open(goal: Goal | null, release = false) {
    select(goal);
    change('');
    name('');
    withdraw(release);
    warn('');
  }
  async function save() {
    if (!active) return;
    const paise = parseAmount(value);
    if (!paise || (!active.id && !title.trim())) return warn('Enter a name and a positive amount.');
    const saved = active.saved + (release ? -paise : paise);
    if (active.id && (saved < 0 || saved > active.target || (!release && paise > summary.available))) {
      return warn(release ? 'Release only what you have saved.' : 'Stay within available cash and the remaining target.');
    }
    const goal = active.id ? { ...active, saved } : { id: randomUUID(), title: title.trim(), target: paise, saved: 0 };
    if (await onChange(old => updateGoal(old, goal, summary.available))) open(null);
  }
  return <>
    {ledger.profile.goals?.map(goal => <View key={goal.id} style={{ marginBottom: 16 }}>
      <DetailRow label={goal.title} value={amount(goal.saved) + ' / ' + amount(goal.target)} />
      <TickScale fraction={goal.saved / Math.max(1, goal.target)} />
      <View style={[ui.chipRow, { marginTop: 12 }]}>
        {goal.saved < goal.target && <Choice label="Set aside" selected={active?.id === goal.id && !release} press={() => open(goal)} />}
        {goal.saved > 0 && <Choice label="Release" selected={active?.id === goal.id && release} press={() => open(goal, true)} />}
      </View>
    </View>)}
    {!active && <Link label="New goal" onPress={() => open({ id: '', title: '', target: 0, saved: 0 })} />}
    {active && <>
      {!active.id ? <Field label="Goal name" value={title} change={name} hint="e.g. Laptop" />
        : <DetailRow label={active.title + ' · available cash'} value={amount(summary.available)} />}
      <Field label={!active.id ? 'Target in rupees' : release ? 'Release in rupees' : 'Set aside in rupees'}
        value={value} change={change} numeric />
      <Text style={ui.paragraph}>Setting money aside changes available cash. Your balance and spending stay the same.</Text>
      {!!(message || error) && <Text accessibilityRole="alert" style={ui.paragraph}>{message || error}</Text>}
      <Pressable accessibilityRole="button" style={ui.primary} disabled={busy} onPress={save}>
        <Text style={ui.primaryText}>{!active.id ? 'Create goal' : release ? 'Release money' : 'Reserve money'}</Text>
      </Pressable>
      <Link label="Cancel" onPress={() => open(null)} />
    </>}
  </>;
}
