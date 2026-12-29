import { BackupControls } from './BackupControls';
import { InkCheckbox } from './InkCheckbox';
import { AuroraCard, ReportButton } from './AuroraCard';
import { ReminderSettings } from './ReminderSettings';
import { categoryWarnings } from './ledger';
import { received } from './planning';
import { pending } from './bills';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { ExpenseForm, type EntryDraft } from './ExpenseForm';
import { formatMoney, type Shortcut } from './finance';
import { readDashboard, shortDate, replacePurchase, type DatedExpense, type Ledger } from './ledger';
import type { Selection } from './InsightsPanel';
import { type Filters } from './insights';
import { TransactionHistory } from './TransactionHistory';
import { Countdown, PaceChart } from './PaceChart';
import { Icon, categoryIcon } from './Icon';
import { QuickAdd } from './QuickAdd';
import { outlook } from './outlook';
import { findPeriod } from './budget';
import { DetailRow, Sheet, sheetStyles } from './Sheet';
import { colors, fonts, paceColors } from './theme';

type BrowserPanel = { kind: 'history'; filters: Filters };

type Panel =
  | BrowserPanel
  | { kind: 'add' | 'settings' | 'shortcuts' }
  | { kind: 'shortcut'; item?: Shortcut }
  | { kind: 'edit' | 'delete'; item: DatedExpense; back?: BrowserPanel }
  | null;

export type LedgerUpdate = (previous: Ledger) => Ledger;

const tabs = [
  { name: 'Home', icon: 'home', href: '/' },
  { name: 'Budget', icon: 'budget', href: '/budget' },
  { name: 'Add transaction', icon: 'add' },
  { name: 'Insights', icon: 'insights', href: '/insights' },
  { name: 'Planner', icon: 'planner', href: '/planner' },
] as const;

const undoDelay = 10_000;

