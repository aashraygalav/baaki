import { Icon } from '../../src/Icon';
import { AuroraCard } from '../../src/AuroraCard';
import { Goals, Receivables } from '../../src/Goals';
import { goalTotal } from '../../src/planning';
import { BillForm, BillList } from '../../src/BillForm';
import { pending, type Bill } from '../../src/bills';
import { dateDistance } from '../../src/dates';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useDashboard } from '../../src/Dashboard';
import { Arrow, Link, PeriodPage } from '../../src/PeriodPage';
import { DetailRow, sheetStyles } from '../../src/Sheet';
import { dateOffset, shortDate } from '../../src/dates';
import { formatMoney } from '../../src/finance';
import { calendarPage, filterTransactions, type Filters, type Report } from '../../src/insights';
import { TransactionHistory, TransactionList } from '../../src/TransactionHistory';
import { colors, fonts } from '../../src/theme';

export default function PlannerScreen() {
  const { book, transactions, date, period, hidden, toggleAmounts, entryRow } = useDashboard();
  const [selection, select] = useState<{ start?: string; day?: number }>({});
  const [draft, edit] = useState<(Partial<Bill> & { due: string }) | null>(null);
  const [filters, setFilters] = useState<Filters | null>(null);
  if (draft && !hidden) return <BillForm initial={draft} close={() => edit(null)} />;
  if (filters && !hidden) {
    const back = () => setFilters(null);
    return <TransactionHistory entries={transactions} categories={book.categories} filters={filters} onFilter={setFilters}
      hidden={hidden} onBack={back} onClose={back} renderRow={entryRow} />;
  }
  const ahead = selection.start === period?.start && (selection.day ?? 0) > (period?.days ?? 0);
  return (
    <PeriodPage title="Planner" note={ahead ? 'Planning beyond this budget' : undefined} book={book} transactions={transactions} date={date} hidden={hidden}
      onReveal={toggleAmounts} start={selection.start} onPeriod={(start) => select({ start })}
      fallback={<><BillList edit={edit} /><Link label="Add bill" onPress={() => edit({ due: date })} /><Plans /></>}>
      {(report) => <PlannerMonth edit={edit} report={report} onHistory={setFilters}
        day={selection.start === report.period.start ? selection.day ?? report.period.today : report.period.today}
        pickDay={(day) => select({ start: report.period.start, day })} />}
    </PeriodPage>
  );
}

