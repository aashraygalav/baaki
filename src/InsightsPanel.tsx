import { AuroraCard, ReportButton } from './AuroraCard';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import type { BudgetBook } from './budget';
import { shortDate } from './dates';
import { formatMoney, paceLabel } from './finance';
import { Icon } from './Icon';
import { plotPoint } from './chartTouch';
import { dayDetails, filterTransactions, shareText, type Filters, type Report } from './insights';
import type { DatedExpense } from './ledger';
import { PaceChart } from './PaceChart';
import { DetailRow, sheetStyles } from './Sheet';
import { Arrow, Link, PeriodPage } from './PeriodPage';
import { colors, fonts, paceColors } from './theme';
import { TransactionList } from './TransactionHistory';

const charts = ['Pace', 'Categories', 'Share'] as const;
export type Selection = {
  chart: typeof charts[number];
  start?: string;
  day?: number;
  category?: string;
};

type Props = {
  book: BudgetBook;
  transactions: DatedExpense[];
  date: string;
  hidden: boolean;
  selected: Selection;
  choose: (choice: Selection) => void;
  onHistory: (filters: Filters) => void;
  onReveal: () => void;
  renderRow: (item: DatedExpense) => ReactNode;
};

export function InsightsPanel(props: Props) {
  const { book, transactions, date, selected, choose, onHistory, hidden, onReveal } = props;
  return (
    <PeriodPage title="Insights" book={book} transactions={transactions} date={date} hidden={hidden}
      onReveal={onReveal} start={selected.start} onPeriod={(start) => choose({ start, chart: selected.chart })}
      fallback={<Link label="View all transactions" onPress={() => onHistory({})} />}
      controls={
        <View style={styles.tabs}>
          {charts.map((chart) => (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: chart === selected.chart }}
              accessibilityLabel={chart} key={chart} onPress={() => choose({ ...selected, chart })}
              style={[styles.tab, chart === selected.chart && styles.activeTab]}>
              <Text style={[styles.tabLabel, chart === selected.chart && styles.activeLabel]}>{chart}</Text>
            </Pressable>
          ))}
        </View>
      }>
      {(report) => <SpendingView key={selected.chart} {...props} report={report} />}
    </PeriodPage>
  );
}

function SpendingView({ report, selected, choose, onHistory, renderRow }: Props & { report: Report }) {
  const { summary, period, through, groups, shares, purchases } = report;
  const { chart } = selected;
  const day = Math.max(1, Math.min(selected.day ?? period.today, period.today));
  const details = dayDetails(report, day);
  const pickDay = (value: number) => choose({ ...selected, day: value });
  const pickCategory = (category: string) => choose({ ...selected, category });
  const dayView = chart === 'Pace';
  const options = chart === 'Share' ? shares : groups;
  const group = options.find((item) => item.id === selected.category) ?? options[0];
  const selectedFilter: Filters = dayView ? { ...report.filter, start: details.date, end: details.date }
    : { ...report.filter, category: group?.id };
  const rows = filterTransactions(purchases, selectedFilter);
  const accent = paceColors[details.pace.status];
  const spent = formatMoney(summary.spent);

  return (
    <>
      {summary.spent === 0 && <Text style={sheetStyles.paragraph}>No spending in this period yet.</Text>}
      <AuroraCard compact>
        {chart === 'Pace' && (
          <>
            <Text style={styles.note}>Spent through {shortDate(details.date)}</Text>
            <View style={styles.totalLine}>
              <Text style={styles.amount}>{formatMoney(details.actual)}</Text>
              <Text style={[styles.label, { color: details.pace.status === 'above' ? colors.negative : accent }]}>
                {paceLabel(details.pace)}
              </Text>
            </View>
            <PaceChart period={period} summary={summary} hidden={false} accent={accent} selectedDay={day}
              labels={[shortDate(period.start), shortDate(details.date), shortDate(period.end)]} onInspect={pickDay} />
            <View style={styles.legend}>
              <View style={[styles.sample, { backgroundColor: accent }]} />
              <Text style={styles.note}>Actual</Text>
              <View style={styles.dashed} />
              <Text style={styles.note}>Planned {formatMoney(details.planned)}</Text>
            </View>

            <View style={styles.selector}>
              <Arrow label="Previous day" disabled={day <= 1} onPress={() => pickDay(day - 1)} />
              <Text accessibilityLiveRegion="polite" style={styles.date}>{shortDate(details.date)}</Text>
              <Arrow label="Next day" right disabled={day >= period.today} onPress={() => pickDay(day + 1)} />
            </View>
            <Link label={`View purchases through ${shortDate(details.date)}`}
              onPress={() => onHistory({ ...report.filter, end: details.date })} />
            <DetailRow label="Spent on this day" value={formatMoney(details.spent)} />
          </>
        )}
        {!dayView && (
          <>
            <View style={styles.totalLine}>
              <Text style={styles.amount}>{spent} spent</Text>
              <Text style={styles.note}>Through {shortDate(through)}</Text>
            </View>
            {chart === 'Categories' ? (
              <CategoryBars report={report} selected={group?.id} onSelect={pickCategory} />
            ) : <ShareRing report={report} selected={group?.id} onSelect={pickCategory} />}
            {group && <>
              <Text accessibilityLiveRegion="polite" style={sheetStyles.section}>{group.name}</Text>
              <DetailRow label="Spent" value={formatMoney(group.spent)} />
              {chart === 'Categories' && <>
                <DetailRow label="Category limit" value={formatMoney(group.limit)} />
                <DetailRow label={group.left < 0 ? 'Over limit' : 'Remaining'}
                  value={formatMoney(Math.abs(group.left))} color={group.left < 0 ? colors.warning : colors.text} />
              </>}
            </>}
          </>
        )}
      </AuroraCard>
      {(dayView || group) && <>
        <View style={styles.results}>
          <Text style={styles.label}>{dayView ? 'Purchases that day' : 'Purchases'} · {rows.length}</Text>
          <Link label="View in history" onPress={() => onHistory(selectedFilter)} />
        </View>
        <TransactionList key={dayView ? details.date : group.id} entries={rows} renderRow={renderRow}
          empty={dayView ? 'No purchases on this day.' : 'No purchases in this category.'} />
      </>}
      <ReportButton label="All period expenses" onPress={() => onHistory(report.filter)} />
    </>
  );
}