function useDashboardModel({ inAppOnly, ledger, date, demo, busy, error, lockSupported, onChange, onLock, onExitDemo }: {
  inAppOnly: boolean; ledger: Ledger; date: string; demo: boolean; busy: boolean; error: string; lockSupported: boolean;
  onChange: (update: LedgerUpdate) => Promise<boolean>;
  onLock: (enabled: boolean) => Promise<void>;
  onExitDemo: () => void;
}) {
  const { width } = useWindowDimensions();
  const compact = width < 365;
  const { profile, transactions, shortcuts } = ledger;
  const path = usePathname();
  const { period, summary, book, limits } = useMemo(
    () => readDashboard(ledger, date, demo ? 50_000 : 0), [ledger, date, demo],
  );
  const hidden = profile.hideAmounts;
  const accent = hidden || !period ? colors.muted : paceColors[summary.pace.status];
  const amount = (paise: number) => formatMoney(paise, hidden);
  const [panel, setPanel] = useState<Panel>(null);
  const [selection, setSelection] = useState<Selection>({ chart: 'Pace' });
  const [filters, setFilters] = useState<Filters | null>(null);
  const [transfer, setTransfer] = useState<{ category: string; amount: number }>();
  const router = useRouter();

  function inspectDay(day: number) {
    setSelection({ chart: 'Pace', start: period?.start, day });
    setFilters(null);
    router.navigate('/insights');
  }

  function openBudget(request?: { category: string; amount: number }) {
    setTransfer(request);
    router.navigate('/budget');
  }
  const [undoIds, setUndoIds] = useState<string[]>([]);
  const [savedOn, setSavedOn] = useState('/');
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTap = useRef<{ id: string; at: number } | undefined>(undefined);
  const recent = transactions.slice(0, 2);
  const latest = transactions.find((entry) => entry.id === undoIds[0]);
  const selected = findPeriod(book, date);
  const overage = latest?.kind === 'expense' && period && latest.date >= period.start
    ? (summary.byCategory[latest.category] ?? 0) - (limits[latest.category] ?? 0) : 0;
  const availableLow = summary.available < summary.budgetLeft || summary.available < 0;
  const dateRange = period ? `${shortDate(period.start)} – ${shortDate(period.end)}` : 'No active budget';
  const pendingReview = book.periods.some((item) => item.end < date && !book.reviews[item.start]);
  const categoryName = (id: string) => book.categories.find((category) => category.id === id)?.label ?? id;

  useEffect(() => () => clearTimeout(undoTimer.current), []);

  function startUndoTimeout() {
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndoIds([]), undoDelay);
  }

  async function saveEntry(draft: EntryDraft, initial?: DatedExpense) {
    const entry = { ...draft, id: initial?.id ?? randomUUID(), created: initial?.created ?? Date.now() };
    const saved = await onChange(old => replacePurchase(old, entry.id, entry));
    if (!saved) return;
    if (!initial) {
      setSavedOn(path);
      setUndoIds((ids) => [entry.id, ...ids]);
      startUndoTimeout();
    }
    setPanel(panel?.kind === 'edit' ? panel.back ?? null : null);
  }

  async function logShortcut(shortcut: Shortcut) {
    if (book.categories.find((category) => category.id === shortcut.category)?.archived) {
      setPanel({ kind: 'shortcut', item: shortcut });
      return;
    }
    const at = Date.now();
    if (lastTap.current?.id === shortcut.id && at - lastTap.current.at < 350) return;
    lastTap.current = { id: shortcut.id, at };
    await saveEntry({
      title: shortcut.title, paise: shortcut.paise, category: shortcut.category,
      method: shortcut.method, date, kind: 'expense',
    });
  }

  async function eraseEntry(id: string) {
    if (await onChange(old => replacePurchase(old, id))) {
      setUndoIds((ids) => ids.filter((previous) => previous !== id));
      startUndoTimeout();
      lastTap.current = undefined;
      setPanel(panel?.kind === 'delete' ? panel.back ?? null : null);
    }
  }

  async function saveShortcut(draft: EntryDraft, initial?: Shortcut) {
    const item: Shortcut = {
      id: initial?.id ?? randomUUID(), title: draft.title, paise: draft.paise,
      category: draft.category, method: draft.method,
    };
    const saved = await onChange((old) => ({
      ...old,
      shortcuts: initial ? old.shortcuts.map((shortcut) => shortcut.id === item.id ? item : shortcut)
        : [item, ...old.shortcuts],
    }));
    if (saved) {
      lastTap.current = undefined;
      setPanel(null);
    }
  }

  function toggleAmounts() {
    void onChange((old) => ({ ...old, profile: { ...old.profile, hideAmounts: !old.profile.hideAmounts } }));
  }

  function entryRow(entry: DatedExpense) {
    return <TransactionRow key={entry.id} expense={entry} hidden={hidden} categoryName={categoryName(entry.category)}
      showYear={entry.date.slice(0, 4) !== date.slice(0, 4)}
      onPress={() => setPanel({ kind: 'edit', item: entry,
        back: panel?.kind === 'history' ? panel : undefined })} />;
  }

  function renderPanel() {
    if (!panel) return null;
    const close = () => { if (!busy) setPanel(panel.kind === 'edit' || panel.kind === 'delete' ? panel.back ?? null : null); };
    const errorLine = error ? <Text accessibilityRole="alert" style={styles.attention}>{error}</Text> : null;
    if (panel.kind === 'add' || panel.kind === 'edit' || panel.kind === 'shortcut') {
      const isShortcut = panel.kind === 'shortcut';
      const shortcutItem = panel.kind === 'shortcut' ? panel.item : undefined;
      const editing = panel.kind === 'edit' ? panel.item : undefined;
      const initial = shortcutItem ?? editing;
      const title = isShortcut ? initial ? 'Edit shortcut' : 'New shortcut' : editing ? 'Edit transaction' : 'Add transaction';
      return (
        <Sheet title={title} onClose={close}>
          {errorLine}
          <ExpenseForm key={initial?.id ?? title} shortcut={isShortcut} initial={initial}
            goals={profile.goals} today={date} start={profile.openingDate} hidden={hidden} busy={busy} categoryList={book.categories}
            onSave={(draft) => isShortcut ? void saveShortcut(draft, panel.item) : void saveEntry(draft, editing)} />
          {editing && (
            <Pressable accessibilityRole="button" style={styles.secondaryAction}
              onPress={() => setPanel({ kind: 'delete', item: editing, back: panel.kind === 'edit' ? panel.back : undefined })}>
              <Text style={styles.attention}>Delete transaction</Text>
            </Pressable>
          )}
          {shortcutItem && (
            <Pressable accessibilityRole="button" style={styles.secondaryAction} disabled={busy}
              onPress={async () => {
                const id = shortcutItem.id;
                if (await onChange((old) => ({ ...old, shortcuts: old.shortcuts.filter((item) => item.id !== id) }))) setPanel(null);
              }}>
              <Text style={styles.dateLabel}>Remove shortcut</Text>
            </Pressable>
          )}
        </Sheet>
      );
    }
    if (panel.kind === 'delete') {
      const item = panel.item;
      return (
        <Sheet title="Delete transaction?" onClose={close}>
          <Text style={sheetStyles.paragraph}>{item.title} will be removed from your ledger.{item.shares?.length ? ' This also removes its shares and repayments.' : ''}{ledger.profile.bills?.some(bill => bill.id === item.id) ? ' The bill will return to Planner as unpaid.' : ''}</Text>
          {errorLine}
          <Action label="Delete transaction" onPress={() => void eraseEntry(item.id)} disabled={busy} />
          <Action label="Keep transaction" onPress={() => setPanel({ kind: 'edit', item, back: panel.back })} disabled={busy} secondary />
        </Sheet>
      );
    }
    if (panel.kind === 'shortcuts') {
      return (
        <Sheet title="Edit shortcuts" onClose={close}>
          {shortcuts.map((item) => (
            <Pressable key={item.id} style={styles.listButton} accessibilityRole="button"
              accessibilityLabel={`Edit ${item.title}`} onPress={() => setPanel({ kind: 'shortcut', item })}>
              <Text style={[styles.entryTitle, styles.listTitle]}>{item.title}</Text>
              <Text style={styles.entryAmount}>{amount(item.paise)}</Text>
              <Icon name="right" size={17} color={colors.muted} />
            </Pressable>
          ))}
          <Action label="Add shortcut" onPress={() => setPanel({ kind: 'shortcut' })} />
        </Sheet>
      );
    }
    if (panel.kind === 'history') return <TransactionHistory entries={transactions} categories={book.categories}
      filters={panel.filters} onFilter={(filters) => setPanel({ ...panel, filters })} hidden={hidden}
      onClose={close} renderRow={entryRow} />;
    return (
      <Sheet title="Settings" onClose={close}>
        <Text style={sheetStyles.groupTitle}>Privacy</Text>
        <InkCheckbox label="Hide amounts" value={hidden} disabled={busy} onValueChange={toggleAmounts} />
        {lockSupported && !demo ? (
          <InkCheckbox label="Lock app" value={profile.appLock} disabled={busy} onValueChange={onLock} />
        ) : (
          <Text style={sheetStyles.paragraph}>
            {Platform.OS === 'web' ? 'This preview saves data in your browser. App lock is available on Android.'
              : demo ? 'App lock is available with your own ledger.' : 'Set a device screen lock to enable app lock.'}
          </Text>
        )}
        <BackupControls demo={demo} ledger={ledger} busy={busy}
          restore={data => onChange(old => ({ ...data, profile: { ...data.profile, appLock: old.profile.appLock } }))} />
        <ReminderSettings profile={profile} demo={demo} busy={busy} inAppOnly={inAppOnly}
          save={patch => onChange(old => ({ ...old, profile: { ...old.profile, ...patch } }))} />
        {errorLine}
        {demo && <Action label="Return to setup" onPress={onExitDemo} />}
      </Sheet>
    );
  }

  return {
    ledger, inAppOnly, date, demo, busy, error, onChange, compact, transactions, shortcuts, period, summary, book, hidden, path, savedOn,
    accent, amount, panel, setPanel, recent, latest, selected, overage, availableLow, dateRange, pendingReview,
    categoryName, entryRow, eraseEntry, logShortcut, toggleAmounts, renderPanel, openBudget, inspectDay,
    selection, setSelection, filters, setFilters, transfer, setTransfer,
  };
}

