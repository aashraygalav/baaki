import { received } from './planning';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { CategoryInfo } from './budget';
import { formatMoney } from './finance';
import { filterError, filterTransactions, type Filters } from './insights';
import type { DatedExpense } from './ledger';
import { Sheet, sheetStyles } from './Sheet';
import { Page } from './Page';
import { colors, fonts } from './theme';

type Row = (entry: DatedExpense) => ReactNode;

export function TransactionList({ entries, renderRow, empty }: {
  entries: readonly DatedExpense[]; renderRow: Row; empty: string;
}) {
  const [count, setCount] = useState(32);
  if (!entries.length) return <Text style={sheetStyles.paragraph}>{empty}</Text>;
  return (
    <>
      {entries.slice(0, count).map(renderRow)}
      {entries.length > count && <Pressable accessibilityRole="button" style={styles.link}
        onPress={() => setCount(count + 32)}><Text style={styles.label}>Show more</Text></Pressable>}
    </>
  );
}

export function TransactionHistory({ entries, categories, filters, onFilter, onBack, onClose, hidden, renderRow }: {
  entries: readonly DatedExpense[]; categories: CategoryInfo[]; filters: Filters; onFilter: (next: Filters) => void;
  onBack?: () => void; onClose: () => void; hidden: boolean; renderRow: Row;
}) {
  const [expanded, setExpanded] = useState(false);
  const problem = filterError(filters);
  const filtered = useMemo(() => filterTransactions(entries, filters), [entries, filters]);
  const hasFilters = Object.values(filters).some(Boolean);
  const totals = filtered.reduce((sum, entry) => {
    sum[entry.kind] += entry.paise - received(entry.shares);
    return sum;
  }, { expense: 0, income: 0 });
  const labels = [
    filters.start && 'From ' + filters.start, filters.end && 'To ' + filters.end,
    filters.kind === 'expense' ? 'Expenses' : filters.kind === 'income' ? 'Income' : '',
    categories.find((category) => category.id === filters.category)?.label,
    filters.method === 'unlabelled' ? 'No payment label' : filters.method,
  ].filter(Boolean);
  const update = (patch: Filters) => onFilter({ ...filters, ...patch });

  function chip(label: string, selected: boolean, select: () => void) {
    return (
      <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
        style={[sheetStyles.chip, selected && sheetStyles.chipSelected]} onPress={select}>
        <Text style={sheetStyles.chipText}>{label}</Text>
      </Pressable>
    );
  }

  const content = (
    <>
      <TextInput accessibilityLabel="Search transactions" value={filters.query ?? ''}
        onChangeText={(query) => update({ query })} placeholder="Search notes and names"
        placeholderTextColor={colors.subtle} style={sheetStyles.field} />
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.link}
          onPress={() => setExpanded(!expanded)}>
          <Text style={styles.label}>{expanded ? 'Hide filters' : 'Filters'}</Text>
        </Pressable>
        {hasFilters && <Pressable accessibilityRole="button" style={styles.link} onPress={() => onFilter({})}>
          <Text style={styles.label}>Clear filters</Text>
        </Pressable>}
      </View>
      {expanded ? (
        <>
          <View style={styles.row}>
            {(['start', 'end'] as const).map((part) => {
              const name = part === 'start' ? 'From' : 'To';
              return <View key={part} style={styles.date}>
                <Text style={styles.label}>{name}</Text>
                <TextInput accessibilityLabel={name + ' date'} value={filters[part] ?? ''} maxLength={10}
                  placeholder="YYYY-MM-DD" placeholderTextColor={colors.subtle} style={sheetStyles.field}
                  onChangeText={(value) => update({ [part]: value })} />
              </View>;
            })}
          </View>
          <Text style={sheetStyles.section}>Type</Text>
          <View style={sheetStyles.chipRow}>
            {chip('All types', !filters.kind, () => update({ kind: undefined, category: undefined }))}
            {chip('Expenses', filters.kind === 'expense', () => update({ kind: 'expense' }))}
            {chip('Income', filters.kind === 'income', () => update({ kind: 'income', category: undefined }))}
          </View>
          {filters.kind !== 'income' && <>
            <Text style={sheetStyles.section}>Category</Text>
            <View style={sheetStyles.chipRow}>
              {chip('All categories', !filters.category, () => update({ category: undefined }))}
              {categories.map(({ id, label, archived }) => chip(label + (archived ? ' · archived' : ''),
                filters.category === id, () => update({ category: id, kind: 'expense' })))}
            </View>
          </>}
          <Text style={sheetStyles.section}>Payment method</Text>
          <View style={sheetStyles.chipRow}>
            {chip('All methods', !filters.method, () => update({ method: undefined }))}
            {(['UPI', 'Cash', 'Card', 'unlabelled'] as const).map((method) =>
              chip(method === 'unlabelled' ? 'No label' : method, filters.method === method, () => update({ method })))}
          </View>
          <Pressable accessibilityRole="button" disabled={!!problem} style={styles.link} onPress={() => setExpanded(false)}>
            <Text style={styles.label}>Show results</Text>
          </Pressable>
        </>
      ) : labels.length ? <Text style={sheetStyles.paragraph}>{labels.join(' · ')}</Text> : null}
      {problem ? <Text accessibilityRole="alert" style={styles.error}>{problem}</Text> : (
        <>
          <View style={styles.totals} accessibilityLiveRegion="polite">
            <Text style={styles.label}>{filtered.length} {filtered.length === 1 ? 'transaction' : 'transactions'}</Text>
            {!hidden && filters.kind !== 'income' && <Text style={styles.total}>{formatMoney(totals.expense)} spent</Text>}
            {!hidden && filters.kind !== 'expense' && <Text style={styles.total}>{formatMoney(totals.income)} income</Text>}
          </View>
          <TransactionList key={JSON.stringify(filters)} entries={filtered} renderRow={renderRow}
            empty={hasFilters ? 'No transactions match these filters.' : 'No transactions yet.'} />
        </>
      )}
    </>
  );
  return onBack
    ? <Page title="Transactions" onBack={onBack}>{content}</Page>
    : <Sheet title="Transactions" onClose={onClose}>{content}</Sheet>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  totals: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
    gap: 8, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.line },
  total: { color: colors.text, fontFamily: fonts.medium, fontSize: 14, fontVariant: ['tabular-nums'] },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-start' },
  label: { color: colors.text, fontFamily: fonts.strong, fontSize: 14 },
  date: { flex: 1, flexBasis: 122, gap: 8 },
  error: { color: colors.warning, fontFamily: fonts.regular, fontSize: 14, marginBottom: 8 },
});
