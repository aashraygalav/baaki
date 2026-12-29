import { InkCheckbox } from './InkCheckbox';
import { TickScale } from './TickScale';
import { Icon, categoryIcon } from './Icon';
import { AuroraCard, ReportButton } from './AuroraCard';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import {
  futureLimits, limitTotal, moveAllocation, releaseReserve, reviewPeriod, saveLimits, setSchedule, spentIn,
  type BudgetBook, type BudgetDraft, type BudgetPeriod, type CategoryInfo, type Review,
} from './budget';
import { dateOffset, dateRange, shortDate } from './dates';
import { formatMoney, parseAmount, parseNonNegativeAmount } from './finance';
import type { Ledger } from './ledger';
import { BudgetChoice, BudgetInput, describeSchedule, parseSchedule, scheduleFields, ScheduleFields } from './ScheduleFields';
import { DetailRow, sheetStyles } from './Sheet';
import { Page } from './Page';
import { colors, fonts } from './theme';

type Props = {
  ledger: Ledger; book: BudgetBook; active?: BudgetPeriod; cash: number; date: string; hidden: boolean;
  busy: boolean; error: string;
  change: (update: (ledger: Ledger & { budgets: BudgetBook }) => BudgetBook) => Promise<boolean>;
  transfer?: { category: string; amount: number };
};
type BudgetView = { kind: 'overview' | 'schedule' | 'allocations' | 'history' | 'categories' }
  | { kind: 'move'; transfer?: Props['transfer'] }
  | { kind: 'review'; period: BudgetPeriod } | { kind: 'category'; item?: CategoryInfo };

const inputAmount = (paise: number) => (paise / 100).toFixed(paise % 100 ? 2 : 0);
const rangeLabel = (period: BudgetPeriod) => dateRange(period.start, period.end);

