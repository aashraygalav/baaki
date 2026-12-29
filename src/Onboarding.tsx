import { BackupControls } from './BackupControls';
import { TickScale } from './TickScale';
import { Icon, categoryIcon } from './Icon';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatMoney, parseAmount, parseNonNegativeAmount, type Category } from './finance';
import { categories, shortDate, suggestLimits, type Profile } from './ledger';
import { scheduleRange } from './budget';
import { parseSchedule, scheduleFields, ScheduleFields } from './ScheduleFields';
import { sheetStyles } from './Sheet';
import { colors, fonts, paceColors } from './theme';

const inputValue = (paise: number) => (paise / 100).toFixed(paise % 100 === 0 ? 0 : 2);

export function Onboarding({ restore, today, busy, error, onFinish, onDemo }: {
  restore: (ledger: import('./ledger').Ledger) => Promise<boolean>;
  today: string;
  busy: boolean;
  error: string;
  onFinish: (profile: Profile) => void;
  onDemo: (kind: 'april' | 'review') => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [balance, setBalance] = useState('');
  const [limit, setLimit] = useState('');
  const [scheduleForm, setScheduleForm] = useState(() => scheduleFields(today));
  const [limits, setLimits] = useState<Partial<Record<Category, string>>>({});
  const [suggestedFor, setSuggestedFor] = useState<number>();
  const [validation, setValidation] = useState('');

  const opening = parseNonNegativeAmount(balance || '0');
  const budget = parseAmount(limit);
  const schedule = parseSchedule(scheduleForm);
  const dates = schedule ? scheduleRange(schedule, today) : null;
  const date = dates && dates.start <= today && today <= dates.end ? dates.start : undefined;
  const allocationValues = categories.map((category) => parseNonNegativeAmount(limits[category] || '0'));
  const allocated = allocationValues.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const remainder = (budget ?? 0) - allocated;

  function next() {
    if (opening === null || budget === null || !date) {
      setValidation('Enter a budget above ₹0, a valid balance, and a schedule that includes today.');
      return;
    }
    setValidation('');
    if (suggestedFor !== budget) {
      const suggested = suggestLimits(budget);
      setLimits(Object.fromEntries(categories.map((category) => [category, inputValue(suggested[category])])));
      setSuggestedFor(budget);
    }
    setStep(2);
  }

  function finish() {
    if (opening === null || budget === null || !date || !schedule || allocationValues.some((value) => value === null) || remainder !== 0) {
      setValidation('Adjust the category limits so they add up to your budget.');
      return;
    }
    setValidation('');
    const amounts = Object.fromEntries(
      categories.map((category, index) => [category, allocationValues[index] ?? 0]),
    ) as Profile['limits'];
    onFinish({
      openingBalance: opening,
      openingDate: date,
      resetDay: schedule.type === 'monthly' ? schedule.day : 1,
      schedule,
      limit: budget,
      limits: amounts,
      hideAmounts: false,
      appLock: false,
    });
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView key={step} style={styles.scroller} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.mast}>
          <Text style={styles.brand}>baaki<Text style={styles.dot}>.</Text></Text>
          <View style={styles.progress}>
            <Text style={styles.meta}>Step {step} of 2</Text>
            <View style={{ width: 64 }}><TickScale fraction={step / 2} ticks={10} /></View>
          </View>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          {step === 1 ? 'Set your budget' : 'Split your budget'}
        </Text>
        <Text style={sheetStyles.paragraph}>
          {step === 1 ? 'How much do you want to spend this period?'
            : `Adjust the suggested amounts to divide ${formatMoney(budget ?? 0)}.`}
        </Text>

        {step === 1 ? (
          <>
            <SetupInput label="Budget limit" value={limit} onChange={setLimit} prominent />
            <ScheduleFields value={scheduleForm} onChange={setScheduleForm} />
            {dates && date && <View style={styles.period}>
              <Icon name="planner" size={16} color={colors.link} />
              <Text style={styles.periodText}>{shortDate(dates.start)} – {shortDate(dates.end)}</Text>
            </View>}
            <SetupInput label="Opening balance" value={balance} onChange={setBalance} />
            <Text style={styles.help}>
              {date ? `Cash and bank balance on ${shortDate(date)}`
                : 'Money you held at the start of your budget period.'}
            </Text>
          </>
        ) : (
          <>
            {categories.map((category) => (
              <View key={category} style={styles.allocation}>
                <Icon name={categoryIcon(category)} size={18} color={colors.muted} />
                <Text style={[styles.label, { flex: 1 }]}>{category}</Text>
                <TextInput style={[sheetStyles.field, styles.allocationInput]} inputMode="decimal"
                  accessibilityLabel={category + ' allocation'} value={limits[category] ?? ''}
                  onChangeText={(value) => setLimits((old) => ({ ...old, [category]: value }))} maxLength={9} />
              </View>
            ))}
            <View style={{ marginTop: 20 }}>
              <TickScale fraction={allocated / (budget || 1)} color={remainder < 0 ? colors.negative : colors.link} />
            </View>
            <Text accessibilityLiveRegion="polite" style={[styles.help, remainder !== 0 && styles.warning]}>
              {remainder === 0 ? 'Your full budget is allocated.'
                : formatMoney(Math.abs(remainder)) + (remainder > 0 ? ' left to allocate' : ' over the budget')}
            </Text>
          </>
        )}

        {validation || error ? <Text accessibilityRole="alert" style={styles.warning}>{validation || error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={step === 1 ? next : finish} style={sheetStyles.primary}>
          <Text style={sheetStyles.primaryText}>{busy ? 'Saving…' : step === 1 ? 'Continue' : 'Open dashboard'}</Text>
        </Pressable>
        {step === 2 ? (
          <Pressable accessibilityRole="button" disabled={busy} style={styles.secondary}
            onPress={() => { setStep(1); setValidation(''); }}>
            <Text style={styles.link}>Back</Text>
          </Pressable>
        ) : (
          <>
            <View style={styles.samples}>
              <Pressable accessibilityRole="button" disabled={busy} style={styles.secondary} onPress={() => onDemo('april')}>
                <Text style={styles.link}>Try the April sample</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} style={styles.secondary} onPress={() => onDemo('review')}>
                <Text style={styles.link}>Try a budget review</Text>
              </Pressable>
            </View>
            <BackupControls busy={busy} restore={restore} />
          </>
        )}
        {Platform.OS === 'web' && (
          <Text style={styles.help}>This preview saves data in your browser. Use sample amounts.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SetupInput({ label, value, onChange, prominent }: {
  label: string; value: string; onChange: (value: string) => void; prominent?: boolean;
}) {
  return (
    <View style={prominent ? styles.limit : styles.field}>
      {!prominent && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.inputRow, prominent && styles.limitRow]}>
        <Text style={[styles.prefix, prominent && styles.rupee]}>₹</Text>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange}
          inputMode="decimal" maxLength={9} placeholder={prominent ? '0' : '0.00'}
          placeholderTextColor={colors.subtle} selectionColor={colors.link}
          style={[styles.input, prominent && styles.large, prominent && value.length > 8 && { fontSize: 32 }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroller: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 480 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28 },
  mast: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 },
  brand: { fontSize: 28, color: colors.text, fontFamily: fonts.strong, letterSpacing: -1 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  meta: { color: colors.muted, fontSize: 13, fontFamily: fonts.medium },
  samples: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', columnGap: 12, marginVertical: 8 },
  limit: { borderBottomWidth: 1, borderColor: colors.ringTrack, paddingBottom: 8 },
  limitRow: { backgroundColor: 'transparent', paddingHorizontal: 0 },
  rupee: { fontSize: 36, color: colors.link },
  large: { fontSize: 40, paddingVertical: 0, fontFamily: fonts.medium, letterSpacing: -1 },
  period: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  periodText: { color: colors.link, fontFamily: fonts.medium, fontSize: 14 },
  dot: { color: paceColors.below },
  title: { fontSize: 32, fontFamily: fonts.medium, letterSpacing: -1, color: colors.text, marginBottom: 8 },
  field: { marginTop: 16, gap: 8 },
  label: { color: colors.text, fontSize: 15, fontFamily: fonts.medium, flexShrink: 1 },
  inputRow: {
    flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 10,
    alignItems: 'center', paddingHorizontal: 12,
  },
  prefix: { color: colors.muted, fontFamily: fonts.regular, fontSize: 18, marginRight: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontFamily: fonts.regular, fontSize: 17, color: colors.text, paddingVertical: 8, fontVariant: ['tabular-nums'] },
  allocation: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    gap: 12, minHeight: 56, borderBottomWidth: 1, borderColor: colors.line,
  },
  allocationInput: { textAlign: 'right', width: 118, paddingHorizontal: 8 },
  help: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 8 },
  warning: { color: colors.warning, fontFamily: fonts.regular, fontSize: 14, marginTop: 8 },
  secondary: { minHeight: 52, justifyContent: 'center', alignItems: 'center' },
  link: { color: colors.muted, fontSize: 13, fontFamily: fonts.medium },
});