const DashboardContext = createContext<ReturnType<typeof useDashboardModel> | null>(null);

export function useDashboard() {
  const value = useContext(DashboardContext);
  if (!value) throw new Error('The dashboard must be open to use this screen.');
  return value;
}

export function Dashboard(props: Parameters<typeof useDashboardModel>[0]) {
  const model = useDashboardModel(props);
  const { panel, setPanel, renderPanel, path, latest, savedOn, busy, eraseEntry,
    hidden, amount, categoryName, overage, openBudget } = model;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <DashboardContext.Provider value={model}>
        <View style={styles.app} aria-hidden={panel !== null}
          importantForAccessibility={panel ? 'no-hide-descendants' : 'auto'}>
          <Tabs style={styles.screen} options={{ backBehavior: Platform.OS === 'web' ? 'fullHistory' : 'history' }}>
            <TabSlot style={styles.screen} />
            {path === savedOn && latest && (
              <AuroraCard compact style={[styles.feedback, styles.tabFeedback]}>
                <View style={styles.feedbackText} accessibilityLiveRegion="polite">
                  <Text style={styles.savedLabel} numberOfLines={1}>{latest.title} saved</Text>
                  {!hidden && overage > 0 &&
                    <Text style={styles.attention}>{categoryName(latest.category)} is {amount(overage)} over</Text>}
                </View>
                {!hidden && overage > 0 && (
                  <Pressable accessibilityRole="button" style={styles.undoButton} onPress={() => openBudget({
                    category: latest.category, amount: overage,
                  })}>
                    <Text style={styles.actionLabel}>Move money</Text>
                  </Pressable>
                )}
                {(hidden || overage <= 0) && (
                  <Pressable accessibilityRole="button" disabled={busy} style={styles.undoButton}
                    onPress={() => setPanel({ kind: 'edit', item: latest })}>
                    <Text style={styles.actionLabel}>Edit</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void eraseEntry(latest.id)} style={styles.undoButton}>
                  <Text style={styles.undoLabel}>Undo</Text>
                </Pressable>
              </AuroraCard>
            )}
            <TabList style={styles.dock} accessibilityRole="tablist">
              {tabs.map((tab) => {
                if (tab.icon === 'add') return (
                  <Pressable key={tab.name} accessibilityRole="button" accessibilityLabel={tab.name}
                    onPress={() => setPanel({ kind: 'add' })} style={[styles.navButton, styles.addButton]}>
                    <Icon name="add" size={26} color={colors.onAction} />
                  </Pressable>
                );
                const active = path === tab.href;
                return (
                  <TabTrigger key={tab.name} name={tab.icon} href={tab.href} accessibilityRole="tab"
                    aria-selected={active} accessibilityLabel={tab.name}
                    style={[styles.navButton, styles.navItem]}>
                    <Icon name={tab.icon} size={21} strokeWidth={active ? 2 : 1.5} color={active ? colors.link : colors.subtle} />
                    <Text style={[styles.navText, active && styles.navSelected]}>{tab.name}</Text>
                  </TabTrigger>
                );
              })}
            </TabList>
          </Tabs>
        </View>
        {renderPanel()}
      </DashboardContext.Provider>
    </SafeAreaView>
  );
}

