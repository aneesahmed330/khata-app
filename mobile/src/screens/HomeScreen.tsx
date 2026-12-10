import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  RefreshControl,
  Animated,
  Easing,
  PanResponder,
  useColorScheme as useRNColorScheme,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Path,
  Line,
  Circle,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import {
  ArrowDownRight,
  ArrowUpRight,
  Landmark,
  Wallet,
  Smartphone,
  TrendingUp,
} from 'lucide-react-native';
import { apiFetch, ApiError } from '../lib/api';
import { Card } from '../components/ui/Card';
import { SectionLabel } from '../components/ui/Typography';
import { StatTile, DeltaText } from '../components/ui/StatTile';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { useAccent } from '../lib/accent';

interface NetWorth {
  liquid: number;
  invested: number;
  receivable: number;
  owed: number;
  total: number;
  loansCounted: number;
  investmentsCounted: number;
}

interface ThisMonth {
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

interface Account {
  id: string;
  name: string;
  balance: number;
  type?: string;
  hideBalance?: boolean;
  excludeFromTotal?: boolean;
}

interface HomeData {
  netWorth: NetWorth;
  thisMonth: ThisMonth;
  daily: DailyPoint[];
  accounts: Account[];
  holdings: unknown[];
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

function formatPKR(amount: number): string {
  const negative = amount < 0;
  const [wholePart, decimalPart] = Math.abs(amount).toFixed(2).split('.');
  const grouped = groupIndian(wholePart!);
  const result = `${grouped}.${decimalPart}`;
  return negative ? `-${result}` : result;
}

function formatPKRWhole(amount: number): string {
  const negative = amount < 0;
  const grouped = groupIndian(String(Math.round(Math.abs(amount))));
  return negative ? `-${grouped}` : grouped;
}

// Ported from lib/chart.ts (web app) — same hand-built SVG line+area, no
// charting library. Straight segments only (no smoothing): the dataviz
// skill's own rule is to never imply precision daily totals don't have.
function linePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function areaPath(
  points: { x: number; y: number }[],
  baselineY: number,
): string {
  if (points.length === 0) return '';
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${linePath(points)} L ${last.x} ${baselineY} L ${
    first.x
  } ${baselineY} Z`;
}

// Rounded axis ceiling — a chart topping out at the raw max ("1,347") reads
// as noise; snapping to 1/2/2.5/5 x a power of ten gives ticks a reader can
// do arithmetic against.
function niceTicks(max: number, count = 3): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0];
  const rough = max / count;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rough) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step / 2; v += step) ticks.push(v);
  return ticks;
}

function compactNumber(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000)
    return `${(v / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}m`;
  if (abs >= 1_000) return `${(v / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
  return String(Math.round(v));
}

function scaleLinear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

// Counts from whatever was last shown up to the new target instead of
// snapping straight to it — every KPI on this screen updates this way so
// net worth, this month's totals, etc. all read as live figures rather than
// static labels. Starts from 0 the very first time a number is shown; the
// loading skeleton already covers that initial climb so it's never seen.
function useCountUp(target: number, duration = 700): number {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    const anim = new Animated.Value(0);
    const id = anim.addListener(({ value }) => {
      setDisplay(from + (target - from) * value);
    });
    Animated.timing(anim, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) fromRef.current = target;
    });
    return () => anim.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return display;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const CHART_VB_W = 320;
const CHART_HEIGHT = 140;
const CHART_GUTTER = 34; // room for y-axis labels
const CHART_PAD_R = 4;
const CHART_PAD_TOP = 10;

function DailyChart({
  daily,
  isDark,
}: {
  daily: DailyPoint[];
  isDark: boolean;
}) {
  const { color } = useAccent();
  const rawMax = Math.max(...daily.map(d => d.value), 1);
  const ticks = niceTicks(rawMax, 3);
  const axisMax = ticks[ticks.length - 1] || 1;
  const baseline = CHART_HEIGHT - 20;

  const xScale = scaleLinear(
    [0, Math.max(daily.length - 1, 1)],
    [CHART_GUTTER, CHART_VB_W - CHART_PAD_R],
  );
  const yScale = scaleLinear([0, axisMax], [baseline, CHART_PAD_TOP]);
  const coords = daily.map((d, i) => ({ x: xScale(i), y: yScale(d.value) }));

  const gridColor = isDark ? '#27272a' : '#f0f0f0';
  const axisTextColor = isDark ? '#71717a' : '#a3a3a3';
  const labelIdx = [0, Math.floor((daily.length - 1) / 2), daily.length - 1];

  // Fades and rises into place on load rather than snapping in fully drawn —
  // the only motion this screen had before was the pull-to-refresh spinner.
  const reveal = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: 550,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily]);

  // Touch-to-scrub: drag a finger across the chart to see each day's exact
  // value, the way most finance apps let you read a line chart instead of
  // just eyeballing it. Refs (not state) hold `coords`/container width so
  // the PanResponder — created once via useRef — always reads the current
  // values instead of whatever they were on the render it was built from.
  const [containerWidth, setContainerWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const coordsRef = useRef(coords);
  coordsRef.current = coords;
  const widthRef = useRef(containerWidth);
  widthRef.current = containerWidth;

  const updateActive = useCallback((locationX: number) => {
    const w = widthRef.current;
    const c = coordsRef.current;
    if (!w || c.length === 0) return;
    const svgX = (locationX / w) * CHART_VB_W;
    let nearest = 0;
    let nearestDist = Infinity;
    c.forEach((pt, i) => {
      const d = Math.abs(pt.x - svgX);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = i;
      }
    });
    setActiveIndex(nearest);
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: evt => updateActive(evt.nativeEvent.locationX),
      onPanResponderMove: evt => updateActive(evt.nativeEvent.locationX),
      onPanResponderRelease: () => setActiveIndex(null),
      onPanResponderTerminate: () => setActiveIndex(null),
    }),
  ).current;

