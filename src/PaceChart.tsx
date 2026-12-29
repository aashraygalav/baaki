import { useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Line, Polygon, Polyline, Stop } from 'react-native-svg';
import { formatMoney, paceAt, paceLabel, plannedThrough, type Period, type summarize } from './finance';
import { colors, fonts } from './theme';
import { plotPoint } from './chartTouch';



type ChartProps = {
  period: Period;
  summary: ReturnType<typeof summarize>;
  accent: string;
  hidden: boolean;
  labels?: [string, string, string];
  selectedDay?: number;
  onInspect: (day: number) => void;
};

export function PaceChart({ period, summary, accent, hidden, labels = ['1 Apr', 'Today · 20 Apr', '30 Apr'], selectedDay, onInspect }: ChartProps) {
  const chartHeight = selectedDay ? 164 : 112;
  const fillId = 'aurora' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const ceiling = Math.max(period.limit, summary.spent, 1);
  const plotWidth = Math.max(0, width - 12);
  const x = (day: number) => 6 + plotWidth * day / period.days;
  const y = (amount: number) => chartHeight - 8 - (chartHeight - 17) * amount / ceiling;
  const endX = x(period.today);
  const stride = Math.max(1, Math.ceil(period.today / 160));
  const selected = selectedDay ?? period.today;
  const samples = new Set([selected, period.today]);
  for (let day = 0; day < period.today; day += stride) samples.add(day);
  const points = [...samples].sort((a, b) => a - b)
    .map((day) => `${x(day)},${y(summary.cumulative[day])}`).join(' ');
  const actual = summary.cumulative[selected];
  const pace = paceAt(actual, plannedThrough(period.limit, selected, period.days));
  const markerX = x(selected);
  const markerY = y(actual);
  const todayLabelLeft = Math.min(Math.max(markerX - 48, 48), width - 144);

  function inspect(touchX: number) {
    const day = Number.isFinite(touchX) && plotWidth
      ? Math.round((touchX - 6) * period.days / plotWidth) : period.today;
    onInspect(Math.max(1, Math.min(day, period.today)));
  }

  return (
    <View style={styles.chart}>
      {!selectedDay && <View style={styles.summary}>
        <View style={styles.key}>
          <View style={[styles.line, { backgroundColor: accent }]} />
          <Text style={styles.spent}>{formatMoney(actual, hidden)} spent</Text>
        </View>
        {hidden ? null : (
          <Text accessibilityLiveRegion="polite" style={[styles.status, { color: pace.status === 'above' ? colors.negative : accent }]}>
            {paceLabel(pace)}
          </Text>
        )}
      </View>}
      {!selectedDay && !hidden && <View style={styles.key}>
        <View style={styles.dash} />
        <Text style={styles.planned}>{formatMoney(summary.planned)} planned by today</Text>
      </View>}
      <Pressable
        disabled={hidden}
        accessibilityRole="button"
        accessibilityLabel={hidden ? 'Spending pace hidden' : 'Inspect spending pace'}
        accessibilityHint={selectedDay ? 'Select a date or use the day buttons below' : 'Opens daily actual and planned spending'}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => inspect(plotPoint(event)?.x ?? x(period.today))}
        onPointerMove={(event) => {
          const pointer = event.nativeEvent;
          if (selectedDay && !hidden && (pointer.buttons === 1 || pointer.pointerType === 'touch')) {
            inspect(pointer.offsetX);
          }
        }}
        style={[styles.plot, { height: chartHeight }]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {!hidden && width > 0 ? (
            <Svg width={width} height={chartHeight} accessible={false}>
              {[y(ceiling), y(ceiling / 2), y(0)].map((position) => (
                <Line key={position} x1={4} x2={width - 4} y1={position} y2={position}
                  stroke={colors.line} strokeWidth={1} strokeDasharray="2 4" />
              ))}
              {Array.from({ length: Math.min(period.days, 60) + 1 }, (_, i) => {
                const tick = x(i * period.days / Math.min(period.days, 60));
                return <Line key={'day' + i} x1={tick} x2={tick} y1={y(0)} y2={y(0) + (i % 5 === 0 ? 6 : 3)}
                  stroke={colors.ringTrack} />;
              })}
              <Line x1={x(0)} x2={x(period.days)} y1={y(0)} y2={y(period.limit)}
                stroke={colors.muted} strokeDasharray="5 5" strokeWidth={1.4} />
              <Line x1={markerX} x2={markerX} y1={markerY} y2={y(0)}
                stroke={accent} strokeOpacity={0.55} strokeDasharray="2 3" />
              <Defs>
                <LinearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={accent} stopOpacity={0.26} />
                  <Stop offset="100%" stopColor={accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Polygon points={points + ' ' + endX + ',' + y(0) + ' 6,' + y(0)}
                fill={`url(#${fillId})`} />
              <Polyline points={points} stroke={accent} strokeWidth={2.5} strokeLinejoin="round"
                strokeLinecap="round" fill="none" />
              <Circle cx={markerX} cy={markerY} r={6} fill={accent} stroke={colors.sheet} strokeWidth={2} />
            </Svg>
          ) : null}
        </View>
        {hidden && <Text style={styles.plotPlaceholder}>Spending pace hidden</Text>}
      </Pressable>
      <View style={styles.dates} accessible={false}>
        <Text style={styles.axis}>{labels[0]}</Text>
        {width >= 240 && markerX > 68 && markerX < width - 55 && (
          <Text style={[styles.axis, styles.today, { left: todayLabelLeft }]}>{labels[1]}</Text>
        )}
        <Text style={styles.axis}>{labels[2]}</Text>
      </View>
    </View>
  );
}

export function Countdown({ daysLeft, totalDays, accent, compact }: {
  daysLeft: number;
  totalDays: number;
  accent: string;
  compact: boolean;
}) {
  const size = compact ? 80 : 96;
  const ticks = Math.min(36, Math.max(7, totalDays));
  return (
    <View
      accessible
      accessibilityLabel={`${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`}
      style={[styles.countdown, { width: size, minHeight: size }]}
    >
      <Svg accessible={false} width={size} height={size} viewBox="0 0 84 84"
        style={StyleSheet.absoluteFill}>
        {Array.from({ length: ticks }, (_, index) => {
          const angle = index * 2 * Math.PI / ticks;
          const point = (radius: number) => [
            42 + radius * Math.sin(angle),
            42 - radius * Math.cos(angle),
          ];
          const [x1, y1] = point(index % 5 === 0 ? 31 : 34);
          const [x2, y2] = point(40);
          return (
            <Line key={index} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={2.5} strokeLinecap="round"
              stroke={index < Math.ceil(daysLeft * ticks / totalDays) ? accent : colors.ringTrack} />
          );
        })}
      </Svg>
      <Text style={styles.daysNumber}>{daysLeft}</Text>
      <Text style={styles.daysLabel}>{daysLeft === 1 ? 'day left' : 'days left'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: 4 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 4, columnGap: 12 },
  key: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  line: { width: 14, height: 2, borderRadius: 1 },
  dash: { width: 14, borderTopWidth: 2, borderColor: colors.muted, borderStyle: 'dashed' },
  planned: { fontSize: 12, color: colors.muted, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
  spent: { color: colors.text, fontFamily: fonts.regular, fontSize: 14, fontVariant: ['tabular-nums'] },
  status: { fontSize: 13, fontFamily: fonts.strong, fontVariant: ['tabular-nums'] },
  plot: { justifyContent: 'center', alignItems: 'center' },
  plotPlaceholder: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13 },
  dates: { minHeight: 20, flexDirection: 'row', justifyContent: 'space-between' },
  axis: { color: colors.muted, fontFamily: fonts.regular, fontSize: 12 },
  today: { position: 'absolute', width: 96, textAlign: 'center' },
  countdown: { alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  daysNumber: { color: colors.text, fontSize: 24, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  daysLabel: { color: colors.muted, fontFamily: fonts.regular, fontSize: 12 },
});
