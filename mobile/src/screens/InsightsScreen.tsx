import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, Animated } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrendingUp, TrendingDown } from 'lucide-react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useColorScheme } from 'nativewind';
import { apiFetch, ApiError } from '../lib/api';
import { useAccent } from '../lib/accent';
import {
  ChartsSection,
  useChartReveal,
  revealStyle,
} from '../components/InsightsCharts';
import { Card } from '../components/ui/Card';
import { PageTitle, SectionLabel } from '../components/ui/Typography';
import { StatTile, DeltaText } from '../components/ui/StatTile';
import { SkeletonCard } from '../components/ui/Skeleton';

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

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  isOther?: boolean;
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

// Ported from lib/format.ts (web app). PKR uses lakh/crore grouping —
// 1,24,500 not 124,500 — so Intl.NumberFormat can't be trusted here either.
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(',')},${last3}`;
}

function formatPKRWhole(amount: number): string {
  const negative = amount < 0;
  const grouped = groupIndian(String(Math.round(Math.abs(amount))));
  return negative ? `-${grouped}` : grouped;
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
  return topCategory ? `${base} — mostly on ${topCategory}.` : `${base}.`;
}

const RANGES: { key: string; label: string }[] = [
  { key: 'month', label: 'Month' },
  { key: '30d', label: '30D' },
  { key: '3m', label: '3M' },
  { key: '6m', label: '6M' },
  { key: '1y', label: '1Y' },
];

function RangeChips({
  active,
  onChange,
}: {
  active: string;
  onChange: (key: string) => void;
}) {
  const { color } = useAccent();
  return (
    <View className="flex-row gap-0.5 rounded-xl border border-neutral-200 bg-neutral-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-800">
      {RANGES.map(r => {
        const isActive = r.key === active;
        return (
          <AnimatedPressable
            key={r.key}
            onPress={() => onChange(r.key)}
            className="flex-1 rounded-[10px] py-1.5 active:opacity-70"
            style={isActive ? { backgroundColor: color } : undefined}
          >
            <Text
              className={`text-center text-[14px] font-medium ${
                isActive
                  ? 'text-white'
                  : 'text-neutral-400 dark:text-neutral-500'
              }`}
            >
              {r.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

// Fixed categorical palette, addressed by position — a slice keeps its
// color as data reranks, same discipline as the web app's cat-1..4 tokens.
const DONUT_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];
const OTHER_COLOR = '#9ca3af';

const DONUT_SIZE = 168;
const DONUT_STROKE = 26;
const DONUT_R = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_GAP_PCT = 0.7;
// This react-native-svg version's Circle has no `pathLength` prop (unlike
// the web SVG spec the Donut.tsx original relies on) — dasharray/dashoffset
// have to be real stroke units here, not 0-100 percentages.
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_R;

export function Donut({
  slices,
  total,
}: {
  slices: DonutSlice[];
  total: number;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const reveal = useChartReveal(slices);
  if (total <= 0 || slices.length === 0) return null;

  const usablePct = 100 - DONUT_GAP_PCT * slices.length;
  let cursor = 0;
  const arcs = slices.map((s, i) => {
    const lengthPct = Math.max((s.value / total) * usablePct, 0);
    const offsetPct = 100 - cursor;
    cursor += lengthPct + DONUT_GAP_PCT;
    const color = s.isOther
      ? OTHER_COLOR
      : DONUT_COLORS[i % DONUT_COLORS.length]!;
    return { ...s, lengthPct, offsetPct, color };
  });

  const activeArc = selected ? arcs.find(a => a.key === selected) : undefined;

  return (
    <Animated.View style={revealStyle(reveal)}>
      <View className="flex-row items-center gap-5">
        <View style={{ width: DONUT_SIZE, height: DONUT_SIZE }}>
          <Svg
            width={DONUT_SIZE}
            height={DONUT_SIZE}
            viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}
          >
            <Circle
              cx={DONUT_SIZE / 2}
              cy={DONUT_SIZE / 2}
              r={DONUT_R}
              fill="none"
              strokeWidth={DONUT_STROKE}
              stroke={isDark ? '#3f3f46' : '#e5e5e5'}
            />
            <G transform={`rotate(-90 ${DONUT_SIZE / 2} ${DONUT_SIZE / 2})`}>
              {arcs.map(a => {
                const dim = selected !== null && selected !== a.key;
                return (
                  <Circle
                    key={a.key}
                    cx={DONUT_SIZE / 2}
                    cy={DONUT_SIZE / 2}
                    r={DONUT_R}
                    fill="none"
                    strokeWidth={DONUT_STROKE}
                    stroke={a.color}
                    strokeOpacity={dim ? 0.3 : 1}
                    strokeDasharray={`${
                      (a.lengthPct / 100) * DONUT_CIRCUMFERENCE
                    } ${
                      DONUT_CIRCUMFERENCE -
                      (a.lengthPct / 100) * DONUT_CIRCUMFERENCE
                    }`}
                    strokeDashoffset={(a.offsetPct / 100) * DONUT_CIRCUMFERENCE}
                    onPress={() =>
                      setSelected(selected === a.key ? null : a.key)
                    }
                  />
                );
              })}
            </G>
          </Svg>
          <View
            pointerEvents="none"
            className="absolute inset-0 items-center justify-center"
          >
            <Text className="text-[13px] text-neutral-400 dark:text-neutral-500">
              {activeArc ? activeArc.label : 'Total'}
            </Text>
            <Text className="text-[19px] font-semibold text-neutral-900 dark:text-neutral-50">
              {formatPKRWhole(activeArc ? activeArc.value : total)}
            </Text>
          </View>
        </View>

        <View className="min-w-0 flex-1 gap-2">
          {arcs.map(a => {
            const pct = total > 0 ? Math.round((a.value / total) * 100) : 0;
            const dim = selected !== null && selected !== a.key;
            return (
              <AnimatedPressable
                key={a.key}
                onPress={() => setSelected(selected === a.key ? null : a.key)}
                className={`flex-row items-center gap-2 active:opacity-70 ${
                  dim ? 'opacity-40' : ''
                }`}
              >
                <View
                  style={{ backgroundColor: a.color }}
                  className="h-2.5 w-2.5 rounded-sm"
                />
                <Text
                  className="min-w-0 flex-1 text-[15px] text-neutral-900 dark:text-neutral-50"
                  numberOfLines={1}
                >
                  {a.label}
                </Text>
                <Text className="text-[14px] text-neutral-400 dark:text-neutral-500">
                  {pct}%
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}

function ItemRows({
  items,
  parentTotal,
}: {
  items: RankItem[];
  parentTotal: number;
}) {
  return (
    <View className="gap-1.5">
      {items
        .slice()
        .sort((a, b) => b.total - a.total)
        .map(item => {
          const share =
            parentTotal > 0 ? Math.round((item.total / parentTotal) * 100) : 0;
          return (
            <View
              key={item.name}
              className="flex-row items-baseline justify-between gap-3"
            >
              <Text
                className="min-w-0 flex-1 text-[13px] text-neutral-400 dark:text-neutral-500"
                numberOfLines={1}
              >
                {item.name}
              </Text>
              <View className="flex-row items-baseline gap-2">
                <Text className="text-[12px] text-neutral-400 dark:text-neutral-500">
                  {share}%
                </Text>
                <Text className="text-[13px] text-neutral-400 dark:text-neutral-500">
                  {formatPKRWhole(item.total)}
                </Text>
              </View>
            </View>
          );
        })}
    </View>
  );
}

function ChildRow({
  child,
  parentTotal,
}: {
  child: RankChild;
  parentTotal: number;
}) {
  const { color } = useAccent();
  const [open, setOpen] = useState(false);
  const hasItems = Boolean(child.items && child.items.length > 0);
  const share =
    parentTotal > 0 ? Math.round((child.total / parentTotal) * 100) : 0;
  const widthPct =
    parentTotal > 0 ? Math.max((child.total / parentTotal) * 100, 2) : 2;

  return (
    <View>
      <AnimatedPressable
        onPress={() => hasItems && setOpen(v => !v)}
        disabled={!hasItems}
        className="mb-1 flex-row items-baseline justify-between gap-3 active:opacity-70"
      >
        <Text
          className="min-w-0 flex-1 text-[15px] text-neutral-600 dark:text-neutral-400"
          numberOfLines={1}
        >
          {hasItems ? (open ? '▾ ' : '▸ ') : ''}
          {child.name}
        </Text>
        <View className="flex-row items-baseline gap-2">
          <Text className="text-[12px] text-neutral-400 dark:text-neutral-500">
            {share}%
          </Text>
          <Text className="text-[14px] text-neutral-600 dark:text-neutral-400">
            {formatPKRWhole(child.total)}
          </Text>
        </View>
      </AnimatedPressable>
      <View className="h-1 w-full rounded-full bg-neutral-100 dark:bg-zinc-800">
        <View
          style={{
            width: `${widthPct}%`,
            backgroundColor: color,
            opacity: 0.6,
          }}
          className="h-1 rounded-full"
        />
      </View>
      {open && hasItems ? (
        <View className="mt-2.5 border-l border-neutral-200 pl-3 dark:border-zinc-800">
          <ItemRows items={child.items!} parentTotal={child.total} />
        </View>
      ) : null}
    </View>
  );
}

function RootRow({
  row,
  total,
  max,
  barColor,
  isOpen,
  onToggle,
}: {
  row: RankRow;
  total: number;
  max: number;
  barColor: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const share = total > 0 ? Math.round((row.total / total) * 100) : 0;
  const widthPct = Math.max((row.total / max) * 100, 1.5);
  const hasChildren = Boolean(row.children && row.children.length > 0);
  const hasOwnItems = Boolean(row.items && row.items.length > 0);
  const canExpand = hasChildren || hasOwnItems;

  return (
    <View className="py-2.5">
      <AnimatedPressable
        onPress={() => canExpand && onToggle()}
        disabled={!canExpand}
        className="flex-row items-baseline justify-between gap-3 active:opacity-70"
      >
        <View className="min-w-0 flex-1 flex-row items-baseline gap-2">
          <View
            style={{ backgroundColor: barColor }}
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
          />
          <Text
            className="min-w-0 flex-1 text-[16px] text-neutral-900 dark:text-neutral-50"
            numberOfLines={1}
          >
            {canExpand ? (isOpen ? '▾ ' : '▸ ') : ''}
            {row.name}
          </Text>
        </View>
        <View className="flex-row items-baseline gap-2.5">
          {row.deltaPct !== null && Math.round(row.deltaPct) !== 0 ? (
            <Text
              className={`text-[13px] ${
                row.deltaPct > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {row.deltaPct > 0 ? '+' : '−'}
              {Math.abs(Math.round(row.deltaPct))}%
            </Text>
          ) : null}
          <Text className="text-[13px] text-neutral-400 dark:text-neutral-500">
            {share}%
          </Text>
          <Text className="text-[16px] font-medium text-neutral-900 dark:text-neutral-50">
            {formatPKRWhole(row.total)}
          </Text>
        </View>
      </AnimatedPressable>

      <View className="mt-1.5 h-1.5 w-full rounded-full bg-neutral-100 dark:bg-zinc-800">
        <View
          style={{ width: `${widthPct}%`, backgroundColor: barColor }}
          className="h-1.5 rounded-full"
        />
      </View>

      {isOpen && hasChildren ? (
        <View className="mt-3 gap-2.5 border-l border-neutral-200 pl-3 dark:border-zinc-800">
          {row
            .children!.slice()
            .sort((a, b) => b.total - a.total)
            .map(child => (
              <ChildRow key={child.id} child={child} parentTotal={row.total} />
            ))}
        </View>
      ) : isOpen && hasOwnItems ? (
        <View className="mt-3 border-l border-neutral-200 pl-3 dark:border-zinc-800">
          <ItemRows items={row.items!} parentTotal={row.total} />
        </View>
      ) : null}
    </View>
  );
}

