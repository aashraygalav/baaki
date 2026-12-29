import { SplitFields } from './SplitFields';
import { validSplit, type Goal, type Share } from './planning';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { type Category, type Expense, type PaymentMethod, parseAmount } from './finance';
import { categories, isDate, type DatedExpense } from './ledger';
import type { CategoryInfo } from './budget';
import { sheetStyles } from './Sheet';
import { colors, fonts } from './theme';

export type ExpenseDraft = Omit<Expense, 'id' | 'day' | 'date' | 'kind'>;
export type EntryDraft = Omit<DatedExpense, 'id' | 'created'>;
const methods: readonly PaymentMethod[] = ['UPI', 'Cash', 'Card'];

export function ExpenseForm({ onSave, initial, shortcut = false, today, start, hidden, busy, goals, categoryList }: {
  onSave: (expense: EntryDraft) => void;
  goals?: Goal[];
  initial?: ExpenseDraft & { goalId?: string; shares?: Share[]; date?: string; kind?: 'income' | 'expense' };
  shortcut?: boolean;
  today: string;
  start: string;
  hidden: boolean;
  busy: boolean;
  categoryList?: readonly CategoryInfo[];
}) {
  const options = categoryList ?? categories.map((id) => ({ id, label: id, archived: false }));
  const activeOptions = options.filter((option) => !option.archived);
  const [amount, setAmount] = useState(initial && !hidden ? (initial.paise / 100).toFixed(initial.paise % 100 ? 2 : 0) : '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<Category>(() => {
    if (initial) return initial.category;
    return activeOptions.find((option) => option.id === 'Other')?.id ?? activeOptions[0]?.id ?? 'Other';
  });
  const [method, setMethod] = useState<PaymentMethod | undefined>(initial?.method);
  const [date, setDate] = useState(initial?.date ?? today);
  const [kind, setKind] = useState(initial?.kind ?? 'expense');
  const [goalId, chooseGoal] = useState(initial?.goalId);
  const [splitOpen, setSplitOpen] = useState(false);
  const [shares, setShares] = useState<Share[]>(initial?.shares ?? []);
  const [submitted, setSubmitted] = useState(false);
  const [details, setDetails] = useState(!!initial || shortcut);
  const paise = initial && hidden && !amount.trim() ? initial.paise : parseAmount(amount);
  const validDate = shortcut || (isDate(date) && date >= start && date <= today);
  const validName = !shortcut || title.trim().length > 0;
  const validCategory = !shortcut || activeOptions.some((option) => option.id === category);

  const splitValid = !shares.length || (kind === 'expense' && validSplit(shares, paise ?? 0, date, today));
  const reserved = goals?.find(item => item.id === goalId)?.saved ?? 0;
  const funding = reserved + (initial?.goalId === goalId ? initial?.paise ?? 0 : 0);
  const validGoal = !goalId || kind === 'income' || (paise ?? 0) <= funding;
  function save() {
    setSubmitted(true);
    if (busy || splitOpen || !validGoal || !splitValid || paise === null || !validDate || !validName || !validCategory) return;
    onSave({
      title: title.trim() || (kind === 'income' ? 'Income' : options.find((option) => option.id === category)?.label ?? category),
      paise, category, method, date, kind, goalId: kind === 'expense' ? goalId : undefined, shares: shares.length ? shares : undefined,
    });
  }

  return (
    <>
      {shortcut ? (
        <>
          <Text style={sheetStyles.section}>Shortcut name</Text>
          <TextInput accessibilityLabel="Shortcut name" placeholder="e.g. Evening chai"
            autoFocus={!initial} placeholderTextColor={colors.subtle} value={title}
            onChangeText={setTitle} maxLength={40} style={sheetStyles.field} />
          {submitted && !validName && (
            <Text accessibilityRole="alert" style={styles.error}>Give this shortcut a name.</Text>
          )}
        </>
      ) : (
        <View style={sheetStyles.chipRow}>
          <Option wide label="Expense" selected={kind === 'expense'} onPress={() => setKind('expense')} />
          <Option wide label="Income" selected={kind === 'income'} onPress={() => setKind('income')} />
        </View>
      )}
      <Text style={sheetStyles.section}>{shortcut ? 'Price' : 'Amount'}</Text>
      <View style={styles.amountRow}>
        <Text style={styles.currency}>₹</Text>
        <TextInput
          autoFocus={!shortcut && !initial}
          accessibilityLabel="Amount in rupees"
          inputMode="decimal"
          returnKeyType={details ? 'done' : 'send'}
          onSubmitEditing={details ? undefined : save}
          secureTextEntry={hidden}
          value={amount}
          onChangeText={setAmount}
          placeholder={initial && hidden ? 'Keep current' : '0.00'}
          placeholderTextColor={colors.subtle}
          maxLength={10}
          style={styles.amount}
        />
      </View>
      {submitted && paise === null && (
        <Text accessibilityRole="alert" style={styles.error}>
          Enter a positive amount with up to two decimal places.
        </Text>
      )}
      {kind === 'expense' && (
        <>
          <Text style={sheetStyles.section}>Category</Text>
          <View style={sheetStyles.chipRow}>
            {options.filter((option) => !option.archived || (!shortcut && option.id === category)).map((option) => (
              <Option key={option.id} label={option.label + (option.archived ? ' · archived' : '')}
                selected={category === option.id} onPress={() => setCategory(option.id)} />
            ))}
          </View>
          {shortcut && !validCategory && <Text style={styles.error}>Pick an active category for this shortcut.</Text>}
        </>
      )}
      {!details && (
        <Pressable accessibilityRole="button" onPress={() => setDetails(true)} style={styles.details}>
          <Text style={styles.detailsText}>{kind === 'income' ? 'Add note, date or payment method' : 'Add note, date, payment or split'}</Text>
        </Pressable>
      )}
      {details && !shortcut && (
        <>
          <Text style={sheetStyles.section}>Note</Text>
          <TextInput accessibilityLabel="Note" placeholder="Optional note" placeholderTextColor={colors.subtle}
            value={title} onChangeText={setTitle} maxLength={60} style={sheetStyles.field} />
          <Text style={sheetStyles.section}>Date</Text>
          <TextInput accessibilityLabel="Date" placeholder="YYYY-MM-DD" placeholderTextColor={colors.subtle}
            value={date} onChangeText={setDate} maxLength={10} style={sheetStyles.field} />
          {submitted && !validDate && (
            <Text accessibilityRole="alert" style={styles.error}>Choose a date from {start} through {today}.</Text>
          )}
        </>
      )}
      {details && <>
        <Text style={sheetStyles.section}>Payment method</Text>
        <View style={sheetStyles.chipRow}>
          {methods.map((option) => (
            <Option key={option} label={option} selected={method === option}
              onPress={() => setMethod(method === option ? undefined : option)} />
          ))}
        </View>
        {!shortcut && !hidden && kind === 'expense' && goals?.some(goal => goal.saved || goal.id === initial?.goalId) && <>
          <Text style={sheetStyles.section}>Pay from savings</Text>
          <View style={sheetStyles.chipRow}>
            {goals.filter(goal => goal.saved || goal.id === initial?.goalId).map(goal =>
              <Option key={goal.id} label={goal.title} selected={goal.id === goalId}
                onPress={() => chooseGoal(goal.id === goalId ? undefined : goal.id)} />)}
          </View>
          {goalId && <Text style={sheetStyles.paragraph}>Up to ₹{funding / 100} will come out of this goal.</Text>}
        </>}
        {submitted && !validGoal && <Text style={styles.error}>The purchase exceeds this goal’s reserve.</Text>}
        {!shortcut && !hidden && kind === 'expense' && <SplitFields shares={shares} change={setShares} adding={splitOpen} setAdding={setSplitOpen}
          today={today} price={paise ?? 0} />}
        {submitted && splitOpen && <Text style={styles.error}>Add the share or cancel the split before saving.</Text>}
        {submitted && !splitValid && <Text style={styles.error}>Check names and shares. Keep the expense date before or on the first repayment, and shares within the expense total.</Text>}
      </>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={save}
        style={({ pressed }) => [sheetStyles.primary, !details && { marginTop: 4 }, pressed && sheetStyles.pressed]}>
        <Text style={sheetStyles.primaryText}>
          {busy ? 'Saving…' : shortcut ? 'Save shortcut' : initial ? 'Save changes' : 'Save ' + kind}
        </Text>
      </Pressable>
    </>
  );
}

function Option({ label, selected, onPress, wide }: { wide?: boolean; label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [sheetStyles.chip, wide && { flex: 1 }, selected && sheetStyles.chipSelected, pressed && sheetStyles.pressed]}>
      <Text style={sheetStyles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  details: { minHeight: 48, marginTop: 4, justifyContent: 'center' },
  detailsText: { fontSize: 14, color: colors.link, fontFamily: fonts.medium },
  amountRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line },
  currency: { color: colors.muted, fontSize: 28, fontFamily: fonts.regular, marginRight: 8 },
  amount: { color: colors.text, fontSize: 40, fontVariant: ['tabular-nums'], fontFamily: fonts.medium, flex: 1, minWidth: 0, minHeight: 56, padding: 0 },
  error: { color: colors.warning, fontFamily: fonts.regular, fontSize: 13, marginTop: 8 },
});