export function BudgetPanels(props: Props) {
  const [page, setPage] = useState<BudgetView>({ kind: 'overview' });
  useEffect(() => {
    if (props.transfer && props.active) setPage({ kind: 'move', transfer: props.transfer });
  }, [props.transfer, props.active?.start]);
  const { ledger, book, active, cash, date, hidden, error, busy } = props;
  const back = () => setPage({ kind: 'overview' });
  const amount = (value: number) => formatMoney(value, hidden);
  const ended = book.periods.filter((period) => period.end < date).slice().reverse();
  const pending = ended.filter((period) => !book.reviews[period.start]);
  const limit = active ? limitTotal(active.limits) : 0;
  const spent = active ? spentIn(ledger.transactions, active) : 0;

  const remainingLabel = amount(Math.abs(limit - spent));

  if (page.kind === 'schedule') return <SchedulePanel {...props} back={back} />;
  if (page.kind === 'allocations' && active) return <AllocationsPanel {...props} period={active} back={back} />;
  if (page.kind === 'move' && active) return <MovePanel {...props} transfer={page.transfer} period={active} back={back} />;
  if (page.kind === 'review') return <ReviewPanel {...props} period={page.period}
    back={() => setPage({ kind: 'history' })} />;
  if (page.kind === 'category') return <CategoryPanel {...props} item={page.item}
    back={() => setPage({ kind: 'categories' })} />;
  if (page.kind === 'categories') {
    return (
      <Page title="Categories" onBack={back}>
        {book.categories.map((item) => (
          <Button key={item.id} secondary label={item.label + (item.archived ? ' · archived' : '')}
            onPress={() => setPage({ kind: 'category', item })} />
        ))}
        <Button label="Add category" onPress={() => setPage({ kind: 'category' })} />
      </Page>
    );
  }
  if (page.kind === 'history') {
    return (
      <Page title="Budget history" onBack={back}>
        {ended.length === 0 && <Text style={sheetStyles.paragraph}>Past budgets appear after a period ends.</Text>}
        {ended.map((period) => (
          <View key={period.start} style={styles.history}>
            <Text style={styles.label}>{rangeLabel(period)}</Text>
            <Text style={styles.muted}>{book.reviews[period.start] ? 'Reviewed' : 'Review pending'}</Text>
            <Button secondary label={`Review ${rangeLabel(period)}`}
              onPress={() => setPage({ kind: 'review', period })} />
          </View>
        ))}
      </Page>
    );
  }
  return (
    <Page title="Budget">
      <Text style={sheetStyles.paragraph}>
        {active ? `${rangeLabel(active)} · ${describeSchedule(book.schedule)}` : 'There’s no active period. You can keep recording transactions.'}
      </Text>
      {book.next && (
        <Text style={sheetStyles.paragraph}>
          Next schedule begins {shortDate(book.next.from)} · {describeSchedule(book.next.schedule)}
        </Text>
      )}
      {pending.length > 0 && <Button label="Review last period" onPress={() => setPage({ kind: 'review', period: pending[0] })} />}
      {active && (
        <>
          <AuroraCard style={styles.summary}>
            <View>
              <Text style={styles.summaryLabel}>{!hidden && spent > limit ? 'Over budget' : 'Budget left'}</Text>
              <Text style={[styles.summaryValue, remainingLabel.length > 9 && styles.longValue]} adjustsFontSizeToFit>
                {remainingLabel}
              </Text>
            </View>
            <View>
              {!hidden && <TickScale fraction={spent / Math.max(limit, 1)}
                color={spent > limit ? colors.negative : colors.link} />}
              <View style={styles.summaryFooter}>
                <Text style={styles.summaryLabel}>{amount(spent)} spent</Text>
                <Text style={styles.summaryLabel}>{amount(limit)} limit</Text>
              </View>
            </View>
            <ReportButton label="Budget history" onPress={() => setPage({ kind: 'history' })} />
          </AuroraCard>
          <Text style={sheetStyles.groupTitle}>Allocations</Text>
          {book.categories.filter((category) => !category.archived || (active.limits[category.id] ?? 0) > 0
            || spentIn(ledger.transactions, active, category.id) > 0).map((category) => {
            const allocated = active.limits[category.id] ?? 0;
            const used = spentIn(ledger.transactions, active, category.id);
            const difference = allocated - used;
            const canCover = !hidden && difference < 0 && !category.archived;
            const content = <>
              <Icon name={categoryIcon(category.id)} color={colors.muted} size={18} />
              <View style={styles.categoryName}>
                <Text style={styles.label}>{category.label}</Text>
                {!hidden && <Text style={styles.note}>{amount(used)} of {amount(allocated)}</Text>}
              </View>
              <Text style={[styles.remaining, !hidden && difference < 0 && styles.over]}>
                {hidden ? amount(0) : amount(Math.abs(difference)) + (difference < 0 ? ' over' : ' left')}
              </Text>
              {canCover && <Icon name="right" color={colors.negative} size={16} />}
            </>;
            return canCover ? (
              <Pressable key={category.id} accessibilityRole="button"
                accessibilityLabel={`${category.label}, ${amount(-difference)} over, move money`}
                onPress={() => setPage({ kind: 'move', transfer: { category: category.id, amount: -difference } })}
                style={({ pressed }) => [styles.category, pressed && sheetStyles.pressed]}>
                {content}
              </Pressable>
            ) : <View key={category.id} style={styles.category}>{content}</View>;
          })}
          <View style={styles.inlineButtons}>
            <Button label={book.draft?.period === active.start ? 'Continue budget draft' : 'Edit allocations'}
              onPress={() => setPage({ kind: 'allocations' })} secondary />
            <Button label="Move money" onPress={() => setPage({ kind: 'move' })} secondary />
          </View>
        </>
      )}
      <Button label={active ? 'Change next schedule' : 'Set next budget period'} onPress={() => setPage({ kind: 'schedule' })}
        secondary={!!active} />
      <Button label="Manage categories" onPress={() => setPage({ kind: 'categories' })} secondary />
      {!active && <Button label="Budget history" onPress={() => setPage({ kind: 'history' })} secondary />}
      <DetailRow label="Available cash" value={amount(cash)} />
      <ErrorText message={error} />
    </Page>
  );
}