// Row i here lines up with donutSlices[i] on the API — both are the same
// `rows` array sorted by spend descending, with the donut only keeping the
// first DONUT_MAX_SLICES (4, matching DONUT_COLORS.length) before folding
// the rest into "Other". Reusing the same palette by index makes this list
// and the donut above read as one system instead of two unrelated charts.
function RankBars({ rows, total }: { rows: RankRow[]; total: number }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map(r => r.total), 1);

  return (
    <View>
      {rows.map((row, i) => (
        <View
          key={row.id}
          className={
            i > 0 ? 'border-t border-neutral-100 dark:border-zinc-800' : ''
          }
        >
          <RootRow
            row={row}
            total={total}
            max={max}
            barColor={i < DONUT_COLORS.length ? DONUT_COLORS[i]! : OTHER_COLOR}
            isOpen={expanded === row.id}
            onToggle={() => setExpanded(expanded === row.id ? null : row.id)}
          />
        </View>
      ))}
    </View>
  );
}

export function InsightsScreen() {
  const insets = useSafeAreaInsets();
  const { color } = useAccent();
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<InsightsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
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
    [range],
  );

  useEffect(() => {
    load();
  }, [load]);

  const header = (
    <View
      className="border-b border-neutral-100 bg-white px-6 pb-3 dark:border-zinc-900 dark:bg-zinc-950"
      style={{ paddingTop: insets.top + 16 }}
    >
      <View className="mb-3">
        <PageTitle>Insights</PageTitle>
      </View>
      <RangeChips active={range} onChange={setRange} />
    </View>
  );

  if (loading) {
    return (
      <View className="flex-1 bg-white dark:bg-zinc-950">
        {header}
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <View className="gap-5 px-6 pt-5">
            <SkeletonCard height={130} />
            <SkeletonCard height={220} />
            <SkeletonCard height={180} />
          </View>
        </ScrollView>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View className="flex-1 bg-white dark:bg-zinc-950">
        {header}
        <View className="flex-1 items-center justify-center px-6">
          <Text className="mb-4 text-center text-neutral-500 dark:text-neutral-400">
            {error ?? "Couldn't reach the server."}
          </Text>
          <AnimatedPressable
            onPress={() => load()}
            className="rounded-xl px-6 py-3 active:opacity-80"
            style={{ backgroundColor: color }}
          >
            <Text className="text-sm font-semibold text-white">Retry</Text>
          </AnimatedPressable>
        </View>
      </View>
    );
  }

  const { totals, donutSlices, rows, spendTotal } = data;
  const empty = totals.spent === 0 && totals.received === 0;
  const insight = buildInsight(totals, rows);

  return (
    <View className="flex-1 bg-white dark:bg-zinc-950">
      {header}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
          />
        }
      >
        {empty ? (
          <View className="mt-8 items-center px-6">
            <Text className="text-neutral-400 dark:text-neutral-500">
              No entries in this range.
            </Text>
          </View>
        ) : (
          <>
            <View className="px-6">
              <SectionLabel>Summary</SectionLabel>
              <Card className="flex-row divide-x divide-neutral-200 overflow-hidden dark:divide-zinc-800">
                <StatTile
                  label="Spent"
                  value={formatPKRWhole(totals.spent)}
                  delta={
                    <DeltaText pct={totals.spendDeltaPct} goodWhen="down" />
                  }
                />
                <StatTile
                  label="Received"
                  value={formatPKRWhole(totals.received)}
                  delta={
                    <DeltaText pct={totals.incomeDeltaPct} goodWhen="up" />
                  }
                />
                <StatTile
                  label="Net"
                  value={`${totals.net < 0 ? '−' : '+'}${formatPKRWhole(
                    Math.abs(totals.net),
                  )}`}
                  toneClassName={
                    totals.net < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                />
              </Card>
              {insight ? (
                <View
                  className="mt-3 flex-row items-start gap-2 rounded-xl p-3"
                  style={{ backgroundColor: `${color}14` }}
                >
                  {totals.spendDeltaPct! > 0 ? (
                    <TrendingUp size={15} color={color} strokeWidth={2} />
                  ) : (
                    <TrendingDown size={15} color={color} strokeWidth={2} />
                  )}
                  <Text className="flex-1 text-[13px] text-neutral-600 dark:text-neutral-400">
                    {insight}
                  </Text>
                </View>
              ) : null}
            </View>

            <View className="mt-5 px-6">
              <SectionLabel>Breakdown · {rows.length} categories</SectionLabel>
              <Card className="p-4">
                {donutSlices.length === 0 ? (
                  <Text className="py-6 text-center text-neutral-400 dark:text-neutral-500">
                    No expenses in this range.
                  </Text>
                ) : (
                  <Donut slices={donutSlices} total={spendTotal} />
                )}
              </Card>
            </View>

            <View className="mt-5 px-6">
              <SectionLabel>Where it went</SectionLabel>
              <Card className="px-4">
                {rows.length === 0 ? (
                  <Text className="py-6 text-center text-neutral-400 dark:text-neutral-500">
                    No expenses in this range.
                  </Text>
                ) : (
                  <RankBars rows={rows} total={spendTotal} />
                )}
              </Card>
            </View>
          </>
        )}

        <ChartsSection range={range} />
      </ScrollView>
    </View>
  );
}
