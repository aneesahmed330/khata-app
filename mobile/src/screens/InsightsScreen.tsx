import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChartPie,
  ChevronDown,
  ChevronRight,
  CloudOff,
} from 'lucide-react-native';
import { apiFetch, ApiError, peekCache } from '../lib/api';
import {
  ChartsSection,
  Donut,
  distinctColors,
  type DonutSlice,
} from '../components/InsightsCharts';
import {
  Group,
  IconSquare,
  LargeTitle,
  Row,
  SectionHeader,
  Segmented,
  categorySpec,
  useIsDark,
} from '../components/ui/Kit';
import { StatTile, DeltaText } from '../components/ui/StatTile';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { chevron, tint } from '../lib/colors';
import { rsWhole, useHideAmounts } from '../lib/money';
import { Heatmap } from '../components/analytics/Heatmap';
import { MonthBars } from '../components/analytics/MonthBars';
import { WeekdayBars } from '../components/analytics/WeekdayBars';
import { RecurringSection } from '../components/analytics/RecurringSection';
import { useAnalytics } from '../components/analytics/useAnalytics';
import { useScrollReset } from '../lib/useScrollReset';

// Mirrors app/(app)/insights/page.tsx (web) — same /api/insights payload,
// rendered as one scroll screen instead of server-side sections.

interface Totals {
  spent: number;
  received: number;
  net: number;
  spendDeltaPct: number | null;
  incomeDeltaPct: number | null;
}

interface DailyPoint {
  label: string;
  fullLabel: string;
  value: number;
}

interface RankItem {
  name: string;
  total: number;
}

interface RankChild {
  id: string;
  name: string;
  total: number;
  items?: RankItem[];
}

interface RankRow {
  id: string;
  name: string;
  total: number;
  deltaPct: number | null;
  children?: RankChild[];
  items?: RankItem[];
}

interface InsightsData {
  totals: Totals;
  daily: DailyPoint[];
  donutSlices: DonutSlice[];
  rows: RankRow[];
  spendTotal: number;
}

// A one-line takeaway instead of making the user do the arithmetic
// themselves — skipped entirely when there's nothing meaningful to say
// (no prior-period comparison, or the change is small enough to be noise).
function buildInsight(totals: Totals, rows: RankRow[]): string | null {
  if (totals.spendDeltaPct === null) return null;
  const pct = Math.round(totals.spendDeltaPct);
  if (Math.abs(pct) < 3) return null;
  const direction = pct > 0 ? 'more' : 'less';
  const topCategory = rows[0]?.name;
  const base = `You spent ${Math.abs(pct)}% ${direction} than last period`;
  return topCategory ? `${base}, mostly on ${topCategory}` : base;
}

type RangeKey = 'month' | '30d' | '3m' | '6m' | '1y';

const RANGES: { value: RangeKey; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: '30d', label: '30D' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1Y' },
];