function SchedulePanel(props: Props & { back: () => void }) {
  const { book, date, active, change, back, busy, error } = props;
  const last = book.periods.at(-1)!;
  const earliest = dateOffset(last.end, 1);
  const expected = earliest > date ? earliest : date;
  const [form, setForm] = useState(() => scheduleFields(expected, book.next?.schedule
    ?? (active && book.schedule.type !== 'custom' ? book.schedule : undefined)));
  const [validation, setValidation] = useState('');
  const schedule = parseSchedule(form);
  const valid = schedule && (schedule.type !== 'custom' || schedule.start >= earliest);
  return (
    <Page title="Next budget schedule" onBack={back}>
      <Text style={sheetStyles.paragraph}>
        {active ? `Your current budget runs through ${shortDate(active.end)}.`
          : 'Choose when your next budget starts. Transactions between periods still count toward cash.'}
      </Text>
      <ScheduleFields value={form} onChange={setForm} />
      {valid && schedule.type !== 'custom' && (
        <Text style={sheetStyles.paragraph}>The first period starts {shortDate(expected)} and ends before the next reset.</Text>
      )}
      <ErrorText message={validation || error} />
      <Button label="Save schedule" disabled={busy} onPress={async () => {
        if (!valid || !schedule) {
          setValidation(`Choose valid dates starting on or after ${shortDate(earliest)}.`);
          return;
        }
        if (await change((old) => setSchedule(old.budgets, date, schedule))) back();
      }} />
      {book.next && <Button label="Cancel scheduled change" secondary disabled={busy} onPress={async () => {
        if (await change((old) => ({ ...old.budgets, next: undefined }))) back();
      }} />}
    </Page>
  );
}

function AllocationsPanel(props: Props & { period: BudgetPeriod; back: () => void }) {
  const { period, book, hidden, busy, change, back, error } = props;
  const initial: BudgetDraft = book.draft?.period === period.start ? book.draft : {
    period: period.start, total: inputAmount(limitTotal(period.limits)), reuse: false,
    limits: Object.fromEntries(book.categories.map(({ id }) => [id, inputAmount(period.limits[id] ?? 0)])),
  };
  const [draft, setDraft] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [validation, setValidation] = useState('');
  const total = parseAmount(draft.total);
  const parsed = Object.fromEntries(book.categories.map(({ id }) => [id, parseNonNegativeAmount(draft.limits[id] || '0')]));
  const allocated = Object.values(parsed).reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const remaining = (total ?? 0) - allocated;
  const update = (next: BudgetDraft) => { setDraft(next); setDirty(true); };
  const saveDraft = async () => {
    if (!dirty || await change((old) => ({ ...old.budgets, draft }))) back();
  };
  return (
    <Page title="Edit allocations" onBack={() => { if (!busy) void saveDraft(); }}>
      <Text style={sheetStyles.section}>Budget limit</Text>
      <BudgetInput label="Budget limit" value={draft.total} inputMode="decimal" hidden={hidden}
        onChange={(value) => update({ ...draft, total: value })} />
      <Text style={sheetStyles.section}>Category limits</Text>
      {book.categories.filter((category) => !category.archived || (parsed[category.id] ?? 0) > 0
        || (period.limits[category.id] ?? 0) > 0).map(({ id, label, archived }) => (
        <View key={id} style={styles.allocation}>
          <Text style={styles.label}>{label}{archived ? ' · archived' : ''}</Text>
          <View style={styles.amountField}>
            <BudgetInput label={label + ' allocation'} value={draft.limits[id] ?? ''} inputMode="decimal" hidden={hidden}
              onChange={(value) => update({ ...draft, limits: { ...draft.limits, [id]: value } })} />
          </View>
        </View>
      ))}
      {!hidden && total !== null && <View style={{ marginTop: 16 }}>
        <TickScale fraction={allocated / total} color={remaining < 0 ? colors.negative : colors.link} />
      </View>}
      <Text accessibilityLiveRegion="polite" style={styles.muted}>
        {hidden ? 'Amounts hidden' : remaining === 0 ? 'Your full budget is allocated.'
          : formatMoney(Math.abs(remaining)) + (remaining > 0 ? ' left to allocate' : ' over the budget')}
      </Text>
      <InkCheckbox label="Reuse these limits for future periods" value={draft.reuse}
        onValueChange={(reuse) => update({ ...draft, reuse })} />
      <ErrorText message={validation || error} />
      <Button label="Save budget" disabled={busy} onPress={async () => {
        if (total === null || remaining !== 0 || Object.values(parsed).some((number) => number === null)) {
          setValidation('Enter a positive limit and allocate it in full before saving.');
          return;
        }
        if (await change((old) => saveLimits(old.budgets, period.start, total, parsed as Record<string, number>, draft.reuse))) back();
      }} />
      <Button label="Save draft" secondary disabled={busy} onPress={() => void saveDraft()} />
    </Page>
  );
}