export function HomeScreen() {
  const router = useRouter();

  const {
    ledger, busy, error, compact, demo, transactions, period, summary, hidden, amount, accent, date, dateRange,
    toggleAmounts, panel, setPanel, openBudget, inspectDay, pendingReview, availableLow, recent,
    categoryName, logShortcut, entryRow, shortcuts,
  } = useDashboard();
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const plan = useMemo(() => period && !hidden ? outlook(ledger, period, summary) : null,
    [ledger, period, summary, hidden]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  function beginSwipe(event: GestureResponderEvent) {
    const points = event.nativeEvent.touches;
    touch.current = points.length === 1 ? { x: points[0].pageX, y: points[0].pageY } : null;
  }
  function finishSwipe(event: GestureResponderEvent) {
    const start = touch.current;
    touch.current = null;
    const end = event.nativeEvent.changedTouches[0];
    if (!plan || !start || !end) return;
    const dx = end.pageX - start.x;
    if (Math.abs(dx) < 40 || Math.abs(dx) < 1.5 * Math.abs(end.pageY - start.y)) return;
    setPage(current => Math.min(2, Math.max(0, current + (dx < 0 ? 1 : -1))));
    setExpanded(false);
  }
  useEffect(() => {
    setPage(0);
    setExpanded(false);
  }, [period?.start, hidden]);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (!ledger.profile.logAt) return;
    const timer = setInterval(() => setClock(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [ledger.profile.logAt]);
  const time = String(clock.getHours()).padStart(2, '0') + ':' + String(clock.getMinutes()).padStart(2, '0');
  const logDue = ledger.profile.logAt && time >= ledger.profile.logAt
    && !transactions.some(item => item.date === date && item.kind === 'expense');
  const daily = !!plan && page === 1;
  const forecast = !!plan && page === 2;
  const shortfall = forecast && plan.forecast < 0;
  const title = daily ? 'Left for today' : forecast ? (shortfall ? 'Projected shortfall' : 'Projected cash left')
    : !period ? 'Available cash' : !hidden && summary.budgetLeft < 0 ? 'Over budget' : 'Budget left';
  const balanceLabel = amount(daily ? plan.daily : forecast ? Math.abs(plan.forecast)
    : period ? Math.abs(summary.budgetLeft) : summary.available);
  const subtitle = daily ? 'After bills and savings' : forecast && period ? 'By ' + shortDate(period.end)
    : (availableLow && summary.available >= 0 ? 'Only ' : '') + amount(summary.available) + ' available';
  const attention = shortfall || (page === 0 && availableLow);
  const warnings = categoryWarnings(ledger, date);
  const due = pending(ledger).filter(bill => bill.due <= date);
  return (
    <>
      <View style={[styles.header, compact && styles.compactPadding]}>
        <Text accessibilityRole="header" accessibilityLabel="baaki." style={styles.wordmark}>
          baaki<Text style={{ color: accent }}>.</Text>
        </Text>
        <View style={styles.headerActions}>
          <Text style={styles.periodLabel}>
            {demo ? (compact ? 'Sample\n' : 'Sample · ') : ''}{dateRange}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
            disabled={busy} onPress={toggleAmounts} style={styles.headerButton}>
            <Icon name={hidden ? 'eyeOff' : 'eye'} color={colors.muted} size={18} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Privacy settings" onPress={() => setPanel({ kind: 'settings' })}
            style={[styles.headerButton, styles.eyeButton]}>
            <Icon name="settings" color={colors.muted} size={18} />
          </Pressable>
        </View>
      </View>
      <ScrollView style={styles.screen} contentContainerStyle={[styles.main, compact && styles.compactPadding]}>
        <View style={styles.hero} onTouchStart={beginSwipe} onTouchEnd={finishSwipe}
          onTouchCancel={() => { touch.current = null; }}>
          <View style={styles.balanceBlock}>
            <Text style={styles.eyebrow}>{title}</Text>
            <Text accessibilityLiveRegion="polite" adjustsFontSizeToFit
              style={[styles.balance, shortfall && styles.shortfall, (compact || balanceLabel.length > 6) && styles.balanceCompact,
                balanceLabel.length > (compact ? 7 : 9) && styles.longBalance]}>
              {balanceLabel}
            </Text>
            {period && (hidden ? <Text style={styles.available}>Amounts hidden</Text> :
              <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
                accessibilityLabel={page === 0 ? `Cash breakdown, ${amount(summary.available)} available` : title + ' breakdown'}
                onPress={() => setExpanded(!expanded)} style={styles.cashToggle}>
                <Text style={[styles.available, attention && styles.attention]}>{subtitle}</Text>
                <Icon name={expanded ? 'up' : 'down'} size={16} color={attention ? colors.warning : colors.muted} />
              </Pressable>)}
          </View>
          {period && <Countdown daysLeft={summary.daysLeft} totalDays={period.days} accent={accent} compact={compact} />}
        </View>
        {plan && <View style={styles.modes}>
          {['Budget', 'Today', 'Forecast'].map((label, index) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={label + ' overview'}
              accessibilityState={{ selected: index === page }}
              onPress={() => { setPage(index); setExpanded(false); }}
              style={[styles.mode, page === index && styles.activeMode]}>
              <Text style={[styles.modeText, page === index && styles.activeText]}>{label}</Text>
            </Pressable>
          ))}
        </View>}
        {period && plan && expanded && <View>
          {page === 0 && <>
            <DetailRow label="Total balance" value={amount(summary.balance)} />
            <DetailRow label="Reserved for goals" value={amount(summary.balance - summary.available)} />
          </>}
          <DetailRow label="Available cash" value={amount(summary.available)} />
          {page !== 0 && <DetailRow label={'Unpaid bills through ' + shortDate(period.end)} value={amount(plan.due)} />}
          {daily && <>
            <DetailRow label="Other spending today" value={amount(plan.today)} />
            <Text style={sheetStyles.paragraph}>We divide the smaller of your available cash and remaining budget at the start of today, less unpaid bills, across the remaining days. Today’s purchases reduce your share.</Text>
          </>}
          {forecast && <>
            <DetailRow label="Estimated future spending" value={amount(plan.futureSpending)} />
            <Text style={sheetStyles.paragraph}>Based on average spending so far this period. Bills are counted separately. Future income and purchases from savings are excluded.</Text>
          </>}
        </View>}
        {period ? <AuroraCard compact style={styles.chart}>
          <PaceChart period={period} summary={summary} accent={accent} hidden={hidden}
            labels={[shortDate(period.start), `Today · ${shortDate(date)}`, shortDate(period.end)]}
            onInspect={inspectDay} />
          <ReportButton label="View full report" onPress={() => inspectDay(period.today)} />
        </AuroraCard> : <Action label="Set budget dates" onPress={() => openBudget()} />}
        {due.length > 0 && <Action label={due.length === 1
          ? (hidden ? '1 bill due' : due[0].title + (due[0].due < date ? ' overdue' : ' due today'))
          : due.length + ' bills due'} secondary onPress={() => router.navigate('/planner')} />}
        {logDue && <Action label="Log today’s expenses" secondary onPress={() => setPanel({ kind: 'add' })} />}
        {warnings.length > 0 && !hidden && <Action label={categoryName(warnings[0]) + ' · 80% or more used'}
          secondary onPress={() => openBudget()} />}
        {pendingReview && <Action label="Budget review pending" secondary onPress={() => openBudget()} />}
        <QuickAdd shortcuts={shortcuts} hidden={hidden} compact={compact}
          onAdd={() => setPanel({ kind: 'shortcut' })} onManage={() => setPanel({ kind: 'shortcuts' })}
          onEdit={(item) => setPanel({ kind: 'shortcut', item })} onLog={(item) => void logShortcut(item)} />
        <View style={styles.activity}>
          <View style={styles.activityHeading}>
            <Text style={styles.sectionTitle}>Recent activity</Text>
            {transactions.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="View all transactions"
                style={styles.allButton} onPress={() => setPanel({ kind: 'history', filters: {} })}>
                <Text style={styles.dateLabel}>View all</Text>
                <Icon name="right" color={colors.muted} size={15} />
              </Pressable>
            )}
          </View>
          {error && !panel ? <Text accessibilityRole="alert" style={styles.attention}>{error}</Text> : null}
          {recent.length ? recent.map(entryRow) : (
            <AuroraCard compact style={styles.empty}>
              <Icon name="receipt" color={colors.muted} size={22} />
              <View style={styles.feedbackText}>
                <Text style={styles.entryTitle}>No transactions yet</Text>
                <Text style={styles.dateLabel}>Try a shortcut or tap + to add one.</Text>
              </View>
            </AuroraCard>
          )}
        </View>
      </ScrollView>
    </>
  );
}