function pctOf(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

// Indent that lines sub-rows up with the parent row's title (16 pad + 30
// icon + 12 gap).
const SUB_INDENT = 58;

function ItemLines({
  items,
  parentTotal,
  indent,
}: {
  items: RankItem[];
  parentTotal: number;
  indent: number;
}) {
  const { show } = useHideAmounts();
  return (
    <View className="gap-2 pb-3 pr-4" style={{ paddingLeft: indent }}>
      {items
        .slice()
        .sort((a, b) => b.total - a.total)
        .map(item => (
          <View
            key={item.name}
            className="flex-row items-baseline justify-between gap-3"
          >
            <Text
              className="min-w-0 flex-1 text-[13px] text-secondary dark:text-secondary-dark"
              numberOfLines={1}
            >
              {item.name}
            </Text>
            <Text className="text-[13px] tabular-nums text-secondary dark:text-secondary-dark">
              {pctOf(item.total, parentTotal)}% · {show(rsWhole(item.total))}
            </Text>
          </View>
        ))}
    </View>
  );
}

function ExpandIcon({ open }: { open: boolean }) {
  const isDark = useIsDark();
  const Icon = open ? ChevronDown : ChevronRight;
  return <Icon size={16} color={chevron(isDark)} strokeWidth={1.75} />;
}

function ChildRow({
  child,
  parentTotal,
}: {
  child: RankChild;
  parentTotal: number;
}) {
  const { show } = useHideAmounts();
  const [open, setOpen] = useState(false);
  const hasItems = Boolean(child.items && child.items.length > 0);

  return (
    <View>
      <Row
        minHeight={44}
        left={<View className="w-[30px]" />}
        title={
          <Text
            className="text-[15px] text-label dark:text-label-dark"
            numberOfLines={1}
          >
            {child.name}
          </Text>
        }
        value={
          <Text className="text-[15px] tabular-nums text-secondary dark:text-secondary-dark">
            {pctOf(child.total, parentTotal)}% · {show(rsWhole(child.total))}
          </Text>
        }
        right={hasItems ? <ExpandIcon open={open} /> : undefined}
        onPress={hasItems ? () => setOpen(v => !v) : undefined}
      />
      {open && hasItems ? (
        <ItemLines
          items={child.items!}
          parentTotal={child.total}
          indent={SUB_INDENT + 12}
        />
      ) : null}
    </View>
  );
}

function CategoryRow({
  row,
  total,
  color,
  isOpen,
  onToggle,
}: {
  row: RankRow;
  total: number;
  color: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { show } = useHideAmounts();
  const hasChildren = Boolean(row.children && row.children.length > 0);
  const hasOwnItems = Boolean(row.items && row.items.length > 0);
  const canExpand = hasChildren || hasOwnItems;
  const delta =
    row.deltaPct !== null && Math.round(row.deltaPct) !== 0
      ? `${row.deltaPct > 0 ? '+' : '−'}${Math.abs(
          Math.round(row.deltaPct),
        )}% vs last period`
      : undefined;

  return (
    <View>
      <Row
        left={<IconSquare icon={categorySpec(row.name).icon} color={color} />}
        title={row.name}
        subtitle={delta}
        value={show(rsWhole(row.total))}
        valueSub={`${pctOf(row.total, total)}%`}
        right={canExpand ? <ExpandIcon open={isOpen} /> : undefined}
        onPress={canExpand ? onToggle : undefined}
      />
      {isOpen && hasChildren
        ? row
            .children!.slice()
            .sort((a, b) => b.total - a.total)
            .map(child => (
              <ChildRow key={child.id} child={child} parentTotal={row.total} />
            ))
        : null}
      {isOpen && !hasChildren && hasOwnItems ? (
        <ItemLines
          items={row.items!}
          parentTotal={row.total}
          indent={SUB_INDENT}
        />
      ) : null}
    </View>
  );
}

function WhereItWent({
  slices,
  rows,
  total,
  insight,
}: {
  slices: DonutSlice[];
  rows: RankRow[];
  total: number;
  insight: string | null;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  // Row i lines up with donutSlices[i] on the API (both sorted by spend,
  // the donut folding the tail into "Other"), so one color list serves both.
  const colors = distinctColors(rows.map(r => r.name));
  const coloredSlices = slices.map((s, i) =>
    s.isOther ? s : { ...s, color: colors[i] },
  );

  return (
    <Group>
      {slices.length > 0 ? (
        <View className="p-4">
          <Donut
            slices={coloredSlices}
            total={total}
            centerLabel="Spent"
            aside={
              <View className="min-w-0 flex-1 gap-2">
                <Text className="text-[15px] leading-[21px] text-label dark:text-label-dark">
                  {insight ?? `Spread across ${rows.length} categories`}
                </Text>
                <Text className="text-[13px] text-secondary dark:text-secondary-dark">
                  Tap a slice to see its share
                </Text>
              </View>
            }
          />
        </View>
      ) : (
        <Text className="p-4 text-[15px] text-secondary dark:text-secondary-dark">
          {insight ?? 'No spending in this range'}
        </Text>
      )}
      {rows.map((row, i) => (
        <CategoryRow
          key={row.id}
          row={row}
          total={total}
          color={colors[i]!}
          isOpen={expanded === row.id}
          onToggle={() => setExpanded(expanded === row.id ? null : row.id)}
        />
      ))}
    </Group>
  );
}

export function InsightsScreen() {
  const scrollRef = useScrollReset<ScrollView>();
  const insets = useSafeAreaInsets();
  const isDark = useIsDark();
  const accent = tint(isDark);
  const { show } = useHideAmounts();
  const [range, setRange] = useState<RangeKey>('month');
  const [data, setData] = useState<InsightsData | null>(() => peekCache('/api/insights?range=month'));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !peekCache('/api/insights?range=month'));
  const [refreshing, setRefreshing] = useState(false);
  const { analytics, reloadAnalytics } = useAnalytics();

  useEffect(() => {
    reloadAnalytics();
  }, [reloadAnalytics]);

  const load = useCallback(
    async (isRefresh = false) => {
      const cached = peekCache<InsightsData>(`/api/insights?range=${range}`);
      if (cached) setData(cached);
      if (isRefresh) {
        setRefreshing(true);
        reloadAnalytics();
      } else if (!cached) setLoading(true);
      setError(null);
      try {
        const result = await apiFetch<InsightsData>(
          `/api/insights?range=${range}`,
        );
        setData(result);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Couldn't reach the server.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range, reloadAnalytics],
  );

  useEffect(() => {
    load();
  }, [load]);

  const header = (
    <View className="pb-2">
      <LargeTitle title="Insights" top={insets.top} />
      <Segmented
        options={RANGES}
        value={range}
        onChange={setRange}
        className="mx-4 mt-2"
      />
    </View>
  );

  if (loading) {
    return (
      <View className="flex-1 bg-grouped dark:bg-grouped-dark">
        {header}
        <View className="gap-4 px-4 pt-4">
          <SkeletonCard height={110} />
          <SkeletonCard height={220} />
          <SkeletonCard height={180} />
        </View>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View className="flex-1 bg-grouped dark:bg-grouped-dark">
        {header}
        <EmptyState
          icon={CloudOff}
          title="Couldn't load insights"
          message={error ?? "Couldn't reach the server."}
          actionLabel="Retry"
          onAction={() => load()}
        />
      </View>
    );
  }

  const { totals, donutSlices, rows, spendTotal } = data;
  const empty = totals.spent === 0 && totals.received === 0;
  const insight = buildInsight(totals, rows);

  return (
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      {header}
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={accent}
            colors={[accent]}
          />
        }
      >
        {empty ? (
          <EmptyState
            icon={ChartPie}
            title="Nothing in this range"
            message="Entries you add in this period show up here."
          />
        ) : (
          <>
            <Group className="mt-4 flex-row">
              <StatTile
                label="Spent"
                value={show(rsWhole(totals.spent))}
                delta={<DeltaText pct={totals.spendDeltaPct} goodWhen="down" />}
              />
              <View className="my-3 w-px bg-separator dark:bg-separator-dark" />
              <StatTile
                label="Received"
                value={show(rsWhole(totals.received))}
                delta={<DeltaText pct={totals.incomeDeltaPct} goodWhen="up" />}
              />
              <View className="my-3 w-px bg-separator dark:bg-separator-dark" />
              <StatTile
                label="Net"
                value={show(rsWhole(totals.net, { sign: true }))}
                toneClassName={
                  totals.net > 0
                    ? 'text-positive dark:text-positive-dark'
                    : totals.net < 0
                    ? 'text-negative dark:text-negative-dark'
                    : ''
                }
              />
            </Group>

            <SectionHeader title="Where it went" />
            <WhereItWent
              slices={donutSlices}
              rows={rows}
              total={spendTotal}
              insight={insight}
            />
          </>
        )}

        <ChartsSection range={range} />

        {analytics ? (
          <>
            <Heatmap days={analytics.heat} />
            <MonthBars months={analytics.months} />
            <WeekdayBars weekdays={analytics.weekdays} />
            <RecurringSection items={analytics.recurring} />
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