  const active = activeIndex !== null ? daily[activeIndex] : undefined;
  const activeCoord = activeIndex !== null ? coords[activeIndex] : undefined;
  // Tooltip left offset in container pixels, clamped so it can't run off
  // either edge of the card on the first/last day.
  const tooltipWidth = 108;
  const tooltipLeft = activeCoord
    ? Math.min(
        Math.max(
          (activeCoord.x / CHART_VB_W) * containerWidth - tooltipWidth / 2,
          0,
        ),
        Math.max(containerWidth - tooltipWidth, 0),
      )
    : 0;

  return (
    <Animated.View
      style={{
        opacity: reveal,
        transform: [
          {
            translateY: reveal.interpolate({
              inputRange: [0, 1],
              outputRange: [14, 0],
            }),
          },
          {
            scale: reveal.interpolate({
              inputRange: [0, 1],
              outputRange: [0.97, 1],
            }),
          },
        ],
      }}
      onLayout={e => setContainerWidth(e.nativeEvent.layout.width)}
      {...panResponder.panHandlers}
    >
      <Svg
        width="100%"
        height={CHART_HEIGHT}
        viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}
      >
        <Defs>
          <LinearGradient id="homeSpendGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={color} stopOpacity={0.26} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>

        {ticks.map(t => {
          const y = yScale(t);
          return (
            <React.Fragment key={t}>
              <Line
                x1={CHART_GUTTER}
                x2={CHART_VB_W - CHART_PAD_R}
                y1={y}
                y2={y}
                stroke={t === 0 ? gridColor : gridColor}
                strokeWidth={1}
                opacity={t === 0 ? 1 : 0.7}
              />
              <SvgText
                x={CHART_GUTTER - 6}
                y={y + 3}
                textAnchor="end"
                fontSize={9}
                fill={axisTextColor}
              >
                {compactNumber(t)}
              </SvgText>
            </React.Fragment>
          );
        })}

        <Path d={areaPath(coords, baseline)} fill="url(#homeSpendGradient)" />
        <Path
          d={linePath(coords)}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {labelIdx.map(i => (
          <SvgText
            key={i}
            x={coords[i]!.x}
            y={CHART_HEIGHT - 4}
            textAnchor={
              i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'
            }
            fontSize={9}
            fill={axisTextColor}
          >
            {daily[i]!.label}
          </SvgText>
        ))}