function CategoryBars({ report, selected, onSelect }: {
  report: Report; selected?: string; onSelect: (id: string) => void;
}) {
  const scale = report.groups.reduce((max, group) => Math.max(max, group.limit, group.spent), 1);
  const width = (amount: number) => `${100 * amount / scale}%` as const;
  return (
    <>
      <View style={styles.legend}>
        <View style={[styles.sample, { backgroundColor: colors.link }]} /><Text style={styles.note}>Spent</Text>
        <View style={styles.limitSwatch} /><Text style={styles.note}>Limit</Text>
        <View style={[styles.sample, { backgroundColor: colors.negative }]} /><Text style={styles.note}>Over limit</Text>
      </View>
      {report.groups.map(({ id, name, spent, limit, left }) => {
        const status = left < 0 ? ' · ' + formatMoney(-left) + ' over' : '';
        return (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: selected === id }}
            accessibilityLabel={`${name}, ${formatMoney(spent)} spent of ${formatMoney(limit)}${status}`}
            onPress={() => onSelect(id)} style={[styles.barRow, selected === id && styles.selected]}>
            <View style={styles.totalLine}>
              <Text style={styles.label}>{name}</Text>
              <Text style={styles.note}>{formatMoney(spent)} / {formatMoney(limit)}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: width(Math.min(spent, limit)) }]} />
              {left < 0 && <View style={[styles.fill, { width: width(-left), backgroundColor: colors.negative }]} />}
              <View style={[styles.marker, { left: width(limit) }]} />
            </View>
            {left < 0 && <Text style={styles.over}>{formatMoney(-left)} over</Text>}
          </Pressable>
        );
      })}
    </>
  );
}

const palette = ['#627279', '#B1C3C6', '#536168', '#D4DCDC', '#82959B'];
const circumference = Math.PI * 128;