function PlannerMonth({ edit, report, onHistory, day, pickDay }: {
  edit: (bill: Partial<Bill> & { due: string }) => void;
  report: Report; onHistory: (filters: Filters) => void; day: number; pickDay: (day: number) => void;
}) {
  const { entryRow, ledger, date: today } = useDashboard();
  const { period } = report;
  const bills = pending(ledger);
  const nextBill = period.end >= today ? bills.find(bill => bill.due >= period.start) : undefined;
  const date = dateOffset(period.start, day - 1);
  const filter = { ...report.filter, start: date, end: date };
  const rows = filterTransactions(report.purchases, filter);
  return (
    <>
      {nextBill && (
        <Pressable accessibilityRole="button" accessibilityLabel={nextBill.due === date ? `Edit ${nextBill.title}` : `Show ${nextBill.title} on ${shortDate(nextBill.due)}`}
          onPress={() => nextBill.due === date ? edit(nextBill) : pickDay(dateDistance(period.start, nextBill.due) + 1)}
          style={({ pressed }) => [styles.nextBill, pressed && sheetStyles.pressed]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.note, nextBill.due < today && { color: colors.warning }]}>
              {nextBill.due < today ? 'Overdue' : nextBill.due === today ? 'Due today' : 'Next bill'} · {shortDate(nextBill.due)}
            </Text>
            <Text style={styles.label} numberOfLines={1}>{nextBill.title}</Text>
          </View>
          <Text style={styles.label}>{formatMoney(nextBill.paise)}</Text>
          <Icon name={nextBill.due === date ? "edit" : "right"} size={16} color={colors.muted} />
        </Pressable>
      )}
      <Calendar report={report} day={day} onDay={pickDay} bills={bills} />
      <View style={[styles.selector, styles.selectedDay]}>
        <Arrow label="Previous day" disabled={day <= 1} onPress={() => pickDay(day - 1)} />
        <Text accessibilityLiveRegion="polite" style={styles.date}>{date === today ? 'Today · ' : ''}{shortDate(date)}</Text>
        <Arrow label="Next day" right disabled={period.end < today && day >= period.days} onPress={() => pickDay(day + 1)} />
      </View>
      <BillList selected={date} edit={edit} />
      {date >= today && <View style={styles.dayActions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Add bill" onPress={() => edit({ due: date })}
          style={({ pressed }) => [styles.add, pressed && sheetStyles.pressed]}>
          <Icon name="add" size={18} color={colors.onAction} />
          <Text style={styles.addText}>Add bill</Text>
        </Pressable>
        {date !== today && <Link label="Back to today" onPress={() => pickDay(dateDistance(period.start, today) + 1)} />}
      </View>}
      {date < today && period.end >= today && <Link label="Back to today" onPress={() => pickDay(dateDistance(period.start, today) + 1)} />}
      {date === period.end && <Text style={sheetStyles.paragraph}>Last day of this budget</Text>}
      <BillList exclude={date} edit={edit} />
      {day <= period.today && <>
        <DetailRow label="Spent on this day" value={formatMoney(report.daily[day])} />
        <View style={styles.results}>
          <Text style={styles.label}>Purchases on this day · {rows.length}</Text>
          <Link label="View in history" onPress={() => onHistory(filter)} />
        </View>
        <TransactionList key={date} entries={rows} renderRow={entryRow} empty="No purchases on this day." />
      </>}
      <Plans />
      <Link label="All period expenses" onPress={() => onHistory(report.filter)} />
    </>
  );
}

function Plans() {
  const { book, amount, demo, period, ledger, date: today } = useDashboard();
  const reserves = Object.entries(book.reviews).flatMap(([id, review]) =>
    review.kind === 'reserve' && !review.released ? [{ id, label: review.goal, amount: review.amount }] : []);
  if (demo) reserves.push({ id: 'sample-headphones', label: 'Headphones', amount: 50_000 });
  const total = goalTotal(ledger.profile.goals) + reserves.reduce((sum, item) => sum + item.amount, 0);
  const next = book.next?.from ?? (period && book.schedule.type !== 'custom' ? dateOffset(period.end, 1) : undefined);

  return (
    <>
      <Text style={sheetStyles.groupTitle}>Coming up</Text>
      {pending(ledger).filter(item => item.due > today).map(item =>
        <DetailRow key={item.id} label={item.title + ' · ' + shortDate(item.due)} value={amount(item.paise)} />)}
      {next ? <DetailRow label="Next budget starts" value={shortDate(next)} />
        : <Text style={sheetStyles.paragraph}>Set the next period from Budget.</Text>}
      <Receivables />
      <AuroraCard compact style={styles.hero}>
        <Text style={styles.caption}>Reserved for goals</Text>
        <Text style={styles.amount} adjustsFontSizeToFit>{amount(total)}</Text>
      </AuroraCard>
      <Text style={sheetStyles.groupTitle}>Goals</Text>
      {reserves.map(({ id, label, amount: paise }) => <DetailRow key={id} label={label} value={amount(paise)} />)}
      <Goals />
      {!reserves.length && <Text style={sheetStyles.paragraph}>
        When a budget period ends, you can set aside money for a goal in its review.
      </Text>}
      {reserves.length > 0 && !demo && <Text style={sheetStyles.paragraph}>
        Open Budget history to release a reserve from the period where you created it.
      </Text>}
    </>
  );
}