function Action({ label, onPress, disabled, secondary }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[secondary ? styles.secondaryAction : sheetStyles.primary, disabled && styles.disabled]}>
      <Text style={secondary ? styles.actionLabel : sheetStyles.primaryText}>{label}</Text>
    </Pressable>
  );
}

function TransactionRow({ expense, hidden, categoryName, showYear, onPress }: {
  expense: DatedExpense;
  hidden: boolean;
  categoryName: string;
  showYear: boolean;
  onPress: () => void;
}) {
  const isIncome = expense.kind === 'income';
  const icon = isIncome ? 'income' : categoryIcon(expense.category);
  const paidBack = received(expense.shares);
  const repayment = paidBack && !hidden
    ? ' · ' + formatMoney(paidBack) + ' repaid · ' + formatMoney(expense.paise - paidBack) + ' net'
    : expense.shares?.length ? ' · Shared' : '';
  const label = isIncome ? 'Income' : categoryName + repayment;
  const date = shortDate(expense.date) + (showYear ? ' ' + expense.date.slice(0, 4) : '');

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit transaction ${expense.title}`}
      style={({ pressed }) => [styles.entry, pressed && sheetStyles.pressed]} onPress={onPress}>
      <View style={styles.entryIcon}>
        <Icon name={icon} size={18} color={isIncome && !hidden ? colors.link : colors.muted} />
      </View>
      <View style={styles.entryDetails}>
        <Text numberOfLines={2} style={styles.entryTitle}>{expense.title}</Text>
        <Text style={styles.dateLabel}>{label} · {date}{expense.method ? ' · ' + expense.method : ''}</Text>
      </View>
      <Text adjustsFontSizeToFit style={[styles.entryAmount, isIncome && !hidden && styles.income]}>
        {isIncome && !hidden ? '+' : ''}{formatMoney(isIncome ? expense.paise : -expense.paise, hidden)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  safe: { flex: 1, backgroundColor: colors.background },
  app: { width: '100%', maxWidth: 480, alignSelf: 'center', flex: 1 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    minHeight: 64, paddingHorizontal: 20, gap: 8,
  },
  compactPadding: { paddingHorizontal: 16 },
  wordmark: { color: colors.text, fontSize: 28, fontFamily: fonts.strong, letterSpacing: -1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  headerButton: { minHeight: 48, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  eyeButton: { width: 48, marginRight: -12 },
  periodLabel: { color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: 'right', flexShrink: 1 },
  main: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8,
    ...(Platform.OS === 'web' ? { touchAction: 'pan-y' } : {}) },
  modes: { flexDirection: 'row', marginTop: 8, borderBottomWidth: 1, borderColor: colors.line },
  mode: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  modeText: { color: colors.subtle, fontFamily: fonts.medium, fontSize: 14 },
  activeMode: { borderColor: colors.link },
  activeText: { color: colors.text },
  shortfall: { color: colors.negative },
  balanceBlock: { flex: 1, minWidth: 0 },
  eyebrow: { color: colors.muted, fontSize: 14, fontFamily: fonts.medium },
  balance: {
    color: colors.text, fontSize: 56, fontFamily: fonts.medium, letterSpacing: -2,
    fontVariant: ['tabular-nums'], marginTop: 2, marginBottom: 4,
  },
  longBalance: { fontSize: 28, letterSpacing: -0.5 },
  balanceCompact: { fontSize: 40, letterSpacing: -1 },
  cashToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, marginVertical: -10 },
  available: { flexShrink: 1, color: colors.muted, fontFamily: fonts.regular, fontSize: 13 },
  attention: { color: colors.warning, fontFamily: fonts.regular, fontSize: 13 },
  chart: { marginTop: 12, paddingBottom: 0 },
  sectionTitle: { color: colors.text, fontSize: 17, fontFamily: fonts.strong },
  activity: { marginTop: 16 },
  activityHeading: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
  },
  dateLabel: { color: colors.muted, fontFamily: fonts.regular, fontSize: 12 },
  allButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  feedback: {
    marginTop: 8, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
  },
  feedbackText: { flex: 1, gap: 4, paddingVertical: 8 },
  savedLabel: { color: colors.text, fontSize: 13, fontFamily: fonts.medium },
  undoButton: { minHeight: 44, minWidth: 49, justifyContent: 'center', alignItems: 'center' },
  undoLabel: { color: colors.link, fontSize: 14, fontFamily: fonts.strong },
  empty: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  entryIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.sheet, alignItems: 'center', justifyContent: 'center' },
  entryDetails: { flex: 1, gap: 4 },
  entryTitle: { color: colors.text, fontSize: 15, fontFamily: fonts.medium },
  entryAmount: { maxWidth: '48%', color: colors.text, fontSize: 15, fontFamily: fonts.strong, fontVariant: ['tabular-nums'] },
  dock: {
    flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center',
    paddingHorizontal: 4, paddingVertical: 8, minHeight: 68, backgroundColor: colors.background, borderTopWidth: 1, borderColor: colors.line,
  },
  navButton: { flexDirection: 'column', minHeight: 48, justifyContent: 'center', alignItems: 'center', gap: 4 },
  navItem: { flex: 1 },
  tabFeedback: { marginHorizontal: 20 },
  navText: { color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: 'center' },
  navSelected: { color: colors.link, fontFamily: fonts.strong },
  addButton: { flexShrink: 0, height: 48, width: 48, borderRadius: 16, backgroundColor: colors.action, marginHorizontal: 8 },
  income: { color: paceColors.below },
  secondaryAction: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  actionLabel: { color: colors.link, fontSize: 14, fontFamily: fonts.strong },
  disabled: { opacity: 0.45 },
  listButton: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line,
  },
  listTitle: { flex: 1 },
});