function MovePanel(props: Props & { period: BudgetPeriod; back: () => void }) {
  const { period, book, ledger, change, back, hidden, busy, error, transfer } = props;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(transfer?.category ?? '');
  const [value, setValue] = useState(transfer ? inputAmount(transfer.amount) : '');
  const [validation, setValidation] = useState('');
  const amount = parseAmount(value);
  const unused = (id: string) => (period.limits[id] ?? 0) - spentIn(ledger.transactions, period, id);
  const targets = book.categories.filter(({ id, archived }) => !archived && id !== from);
  const sources = book.categories.filter(({ id }) => id !== to && unused(id) > 0);
  return (
    <Page title="Move money" onBack={back}>
      <Text style={sheetStyles.paragraph}>Move part of one category limit into another. Your cash and total budget stay the same.</Text>
      <Text style={sheetStyles.section}>Move from</Text>
      <View style={sheetStyles.chipRow}>{sources.map(({ id, label }) => (
        <BudgetChoice key={id} label={label + (hidden ? '' : ' · ' + formatMoney(unused(id)))}
          selected={from === id} onPress={() => setFrom(id)} />
      ))}</View>
      {!sources.length && <Text style={sheetStyles.paragraph}>No other category has money left to move.</Text>}
      <Text style={sheetStyles.section}>Move to</Text>
      <View style={sheetStyles.chipRow}>{targets.map(({ id, label }) => (
        <BudgetChoice key={id} label={label} selected={to === id} onPress={() => setTo(id)} />
      ))}</View>
      <Text style={sheetStyles.section}>Amount</Text>
      <BudgetInput label="Amount to move" value={value} onChange={setValue} inputMode="decimal" hidden={hidden} />
      {from && to && amount !== null && amount <= unused(from) && (
        <>
          <DetailRow label={book.categories.find((item) => item.id === from)?.label + ' new limit'}
            value={formatMoney((period.limits[from] ?? 0) - amount, hidden)} />
          <DetailRow label={book.categories.find((item) => item.id === to)?.label + ' new limit'}
            value={formatMoney((period.limits[to] ?? 0) + amount, hidden)} />
        </>
      )}
      <ErrorText message={validation || error} />
      <Button label="Confirm move" disabled={busy} onPress={async () => {
        if (!from || !to || from === to || !amount || amount > unused(from)) {
          setValidation('Choose two categories and an amount within the money left to move.');
          return;
        }
        if (await change((old) => moveAllocation(old.budgets, period.start, from, to, amount,
          spentIn(old.transactions, period, from)))) back();
      }} />
    </Page>
  );
}