function Calendar({ report, day, onDay, bills }: { bills: Bill[]; report: Report; day: number; onDay: (day: number) => void }) {
  const { date: today } = useDashboard();
  const { period } = report;
  const current = period.end >= today;
  const days = current ? Math.max(period.days, day + 31) : period.days;
  const { cells, first, previous, next } = calendarPage({ period: { ...period, days } }, day);
  const events = new Map(bills.map(bill => [bill.due, bill.title]));
  const max = report.daily.reduce((largest, amount) => Math.max(largest, amount), 1);
  const levels = [colors.sheet, '#1E3235', '#25484B', '#306261'];
  const month = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(first + 'T00:00:00Z'));
  return (
    <>
      <View style={styles.selector}>
        <Arrow label="Previous month" disabled={previous < 1} onPress={() => onDay(previous)} />
        <Text style={styles.date}>{month}</Text>
        <Arrow label="Next month" right disabled={next > days} onPress={() => onDay(next)} />
      </View>
      <View style={styles.week}>
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((name) =>
          <Text key={name} style={[styles.note, styles.weekday]}>{name}</Text>)}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, week) => (
        <View key={week} style={styles.week}>
          {cells.slice(week * 7, week * 7 + 7).map((cell, i) => {
            if (!cell) return <View key={i} style={styles.cell} />;
            const spent = report.daily[cell.day] ?? 0;
            const value = dateOffset(report.period.start, cell.day - 1);
            const event = events.get(value) ?? (value === report.period.end ? 'Budget ends' : '');
            const label = shortDate(value) + (event ? ' · ' + event : '');
            return <Pressable key={i} accessibilityRole="button"
              accessibilityLabel={label + (cell.future ? ' · future date' : ' · ' + formatMoney(spent) + ' spent')}
              accessibilityState={{ selected: cell.day === day }} onPress={() => onDay(cell.day)}
              style={[styles.cell, { backgroundColor: cell.future ? 'transparent' : levels[Math.ceil(spent * 3 / max)] },
                cell.day === day && styles.selectedDate]}>
              <Text style={[styles.cellText, cell.future && styles.future, cell.day === day && styles.selectedText]}>{cell.number}</Text>
              {!!event && <View style={[styles.dot, cell.day === day && { backgroundColor: colors.onAction }]} />}
            </Pressable>;
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <Text style={styles.note}>No spend</Text>
        {levels.map((color) => <View key={color} style={[styles.swatch, { backgroundColor: color }]} />)}
        <Text style={styles.note}>Most spent</Text>
        <View style={styles.legendKey}>
          <View style={styles.marker} /><Text style={styles.note}>Planned</Text>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  nextBill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12,
    gap: 12, backgroundColor: colors.sheet, borderRadius: 12, marginBottom: 8 },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44,
    backgroundColor: colors.action, borderRadius: 10, paddingHorizontal: 16, gap: 8, flex: 1 },
  addText: { color: colors.onAction, fontFamily: fonts.strong, fontSize: 14 },
  selectedDay: { borderTopWidth: 1, borderColor: colors.line, marginTop: 8 },
  dayActions: { marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  selector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 4 },
  date: { fontSize: 16, fontFamily: fonts.medium, color: colors.text, textAlign: 'center', flexShrink: 1 },
  legendKey: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, marginVertical: 12 },
  note: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, fontVariant: ['tabular-nums'], flexShrink: 1 },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.strong, flexShrink: 1, fontVariant: ['tabular-nums'] },
  results: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 4 },
  week: { flexDirection: 'row', gap: 4, marginVertical: 2 },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 4, fontFamily: fonts.regular, fontSize: 12 },
  cell: { minHeight: 44, flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  cellText: { color: colors.text, fontSize: 14, fontFamily: fonts.medium },
  selectedDate: { borderColor: colors.text, backgroundColor: colors.text },
  selectedText: { color: colors.background, fontFamily: fonts.strong },
  future: { color: colors.subtle, fontFamily: fonts.regular },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  marker: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.link },
  dot: { position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.link },
  hero: { marginTop: 16, gap: 4 },
  caption: { color: colors.muted, fontSize: 14, fontFamily: fonts.medium },
  amount: { color: colors.text, fontSize: 32, fontFamily: fonts.medium, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
});
