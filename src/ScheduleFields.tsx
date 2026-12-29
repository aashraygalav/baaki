import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { validateSchedule, type Schedule } from './budget';
import { sheetStyles } from './Sheet';
import { colors, fonts } from './theme';

export type ScheduleForm = { type: Schedule['type']; day: string; weekday: number; start: string; end: string };
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const typeLabels = { monthly: 'Monthly', weekly: 'Weekly', custom: 'Custom' };

export function scheduleFields(date: string, initial?: Schedule): ScheduleForm {
  return {
    type: initial?.type ?? 'monthly', day: String(initial?.type === 'monthly' ? initial.day : 1),
    weekday: initial?.type === 'weekly' ? initial.weekday : 1,
    start: initial?.type === 'custom' ? initial.start : date, end: initial?.type === 'custom' ? initial.end : date,
  };
}

export function parseSchedule(form: ScheduleForm) {
  const schedule: Schedule = form.type === 'monthly' ? { type: 'monthly', day: Number(form.day) }
    : form.type === 'weekly' ? { type: 'weekly', weekday: form.weekday }
    : { type: 'custom', start: form.start.trim(), end: form.end.trim() };
  return validateSchedule(schedule) ? schedule : null;
}

export function describeSchedule(schedule: Schedule) {
  if (schedule.type === 'monthly') return `Monthly · day ${schedule.day}`;
  if (schedule.type === 'weekly') return `Weekly · ${weekdays[schedule.weekday]}`;
  return 'Custom dates';
}

export function ScheduleFields({ value, onChange }: { value: ScheduleForm; onChange: (value: ScheduleForm) => void }) {
  return (
    <>
      <Text style={sheetStyles.section}>Budget schedule</Text>
      <View style={sheetStyles.chipRow}>
        {(['monthly', 'weekly', 'custom'] as const).map((type) => (
          <BudgetChoice wide key={type} label={typeLabels[type]} selected={value.type === type}
            onPress={() => onChange({ ...value, type })} />
        ))}
      </View>
      {value.type === 'monthly' && (
        <View style={styles.reset}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Monthly reset day</Text>
            <Text style={styles.help}>Short months use the last day</Text>
          </View>
          <View style={{ width: 64 }}>
            <BudgetInput label="Monthly reset day" value={value.day} onChange={(day) => onChange({ ...value, day })}
              inputMode="numeric" maxLength={2} />
          </View>
        </View>
      )}
      {value.type === 'weekly' && (
        <>
          <Text style={sheetStyles.section}>Reset weekday</Text>
          <View style={sheetStyles.chipRow}>
            {weekdays.map((label, weekday) => <BudgetChoice key={label} label={label}
              selected={value.weekday === weekday} onPress={() => onChange({ ...value, weekday })} />)}
          </View>
        </>
      )}
      {value.type === 'custom' && (
        <>
          <Text style={sheetStyles.section}>Start date</Text>
          <BudgetInput label="Start date" value={value.start} onChange={(start) => onChange({ ...value, start })}
            placeholder="YYYY-MM-DD" maxLength={10} />
          <Text style={sheetStyles.section}>End date</Text>
          <BudgetInput label="End date" value={value.end} onChange={(end) => onChange({ ...value, end })}
            placeholder="YYYY-MM-DD" maxLength={10} />
        </>
      )}
    </>
  );
}

export function BudgetInput({ label, value, onChange, inputMode, maxLength, placeholder, hidden }: {
  label: string; value: string; onChange: (text: string) => void; inputMode?: 'numeric' | 'decimal';
  maxLength?: number; placeholder?: string; hidden?: boolean;
}) {
  return <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} inputMode={inputMode}
    maxLength={maxLength} placeholder={placeholder} placeholderTextColor={colors.subtle}
    secureTextEntry={hidden} style={sheetStyles.field} />;
}

export function BudgetChoice({ label, selected, onPress, wide }: { wide?: boolean; label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={[sheetStyles.chip, wide && { flex: 1, paddingHorizontal: 4 }, selected && sheetStyles.chipSelected]}>
    <Text style={sheetStyles.chipText}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  reset: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.medium },
  help: { color: colors.subtle, fontFamily: fonts.regular, fontSize: 13, marginTop: 4 },
});