        {activeCoord ? (
          <React.Fragment>
            <Line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={CHART_PAD_TOP}
              y2={baseline}
              stroke={color}
              strokeWidth={1}
              opacity={0.4}
            />
            <Circle cx={activeCoord.x} cy={activeCoord.y} r={4} fill={color} />
          </React.Fragment>
        ) : null}
      </Svg>

      {active ? (
        <View
          pointerEvents="none"
          className="absolute top-0 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-800"
          style={{ left: tooltipLeft, width: tooltipWidth }}
        >
          <Text
            className="text-[10px] text-neutral-400 dark:text-neutral-500"
            numberOfLines={1}
          >
            {active.fullLabel}
          </Text>
          <Text
            className="text-[13px] font-semibold text-neutral-900 dark:text-neutral-50"
            numberOfLines={1}
          >
            {formatPKRWhole(active.value)}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

const ACCOUNT_ICONS: Record<string, typeof Landmark> = {
  bank: Landmark,
  cash: Wallet,
  wallet: Smartphone,
};

function AccountRow({
  account,
  isLast,
  onPress,
}: {
  account: Account;
  isLast: boolean;
  onPress: () => void;
}) {
  const { color } = useAccent();
  const negative = !account.hideBalance && account.balance < 0;
  const Icon = ACCOUNT_ICONS[account.type ?? ''] ?? Wallet;
  return (
    <AnimatedPressable
      onPress={onPress}
      className={`flex-row items-center gap-3 px-4 py-3.5 active:opacity-70 ${
        isLast ? '' : 'border-b border-neutral-100 dark:border-zinc-800'
      }`}
    >
      <View
        className="size-9 items-center justify-center rounded-full"
        style={{ backgroundColor: `${color}1a` }}
      >
        <Icon size={16} color={color} strokeWidth={2} />
      </View>
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <Text
          className="flex-shrink text-[17px] text-neutral-800 dark:text-neutral-200"
          numberOfLines={1}
        >
          {account.name}
        </Text>
        {account.excludeFromTotal ? (
          <View className="rounded-full bg-neutral-100 px-2 py-0.5 dark:bg-zinc-800">
            <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
              not counted
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        className={`ml-2 text-[17px] font-semibold ${
          negative
            ? 'text-red-600 dark:text-red-400'
            : 'text-neutral-900 dark:text-neutral-50'
        }`}
      >
        {account.hideBalance ? '••••••' : formatPKR(account.balance)}
      </Text>
    </AnimatedPressable>
  );
}

export function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { color } = useAccent();
  const colorScheme = useRNColorScheme();
  const isDark = colorScheme === 'dark';
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<HomeData>('/api/home');
      setData(result);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Called unconditionally (before the loading/error early returns below) so
  // hook order stays stable — fed 0 until `data` resolves, which the loading
  // skeleton covers, then counts up to the real figures once it lands.
  const animatedTotal = useCountUp(data?.netWorth.total ?? 0);
  const animatedLiquid = useCountUp(data?.netWorth.liquid ?? 0);
  const animatedInvested = useCountUp(data?.netWorth.invested ?? 0);
  const animatedSpent = useCountUp(data?.thisMonth.spent ?? 0);
  const animatedReceived = useCountUp(data?.thisMonth.received ?? 0);
  const animatedNet = useCountUp(data?.thisMonth.net ?? 0);

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-neutral-50 dark:bg-zinc-950"
        contentContainerStyle={{
          paddingTop: insets.top + 20,
          paddingBottom: 40,
        }}
      >
        <View className="px-6">
          <SkeletonCard height={140} />
        </View>
        <View className="mt-6 px-6">
          <Card>
            <SkeletonList rows={4} />
          </Card>
        </View>
      </ScrollView>
    );
  }

  if (error || !data) {
    return (
      <View className="flex-1 items-center justify-center bg-neutral-50 px-6 dark:bg-zinc-950">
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
    );
  }

  const { netWorth, thisMonth, daily, accounts, holdings } = data;
  const hasSpendData = daily.some(d => d.value > 0);
  const excludedCount = accounts.filter(a => a.excludeFromTotal).length;
  const monthLabel = new Date().toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
  const peak = daily.reduce<DailyPoint | null>(
    (top, d) => (top === null || d.value > top.value ? d : top),
    null,
  );

  return (
    <ScrollView
      className="flex-1 bg-neutral-50 dark:bg-zinc-950"
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          colors={[color]}
          tintColor={color}
        />
      }
    >
      {/* Hero — accent-tinted so net worth reads as this screen's one focal
          point instead of floating text on the plain page background. */}
      <View className="px-6">
        <View
          className="rounded-3xl border p-5"
          style={{
            backgroundColor: isDark ? `${color}26` : `${color}0f`,
            borderColor: isDark ? `${color}40` : `${color}22`,
          }}
        >
          <Text className="text-[13px] font-medium text-neutral-500 dark:text-neutral-400">
            {getGreeting()}
          </Text>
          <Text className="mt-3 text-[13px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            Net worth · {monthLabel}
          </Text>
          <View className="mt-2 flex-row items-baseline gap-2">
            <Text className="text-lg font-medium text-neutral-500 dark:text-neutral-400">
              Rs
            </Text>
            <Text className="text-[36px] font-extrabold tracking-tight text-neutral-900 dark:text-neutral-50">
              {formatPKRWhole(animatedTotal)}
            </Text>
          </View>
          {holdings.length > 0 || netWorth.invested > 0 ? (
            <View className="mt-2 flex-row items-center gap-1.5">
              <TrendingUp size={13} color={color} strokeWidth={2} />
              <Text className="text-xs text-neutral-500 dark:text-neutral-400">
                {formatPKRWhole(animatedLiquid)} liquid ·{' '}
                {formatPKRWhole(animatedInvested)} invested
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* This month */}
      <View className="mt-6 px-6">
        <SectionLabel>This month</SectionLabel>
        <Card className="flex-row divide-x divide-neutral-100 dark:divide-zinc-800">
          <StatTile
            icon={
              <ArrowDownRight
                size={12}
                color={isDark ? '#f87171' : '#dc2626'}
                strokeWidth={2.5}
              />
            }
            label="Spent"
            value={formatPKRWhole(animatedSpent)}
            delta={<DeltaText pct={thisMonth.spendDeltaPct} goodWhen="down" />}
          />
          <StatTile
            icon={
              <ArrowUpRight
                size={12}
                color={isDark ? '#34d399' : '#059669'}
                strokeWidth={2.5}
              />
            }
            label="Received"
            value={formatPKRWhole(animatedReceived)}
            delta={<DeltaText pct={thisMonth.incomeDeltaPct} goodWhen="up" />}
          />
          <StatTile
            label="Net"
            value={`${animatedNet < 0 ? '−' : '+'}${formatPKRWhole(
              Math.abs(animatedNet),
            )}`}
            toneClassName={
              thisMonth.net < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }
          />
        </Card>
      </View>

      {hasSpendData ? (
        <View className="mt-6 px-6">
          <SectionLabel
            meta={peak && peak.value > 0 ? `peak ${peak.fullLabel}` : undefined}
          >
            Spending · Last 30 days
          </SectionLabel>
          <Card className="p-4">
            <DailyChart daily={daily} isDark={isDark} />
          </Card>
        </View>
      ) : null}

      {accounts.length > 0 ? (
        <View className="mt-6 px-6">
          <SectionLabel
            meta={
              excludedCount > 0
                ? `${excludedCount} not counted`
                : `${accounts.length}`
            }
          >
            Accounts
          </SectionLabel>
          <Card>
            {accounts.map((account, i) => (
              <AnimatedListItem key={account.id} index={i}>
                <AccountRow
                  account={account}
                  isLast={i === accounts.length - 1}
                  onPress={() =>
                    navigation.navigate('AccountDetail', { id: account.id })
                  }
                />
              </AnimatedListItem>
            ))}
          </Card>
        </View>
      ) : null}
    </ScrollView>
  );
}