function ReviewPanel(props: Props & { period: BudgetPeriod; back: () => void }) {
  const { ledger, period, book, date, cash, hidden, busy, error, back, change } = props;
  const next = book.periods[book.periods.findIndex((item) => item.start === period.start) + 1];
  const canCarry = !!next && next.end >= date;
  const remaining = limitTotal(period.limits) - spentIn(ledger.transactions, period);
  const [kind, setKind] = useState<Review['kind']>('fresh');
  const [value, setValue] = useState('');
  const [goal, setGoal] = useState('');
  const [category, setCategory] = useState('');
  const [validation, setValidation] = useState('');
  const [confirmRelease, setConfirmRelease] = useState(false);
  const confirmed = book.reviews[period.start];
  const amount = parseAmount(value);
  const label = (id: string) => book.categories.find((item) => item.id === id)?.label ?? 'Category';
  const money = (paise: number) => formatMoney(paise, hidden);
  const result = confirmed?.kind === 'carry' ? `${money(confirmed.amount)} added to ${label(confirmed.category)}`
    : confirmed?.kind === 'reserve' ? `${money(confirmed.amount)} ${confirmed.released ? 'released from' : 'reserved for'} ${confirmed.goal}` : 'Started fresh';
  return (
    <Page title="Period review" onBack={back}>
      <Text style={sheetStyles.paragraph}>{rangeLabel(period)}</Text>
      <DetailRow label="Budget" value={money(limitTotal(period.limits))} />
      <DetailRow label="Spent" value={money(spentIn(ledger.transactions, period))} />
      <DetailRow label={hidden || remaining >= 0 ? 'Left over' : 'Over budget'} value={money(Math.abs(remaining))} />
      {confirmed ? <>
        <DetailRow label="Confirmed decision" value={result} />
        {confirmed.kind === 'reserve' && !confirmed.released && (
          <>
            {confirmRelease && <DetailRow label="Available after releasing" value={money(cash + confirmed.amount)} />}
            <Button label={confirmRelease ? 'Confirm release' : 'Release reserve'} disabled={busy}
              onPress={async () => {
                if (!confirmRelease) setConfirmRelease(true);
                else if (await change((old) => releaseReserve(old.budgets, period.start))) setConfirmRelease(false);
              }} />
          </>
        )}
        <ErrorText message={error} />
      </> : (
        <>
          <View style={sheetStyles.chipRow}>
            <BudgetChoice label="Start fresh" selected={kind === 'fresh'} onPress={() => setKind('fresh')} />
            {remaining > 0 && canCarry && <BudgetChoice label="Add to next budget" selected={kind === 'carry'}
              onPress={() => setKind('carry')} />}
            {remaining > 0 && cash > 0 && <BudgetChoice label="Reserve for a goal" selected={kind === 'reserve'}
              onPress={() => setKind('reserve')} />}
          </View>
          {!canCarry && remaining > 0 && <Text style={sheetStyles.paragraph}>
            Carryover is available while the next budget is active. You can leave this review pending.
          </Text>}
          {kind !== 'fresh' && (
            <>
              <Text style={sheetStyles.section}>Amount</Text>
              <BudgetInput label="Leftover amount" value={value} onChange={setValue} inputMode="decimal" hidden={hidden} />
            </>
          )}
          {kind === 'carry' && (
            <>
              <Text style={sheetStyles.section}>Category in the next budget</Text>
              <View style={sheetStyles.chipRow}>{book.categories.filter((item) => !item.archived).map(({ id, label: name }) => (
                <BudgetChoice key={id} label={name} selected={id === category} onPress={() => setCategory(id)} />
              ))}</View>
              {next && amount && category ? <DetailRow label={label(category) + ' new limit'}
                value={money((next.limits[category] ?? 0) + amount)} /> : null}
            </>
          )}
          {kind === 'reserve' && (
            <>
              <Text style={sheetStyles.section}>Goal name</Text>
              <BudgetInput label="Goal name" value={goal} onChange={setGoal} maxLength={40} placeholder="e.g. Headphones" />
              {amount ? <DetailRow label="Available after reserving" value={money(cash - amount)} /> : null}
            </>
          )}
          <ErrorText message={validation || error} />
          <Button label="Confirm review" disabled={busy} onPress={async () => {
            let decision: Review = { kind: 'fresh' };
            if (kind !== 'fresh') {
              if (!amount || amount > remaining || (kind === 'reserve' && (!goal.trim() || amount > cash))
                || (kind === 'carry' && (!next || !category || !canCarry))) {
                setValidation('Choose a valid destination and an amount within the available limit.');
                return;
              }
              decision = kind === 'reserve' ? { kind, amount, goal: goal.trim() }
                : { kind, amount, category, target: next!.start };
            }
            if (await change((old) => reviewPeriod(old.budgets, old.transactions, period.start, date, cash, decision))) back();
          }} />
          <Button label="Decide later" secondary disabled={busy} onPress={back} />
        </>
      )}
      <Text style={sheetStyles.section}>Category results</Text>
      {book.categories.filter(({ id }) => (period.limits[id] ?? 0) > 0 || spentIn(ledger.transactions, period, id) > 0)
        .map(({ id, label: name }) => <DetailRow key={id} label={name}
          value={hidden ? money(0) : `${money(spentIn(ledger.transactions, period, id))} of ${money(period.limits[id] ?? 0)}`} />)}
    </Page>
  );
}

