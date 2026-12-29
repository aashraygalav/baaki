import { InkCheckbox } from './InkCheckbox';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Field } from './Fields';
import { allowReminders, testReminder } from './reminders';
import { sheetStyles as ui } from './Sheet';
import type { Profile } from './ledger';

export function ReminderSettings({ profile, save, demo, busy, inAppOnly }: {
  profile: Profile; save: (patch: Partial<Profile>) => Promise<boolean>;
  demo: boolean; busy: boolean; inAppOnly: boolean;
}) {
  const [time, setTime] = useState(profile.logAt ?? '21:00');
  const [requesting, block] = useState(false);
  const [message, warn] = useState('');
  const preview = demo || Platform.OS === 'web';
  async function update(patch: Partial<Profile>, ask: boolean) {
    block(true);
    warn('');
    try {
      if (ask && !preview) await allowReminders().catch(() => false);
      await save(patch);
    } finally { block(false); }
  }
  const options = [
    { label: 'Bill notifications', enabled: profile.billAlerts !== false, patch: { billAlerts: profile.billAlerts === false } },
    { label: 'When a category reaches 80%', enabled: !!profile.categoryAlerts, patch: { categoryAlerts: !profile.categoryAlerts } },
    { label: 'Daily logging reminder', enabled: !!profile.logAt, patch: { logAt: profile.logAt ? undefined : time } },
  ];
  return <>
    <Text style={ui.groupTitle}>Reminders</Text>
    {options.map(item => <InkCheckbox key={item.label} label={item.label} disabled={busy || requesting} value={item.enabled}
        onValueChange={() => {
          if (item.patch.logAt && !validTime(time)) return warn('Use a 24-hour time, like 21:00.');
          void update(item.patch, !item.enabled);
        }} />)}
    {profile.logAt && <>
      <Field label="Daily time (HH:MM)" value={time} change={setTime} />
      {time !== profile.logAt && <Text accessibilityRole="button" style={ui.section} onPress={() => {
        if (!validTime(time)) return warn('Use a 24-hour time, like 21:00.');
        if (!busy && !requesting) void update({ logAt: time }, true);
      }}>Save time</Text>}
    </>}
    {Platform.OS !== 'web' && <Pressable accessibilityRole="button" disabled={busy || requesting} style={ui.chip}
      onPress={async () => {
        block(true);
        try {
          const scheduled = await testReminder();
          warn(scheduled ? 'Test scheduled. Check your notifications in 10 seconds.'
            : 'Notifications are blocked. Enable them in Android settings and try again.');
        } catch { warn('Couldn’t schedule the test. Check notification access.'); }
        finally { block(false); }
      }}><Text style={ui.chipText}>Test reminder in 10 seconds</Text></Pressable>}
    {!!message && <Text style={ui.paragraph}>{message}</Text>}
    <Text style={ui.paragraph}>{preview ? 'In this preview, reminders appear on Home. The daily reminder appears if you haven’t logged any spending.'
      : inAppOnly ? 'Using in-app reminders. Check device notification access.' : 'Bills can also be muted individually in Planner.'}</Text>
  </>;
}

function validTime(time: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}