function ShareRing({ report, selected, onSelect }: {
  report: Report; selected?: string; onSelect: (id: string) => void;
}) {
  const { shares, summary } = report;
  if (!shares.length) return null;
  const chosen = shares.find((item) => item.id === selected) ?? shares[0];
  let offset = 0;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Select a spending slice"
        accessibilityHint="Each slice also has a category button below" style={styles.ring}
        onPress={(event) => {
          const point = plotPoint(event);
          if (!point) {
            onSelect(shares[(shares.indexOf(chosen) + 1) % shares.length].id);
            return;
          }
          const distance = Math.hypot(point.x - 82, point.y - 82);
          if (distance < 49 || distance > 80) return;
          const angle = (Math.atan2(point.x - 82, 82 - point.y) + Math.PI * 2) % (Math.PI * 2);
          let position = summary.spent * angle / (Math.PI * 2);
          const slice = shares.find((item) => {
            position -= item.spent;
            return position < 0;
          });
          if (slice) onSelect(slice.id);
        }}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={164} height={164} accessible={false}>
            <G transform="rotate(-90 82 82)">
              {shares.map((item, index) => {
                const length = circumference * item.spent / summary.spent;
                const start = offset;
                offset += length;
                return <Circle key={item.id} cx={82} cy={82} r={64} fill="none"
                  stroke={chosen.id === item.id ? paceColors.below : palette[index % palette.length]} strokeWidth={chosen.id === item.id ? 28 : 18}
                  strokeDasharray={[length, circumference - length]} strokeDashoffset={-start} />;
              })}
            </G>
          </Svg>
        </View>
        <View pointerEvents="none" style={styles.center}>
          <Text style={styles.percent} numberOfLines={1} adjustsFontSizeToFit>{shareText(chosen, summary.spent)}</Text>
          <Text style={[styles.note, styles.centerText]} numberOfLines={2}>{chosen.name}</Text>
        </View>
      </Pressable>
      {shares.map((item, index) => (
        <Pressable accessibilityRole="button" key={item.id} onPress={() => onSelect(item.id)}
          accessibilityState={{ selected: item.id === chosen.id }}
          accessibilityLabel={`${item.name}, ${shareText(item, summary.spent)} of spending, ${formatMoney(item.spent)}`}
          style={[styles.shareRow, item.id === chosen.id && styles.selected]}>
          <View style={[styles.swatch, { backgroundColor: chosen.id === item.id ? paceColors.below : palette[index % palette.length] }]} />
          <Text style={[styles.label, styles.grow]}>{item.name}</Text>
          <Text style={styles.note}>{shareText(item, summary.spent)}</Text>
          <Text style={styles.label}>{formatMoney(item.spent)}</Text>
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 4 },
  date: { fontSize: 15, fontFamily: fonts.strong, color: colors.text, textAlign: 'center', flexShrink: 1 },
  tabs: { flexDirection: 'row', backgroundColor: colors.sheet, borderRadius: 12, padding: 4, marginBottom: 8 },
  tab: { minHeight: 44, flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 8 },
  activeTab: { backgroundColor: colors.surface },
  tabLabel: { color: colors.muted, fontSize: 14, fontFamily: fonts.medium },
  activeLabel: { color: colors.link, fontFamily: fonts.strong },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8, marginVertical: 8 },
  sample: { width: 16, height: 3, borderRadius: 2 },
  dashed: { width: 19, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.muted, marginLeft: 8 },
  selected: { backgroundColor: colors.selected },
  note: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, fontVariant: ['tabular-nums'], flexShrink: 1 },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.strong, flexShrink: 1, fontVariant: ['tabular-nums'] },
  amount: { color: colors.text, fontSize: 32, letterSpacing: -0.8, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  totalLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  results: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 4 },
  barRow: { marginBottom: 4, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10, gap: 8, minHeight: 56 },
  track: { height: 8, flexDirection: 'row', borderRadius: 3, backgroundColor: colors.ringTrack, marginRight: 2 },
  fill: { height: 8, backgroundColor: colors.link, borderRadius: 2 },
  marker: { position: 'absolute', top: -3, width: 2, height: 14, backgroundColor: colors.text },
  limitSwatch: { width: 2, height: 13, marginLeft: 8, backgroundColor: colors.text },
  over: { color: colors.negative, fontSize: 13, fontFamily: fonts.strong },
  swatch: { width: 11, height: 11, borderRadius: 3 },
  ring: { width: 164, height: 164, marginVertical: 16, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  center: { width: 91, alignItems: 'center', gap: 2 },
  centerText: { textAlign: 'center' },
  percent: { color: colors.text, fontSize: 22, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  grow: { flexGrow: 1 },
  shareRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', minHeight: 48, gap: 8,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
});
