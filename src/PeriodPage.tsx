import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BudgetBook } from './budget';
import { dateRange } from './dates';
import { Icon } from './Icon';
import { spendingReport, type Report } from './insights';
import type { DatedExpense } from './ledger';
import { Page } from './Page';
import { sheetStyles } from './Sheet';
import { colors, fonts } from './theme';

type Props = {
  title: string;
  book: BudgetBook;
  transactions: DatedExpense[];
  date: string;
  hidden: boolean;
  onReveal: () => void;
  start?: string;
  onPeriod: (start: string) => void;
  controls?: ReactNode;
  note?: string;
  fallback: ReactNode;
  children: (report: Report) => ReactNode;
};

export function PeriodPage({ title, book, transactions, date, start, onPeriod, hidden, onReveal, controls, note, fallback, children }: Props) {
  const [picking, setPicking] = useState(false);
  const ranges = book.periods.filter((range) => range.start <= date);
  const index = ranges.findIndex((item) => item.start === start);
  const position = index < 0 ? ranges.length - 1 : index;
  const range = ranges[position];
  const report = useMemo(() => range && !hidden
    ? spendingReport(transactions, range, date, book.categories) : null,
  [transactions, range, date, book.categories, hidden]);

  if (hidden) return (
    <Page title={title}>
      <Text style={sheetStyles.paragraph}>Amounts and spending charts are hidden.</Text>
      <Pressable accessibilityRole="button" style={sheetStyles.primary} onPress={onReveal}>
        <Text style={sheetStyles.primaryText}>Show amounts</Text>
      </Pressable>
    </Page>
  );
  if (!report) return (
    <Page title={title}>
      <Text style={sheetStyles.paragraph}>There are no budget periods to explore yet.</Text>
      {fallback}
    </Page>
  );

  function changePeriod(next: number) {
    onPeriod(ranges[next].start);
    setPicking(false);
  }

  const header = (
    <>
      {ranges.length > 1 && <View style={styles.selector}>
        <Arrow label="Previous period" disabled={position === 0} onPress={() => changePeriod(position - 1)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Choose budget period" accessibilityState={{ expanded: picking }}
          style={styles.period} onPress={() => setPicking(!picking)}>
          <Text style={styles.date}>{dateRange(range.start, range.end)}</Text>
          <Text style={styles.note}>{note ?? (range.end < date ? 'Completed period' : 'Current period')}</Text>
        </Pressable>
        <Arrow label="Next period" right disabled={position === ranges.length - 1} onPress={() => changePeriod(position + 1)} />
      </View>}
      {!picking && controls}
    </>
  );
  return (
    <Page title={title} pinned={header}
      action={ranges.length === 1 && !picking && <Pressable accessibilityRole="button" accessibilityLabel="Choose budget period"
        accessibilityState={{ expanded: picking }} onPress={() => setPicking(!picking)} style={styles.single}>
        <Text style={styles.note}>{note ?? dateRange(range.start, range.end)}</Text>
        <Icon name="down" size={16} color={colors.muted} />
      </Pressable>} onBack={picking ? () => setPicking(false) : undefined}
      scrollKey={picking ? 'periods' : range.start}>
      {picking ? [...ranges].reverse().map(({ start, end }, i) => (
        <Pressable key={start} accessibilityRole="button" accessibilityState={{ selected: start === range.start }}
          style={[styles.option, start === range.start && styles.selected]} onPress={() => changePeriod(ranges.length - i - 1)}>
          <Text style={styles.label}>{dateRange(start, end)}</Text>
        </Pressable>
      )) : children(report)}
    </Page>
  );
}

export function Arrow({ label, right, disabled, onPress }: {
  label: string; right?: boolean; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.arrow, pressed && styles.selected]}>
    <Icon name={right ? 'right' : 'left'} color={disabled ? colors.ringTrack : colors.text} size={20} />
  </Pressable>;
}

export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && sheetStyles.pressed]} onPress={onPress}>
    <Text style={styles.linkText}>{label}</Text>
    <Icon name="right" size={15} color={colors.link} />
  </Pressable>;
}

const styles = StyleSheet.create({
  single: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '52%' },
  selector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 4 },
  arrow: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  period: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', gap: 4 },
  date: { fontSize: 15, fontFamily: fonts.strong, color: colors.text, textAlign: 'center', flexShrink: 1 },
  option: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 10 },
  selected: { backgroundColor: colors.selected },
  note: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, fontVariant: ['tabular-nums'], flexShrink: 1 },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.strong, flexShrink: 1, fontVariant: ['tabular-nums'] },
  link: { minHeight: 44, flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', gap: 4 },
  linkText: { color: colors.link, fontSize: 14, fontFamily: fonts.strong, flexShrink: 1 },
});