function CategoryPanel(props: Props & { item?: CategoryInfo; back: () => void }) {
  const { item, book, busy, error, change, back } = props;
  const [name, setName] = useState(item?.label ?? '');
  const [validation, setValidation] = useState('');
  const lastActive = !!item && !item.archived && book.categories.filter(({ archived }) => !archived).length === 1;
  return (
    <Page title={item ? 'Edit category' : 'New category'} onBack={back}>
      <Text style={sheetStyles.section}>Name</Text>
      <BudgetInput label="Category name" value={name} onChange={setName} maxLength={36} />
      <ErrorText message={validation || error} />
      <Button label="Save category" disabled={busy} onPress={async () => {
        const label = name.trim();
        if (!label || book.categories.some((category) => category.id !== item?.id && category.label.toLowerCase() === label.toLowerCase())) {
          setValidation('Choose a unique category name.');
          return;
        }
        if (await change((old) => ({ ...old.budgets, categories: item
          ? old.budgets.categories.map((category) => category.id === item.id ? { ...category, label } : category)
          : [...old.budgets.categories, { id: randomUUID(), label }] }))) back();
      }} />
      {item && (
        <Button label={item.archived ? 'Restore category' : 'Archive category'} secondary disabled={busy || lastActive}
          onPress={async () => {
            if (await change((old) => {
              const categories = old.budgets.categories.map((category) =>
                category.id === item.id ? { ...category, archived: !item.archived } : category);
              return { ...old.budgets, categories, base: futureLimits(old.budgets.base, categories) };
            })) back();
          }} />
      )}
      {item && !item.archived && (book.base[item.id] ?? 0) > 0 && !lastActive && (
        <Text style={sheetStyles.paragraph}>
          Archiving keeps existing results. Future allocations move to Other, or the first active category if Other is unavailable.
        </Text>
      )}
      {lastActive && <Text style={sheetStyles.paragraph}>Keep one active category for new transactions.</Text>}
    </Page>
  );
}

function ErrorText({ message }: { message: string }) {
  return message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null;
}

function Button({ label, onPress, disabled, secondary }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={[secondary ? styles.secondary : sheetStyles.primary, disabled && styles.disabled]}>
    <Text style={secondary ? styles.label : sheetStyles.primaryText}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  summary: { paddingBottom: 0, marginTop: 4, marginBottom: 4 },
  summaryLabel: { color: colors.muted, fontSize: 14, fontFamily: fonts.medium },
  summaryValue: { color: colors.text, fontSize: 44, fontFamily: fonts.medium, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  longValue: { fontSize: 30, letterSpacing: -0.5 },
  category: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  categoryName: { flex: 1, gap: 2 },
  note: { fontFamily: fonts.regular, color: colors.subtle, fontSize: 12, fontVariant: ['tabular-nums'] },
  remaining: { fontFamily: fonts.medium, fontSize: 15, color: colors.text, maxWidth: '48%', textAlign: 'right', fontVariant: ['tabular-nums'] },
  over: { color: colors.negative },
  summaryFooter: { marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  error: { color: colors.warning, marginTop: 8, fontFamily: fonts.regular, fontSize: 14 },
  label: { color: colors.text, fontSize: 14, fontFamily: fonts.strong, flexShrink: 1 },
  muted: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, marginVertical: 8 },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-start', paddingHorizontal: 4 },
  disabled: { opacity: 0.48 },
  inlineButtons: { borderTopWidth: 1, borderColor: colors.line, flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  history: { paddingVertical: 8, borderTopWidth: 1, borderColor: colors.line },
  allocation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 4 },
  amountField: { width: 118 },
});
