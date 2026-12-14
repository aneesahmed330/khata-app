import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  RefreshControl,
  Animated,
  Easing,
  PanResponder,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Line, Circle, Rect, Text as SvgText } from 'react-native-svg';

const SVG_FONT = Platform.OS === 'android' ? 'Inter' : undefined;
import { Eye, EyeOff } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { Skeleton, SkeletonList } from '../components/ui/Skeleton';
import {
  Avatar,
  Button,
  CategoryIcon,
  DoubleRule,
  Group,
  GroupFooter,
  LargeTitle,
  Row,
  SectionHeader,
  useIsDark,
} from '../components/ui/Kit';
import { apiFetch, ApiError, peekCache } from '../lib/api';
import { chevron, fill, inactive, separator, secondary, surface, tint } from '../lib/colors';
import { friendlyDate, rsWhole, useHideAmounts } from '../lib/money';
import { ForecastCard } from '../components/analytics/ForecastCard';
import { HeadsUpCard } from '../components/analytics/HeadsUpCard';
import { ComingUpCard } from '../components/analytics/ComingUpCard';
import { useAnalytics } from '../components/analytics/useAnalytics';
import { useScrollReset } from '../lib/useScrollReset';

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

interface Pace {
  thisMonth: number[];
  lastMonth: number[];
  dayOfMonth: number;
  daysInMonth: number;
  lastMonthToDate: number;
  lastMonthTotal: number;
  projected: number;
}

interface TopCategory {
  id: string;
  name: string;
  total: number;
  previous: number;
}

interface Biggest {
  id: string;
  item: string;
  amount: number;
  date: string;
  category: string | null;
}

interface HomeData {
  netWorth: NetWorth;
  thisMonth: ThisMonth;
  daily: DailyPoint[];
  accounts: Account[];
  holdings: unknown[];
  pace?: Pace;
  topCategories?: TopCategory[];
  biggest?: Biggest | null;
}

// Straight segments only (no smoothing): never imply precision daily totals
// don't have.
function linePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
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

// Starts from 0 the first time; the loading skeleton covers that climb.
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

const CHART_VB_W = 320;
const CHART_HEIGHT = 200;
const CHART_GUTTER = 30;
const CHART_PAD_R = 6;
const CHART_PAD_TOP = 8;
const STRIP_H = 48;

function DailyStrip({ daily }: { daily: DailyPoint[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const max = Math.max(...daily.map(d => d.value), 1);
  const n = Math.max(daily.length, 1);
  const slot = CHART_VB_W / n;
  const barW = Math.max(slot * 0.6, 1);
  const centers = daily.map((_, i) => slot * i + slot / 2);

  // Refs (not state) feed the once-created PanResponder so it always reads
  // the current centers/width instead of the ones from its first render.
  const [containerWidth, setContainerWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const centersRef = useRef(centers);
  centersRef.current = centers;
  const widthRef = useRef(containerWidth);
  widthRef.current = containerWidth;

  const updateActive = useCallback((locationX: number) => {
    const w = widthRef.current;
    const c = centersRef.current;
    if (!w || c.length === 0) return;
    const svgX = (locationX / w) * CHART_VB_W;
    let nearest = 0;
    let nearestDist = Infinity;
    c.forEach((x, i) => {
      const d = Math.abs(x - svgX);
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

  const focus = activeIndex ?? daily.length - 1;
  const active = activeIndex !== null ? daily[activeIndex] : undefined;
  const first = daily[0];
  const last = daily[daily.length - 1];

  return (
    <View>
      <View className="mb-2 flex-row items-baseline justify-between">
        <Text className="text-[13px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
          {active ? active.fullLabel : 'Last 30 days · press and drag for a day'}
        </Text>
        {active ? (
          <Text className="text-[15px] font-medium tabular-nums text-label dark:text-label-dark">
            {show(rsWhole(active.value))}
          </Text>
        ) : null}
      </View>
      <View
        onLayout={e => setContainerWidth(e.nativeEvent.layout.width)}
        {...panResponder.panHandlers}
      >
        <Svg width="100%" height={STRIP_H} viewBox={`0 0 ${CHART_VB_W} ${STRIP_H}`} preserveAspectRatio="none">
          {daily.map((d, i) => {
            const h = d.value > 0 ? Math.max((d.value / max) * STRIP_H, 2) : 0;
            return h > 0 ? (
              <Rect
                key={i}
                x={centers[i]! - barW / 2}
                y={STRIP_H - h}
                width={barW}
                height={h}
                rx={1}
                fill={i === focus ? tint(isDark) : chevron(isDark)}
              />
            ) : null;
          })}
        </Svg>
      </View>
      {first && last ? (
        <View className="mt-1 flex-row justify-between">
          <Text className="text-[12px] text-secondary dark:text-secondary-dark">{first.fullLabel}</Text>
          <Text className="text-[12px] text-secondary dark:text-secondary-dark">{last.fullLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

function PaceChart({ pace }: { pace: Pace }) {
  const isDark = useIsDark();
  const color = tint(isDark);
  const days = Math.max(pace.daysInMonth, pace.lastMonth.length, 2);
  const rawMax = Math.max(...pace.lastMonth, ...pace.thisMonth, pace.projected, 1);
  const ticks = niceTicks(rawMax, 2);
  const axisMax = ticks[ticks.length - 1] || 1;
  const baseline = CHART_HEIGHT - 18;
  const xScale = scaleLinear([1, days], [CHART_GUTTER, CHART_VB_W - CHART_PAD_R]);
  const yScale = scaleLinear([0, axisMax], [baseline, CHART_PAD_TOP]);
  const last = pace.lastMonth.map((v, i) => ({ x: xScale(i + 1), y: yScale(v) }));
  const now = pace.thisMonth.map((v, i) => ({ x: xScale(i + 1), y: yScale(v) }));
  const today = now[now.length - 1];
  const axisText = secondary(isDark);
  const month = new Date().toLocaleDateString('en-GB', { month: 'short' });

  return (
    <View>
      <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}>
        {ticks.map(t => {
          const y = yScale(t);
          return (
            <React.Fragment key={t}>
              <Line
                x1={CHART_GUTTER}
                x2={CHART_VB_W - CHART_PAD_R}
                y1={y}
                y2={y}
                stroke={separator(isDark)}
                strokeWidth={1}
                strokeDasharray={t === 0 ? undefined : '2 4'}
              />
              {t > 0 ? (
                <SvgText fontFamily={SVG_FONT} x={CHART_GUTTER - 6} y={y + 3} textAnchor="end" fontSize={10} fill={axisText}>
                  {compactNumber(t)}
                </SvgText>
              ) : null}
            </React.Fragment>
          );
        })}
        <Path d={linePath(last)} fill="none" stroke={chevron(isDark)} strokeWidth={2} strokeLinejoin="round" />
        {today && pace.projected > 0 && pace.dayOfMonth < pace.daysInMonth ? (
          <Line
            x1={today.x}
            y1={today.y}
            x2={xScale(pace.daysInMonth)}
            y2={yScale(pace.projected)}
            stroke={inactive(isDark)}
            strokeWidth={2}
            strokeDasharray="3 4"
          />
        ) : null}
        <Path d={linePath(now)} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {today ? (
          <Circle cx={today.x} cy={today.y} r={4.5} fill={color} stroke={surface(isDark)} strokeWidth={2} />
        ) : null}
        <SvgText fontFamily={SVG_FONT} x={xScale(1)} y={CHART_HEIGHT - 3} textAnchor="start" fontSize={11} fill={axisText}>
          {`1 ${month}`}
        </SvgText>
        <SvgText fontFamily={SVG_FONT} x={xScale(days)} y={CHART_HEIGHT - 3} textAnchor="end" fontSize={11} fill={axisText}>
          {`${days} ${month}`}
        </SvgText>
      </Svg>
      <View className="mt-1 flex-row justify-center gap-5">
        <Legend color={color} label="This month" />
        <Legend color={chevron(isDark)} label="Last month" />
        <Legend color={inactive(isDark)} label="Projected" dashed />
      </View>
    </View>
  );
}

function PaceCompare({ pace, spent }: { pace: Pace; spent: number }) {
  const { show } = useHideAmounts();
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const short = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short' });
  const prevDay = Math.min(pace.dayOfMonth, pace.lastMonth.length || pace.dayOfMonth);
  const base = pace.lastMonthToDate;
  const endPct =
    pace.lastMonthTotal > 0
      ? Math.round(((pace.projected - pace.lastMonthTotal) / pace.lastMonthTotal) * 100)
      : null;

  const cell = (label: string, value: string, strong?: boolean) => (
    <View className="flex-1">
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">{label}</Text>
      <Text
        className={`text-[20px] font-medium tabular-nums ${
          strong ? 'text-label dark:text-label-dark' : 'text-secondary dark:text-secondary-dark'
        }`}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );

  return (
    <View className="mb-3">
      <View className="flex-row gap-3">
        {cell(`By ${prevDay} ${short(prev)}`, show(rsWhole(base)))}
        {cell(`By ${pace.dayOfMonth} ${short(now)}`, show(rsWhole(spent)), true)}
      </View>
      <View className="my-3 h-px bg-separator dark:bg-separator-dark" />
      <View className="flex-row gap-3">
        {cell(`All of ${short(prev)}`, show(rsWhole(pace.lastMonthTotal)))}
        {cell(`${short(now)} projected`, show(rsWhole(pace.projected)), true)}
      </View>
      {endPct !== null ? (
        <Text
          className={`mt-1 text-[13px] ${endPct > 0 ? 'text-warn dark:text-warn-dark' : 'text-secondary dark:text-secondary-dark'}`}
        >
          {endPct === 0
            ? 'Heading for the same total as last month'
            : `Heading for ${Math.abs(endPct)}% ${endPct > 0 ? 'more' : 'less'} than last month`}
        </Text>
      ) : null}
    </View>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <View className="flex-row items-center gap-2">
      <View
        style={{
          width: 16,
          height: 0,
          borderTopWidth: 2,
          borderColor: color,
          borderStyle: dashed ? 'dashed' : 'solid',
        }}
      />
      <Text className="text-[12px] text-secondary dark:text-secondary-dark">{label}</Text>
    </View>
  );
}

function CategoryBars({ items }: { items: TopCategory[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const top = Math.max(...items.map(c => c.total), 1);
  return (
    <Group>
      {items.map((c, i) => {
        const change = c.previous > 0 ? Math.round(((c.total - c.previous) / c.previous) * 100) : null;
        return (
            <Row
              key={c.id}
              first={i === 0}
              left={<CategoryIcon name={c.name} />}
              title={c.name}
              subtitle={
                <View className="mt-2 h-1 overflow-hidden rounded-full" style={{ backgroundColor: fill(isDark) }}>
                  <View
                    className="h-full rounded-full"
                    style={{ width: `${Math.max((c.total / top) * 100, 3)}%`, backgroundColor: tint(isDark) }}
                  />
                </View>
              }
              value={show(rsWhole(c.total))}
              valueSub={
                <Text
                  className={`mt-0.5 text-[13px] tabular-nums ${
                    change !== null && change > 0
                      ? 'text-warn dark:text-warn-dark'
                      : 'text-secondary dark:text-secondary-dark'
                  }`}
                >
                  {change === null ? 'new' : change === 0 ? 'same' : `${change > 0 ? '+' : '−'}${Math.abs(change)}%`}
                </Text>
              }
            />
        );
      })}
    </Group>
  );
}

function paceLine(
  spent: number,
  pace: Pace | undefined,
  show: (s: string) => string,
): { text: string; className: string } | null {
  if (!pace || pace.lastMonthToDate <= 0) return null;
  const diff = spent - pace.lastMonthToDate;
  if (Math.abs(diff) < 1) {
    return { text: 'Same as this time last month', className: 'text-secondary dark:text-secondary-dark' };
  }
  return diff < 0
    ? {
        text: `${show(rsWhole(-diff))} less than this time last month`,
        className: 'text-positive dark:text-positive-dark',
      }
    : {
        text: `${show(rsWhole(diff))} more than this time last month`,
        className: 'text-warn dark:text-warn-dark',
      };
}

function spendDeltaLine(
  pct: number | null,
): { text: string; className: string } | null {
  if (pct === null) return null;
  if (pct < 0) {
    return {
      text: `${Math.round(100 + pct)}% of last month's spending so far`,
      className: 'text-secondary dark:text-secondary-dark',
    };
  }
  return {
    text: `${Math.round(pct)}% more than all of last month`,
    className: 'text-warn dark:text-warn-dark',
  };
}

function HomeHeader({
  top,
  name,
  avatar,
  hidden,
  onToggleHidden,
  onProfile,
}: {
  top: number;
  name?: string | null;
  avatar?: string | null;
  hidden: boolean;
  onToggleHidden: () => void;
  onProfile: () => void;
}) {
  const isDark = useIsDark();
  const now = new Date();
  const month = now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const EyeIcon = hidden ? EyeOff : Eye;
  return (
    <LargeTitle
      title={month}
      subtitle={date}
      top={top}
      right={
        <View className="flex-row items-center gap-2 pb-1">
          <AnimatedPressable
            onPress={onToggleHidden}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
            className="h-11 w-11 items-center justify-center rounded-full bg-fill dark:bg-fill-dark"
          >
            <EyeIcon size={20} color={secondary(isDark)} strokeWidth={1.75} />
          </AnimatedPressable>
          <AnimatedPressable
            onPress={onProfile}
            accessibilityRole="button"
            accessibilityLabel="Profile"
            className="h-11 w-11 items-center justify-center"
          >
            <Avatar name={name} uri={avatar} size={36} />
          </AnimatedPressable>
        </View>
      }
    />
  );
}

function MiniStat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className: string;
}) {
  return (
    <View className="flex-1">
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">{label}</Text>
      <Text
        className={`mt-0.5 text-[20px] font-medium tabular-nums ${className}`}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

export function HomeScreen({ navigation }: any) {
  const scrollRef = useScrollReset<ScrollView>();
  const insets = useSafeAreaInsets();
  const isDark = useIsDark();
  const color = tint(isDark);
  const { hidden, setHidden, show } = useHideAmounts();
  const [data, setData] = useState<HomeData | null>(() => peekCache('/api/home'));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !peekCache('/api/home'));
  const [refreshing, setRefreshing] = useState(false);
  const { analytics, reloadAnalytics } = useAnalytics();

  const load = useCallback(async (isRefresh = false, silent = false) => {
    reloadAnalytics();
    silent = silent || !!peekCache('/api/home');
    if (isRefresh) setRefreshing(true);
    else if (!silent) setLoading(true);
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
  }, [reloadAnalytics]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let first = true;
    return navigation.addListener('focus', () => {
      if (first) {
        first = false;
        return;
      }
      load(false, true);
    });
  }, [navigation, load]);

  // Called before the early returns so hook order stays stable.
  const animatedSpent = useCountUp(data?.thisMonth.spent ?? 0);
  const animatedTotal = useCountUp(data?.netWorth.total ?? 0);
  const [profile, setProfile] = useState<{ name?: string | null; avatar?: string | null }>(
    () => peekCache('/api/settings') ?? {},
  );

  useEffect(() => {
    apiFetch<{ name?: string | null; avatar?: string | null }>('/api/settings')
      .then(p => setProfile({ name: p.name, avatar: p.avatar }))
      .catch(() => {});
  }, []);

  const header = (
    <HomeHeader
      top={insets.top}
      name={profile.name}
      avatar={profile.avatar}
      hidden={hidden}
      onToggleHidden={() => setHidden(!hidden)}
      onProfile={() => navigation.navigate('MoreTab', { screen: 'Profile', initial: false })}
    />
  );

  if (loading) {
    return (
      <View className="flex-1 bg-grouped dark:bg-grouped-dark">
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {header}
          <Group className="mt-4">
            <View className="gap-2 p-4">
              <Skeleton width={120} height={16} />
              <Skeleton width={200} height={40} />
              <Skeleton height={40} className="mt-3" />
            </View>
          </Group>
          <Group className="mt-8">
            <SkeletonList rows={3} />
          </Group>
        </ScrollView>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View className="flex-1 bg-grouped dark:bg-grouped-dark">
        {header}
        <View className="flex-1 items-center justify-center gap-4 px-8">
          <Text className="text-center text-[17px] text-secondary dark:text-secondary-dark">
            {error ?? "Couldn't reach the server."}
          </Text>
          <Button title="Try again" onPress={() => load()} className="px-8" />
        </View>
      </View>
    );
  }

  const { netWorth, thisMonth, daily, pace, topCategories, biggest } = data;
  const hasSpendData = daily.some(d => d.value > 0);
  const delta =
    paceLine(thisMonth.spent, pace, show) ?? spendDeltaLine(thisMonth.spendDeltaPct);

  const accountCount = data.accounts.length;
  const onlyAccounts = netWorth.invested <= 0 && netWorth.receivable <= 0 && netWorth.owed <= 0;
  const breakdown: Array<{ key: string; label: string; value: number }> = [
    ...(onlyAccounts ? [] : [{ key: 'liquid', label: 'In accounts', value: netWorth.liquid }]),
    ...(netWorth.invested > 0 ? [{ key: 'inv', label: 'Invested', value: netWorth.invested }] : []),
    ...(netWorth.receivable > 0 ? [{ key: 'rec', label: 'Owed to you', value: netWorth.receivable }] : []),
    ...(netWorth.owed > 0 ? [{ key: 'owe', label: 'You owe', value: netWorth.owed }] : []),
  ];

  return (
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            colors={[color]}
            tintColor={color}
            progressBackgroundColor={surface(isDark)}
          />
        }
      >
        {header}

        <Group className="mt-4">
          <View className="p-4">
            <Text className="text-[15px] text-secondary dark:text-secondary-dark">
              Spent this month
            </Text>
            <View className="mt-1 self-start">
              <Text
                className="text-[34px] font-medium tabular-nums text-negative dark:text-negative-dark"
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {show(rsWhole(animatedSpent))}
              </Text>
              <DoubleRule className="mt-1" />
            </View>
            {delta ? (
              <Text className={`mt-2 text-[15px] ${delta.className}`}>{delta.text}</Text>
            ) : null}

            <View className="my-4 h-px bg-separator dark:bg-separator-dark" />

            <View className="flex-row">
              <MiniStat
                label="Received"
                value={show(rsWhole(thisMonth.received, { sign: thisMonth.received > 0 }))}
                className={
                  thisMonth.received > 0
                    ? 'text-positive dark:text-positive-dark'
                    : 'text-secondary dark:text-secondary-dark'
                }
              />
              <View className="mx-3 w-px bg-separator dark:bg-separator-dark" />
              <MiniStat
                label="Net"
                value={show(rsWhole(thisMonth.net, { sign: true }))}
                className={
                  thisMonth.net >= 0
                    ? 'text-positive dark:text-positive-dark'
                    : 'text-negative dark:text-negative-dark'
                }
              />
            </View>
          </View>
        </Group>

        <SectionHeader
          title="Net worth"
          action="Accounts"
          onAction={() => navigation.navigate('MoreTab', { screen: 'Accounts', initial: false })}
        />
        <Group>
          <View className="p-4">
            {onlyAccounts ? (
              <Text className="text-[13px] text-secondary dark:text-secondary-dark">
                {`${accountCount} account${accountCount === 1 ? '' : 's'}`}
              </Text>
            ) : null}
            <View className="self-start">
              <Text
                className="text-[28px] font-medium tabular-nums text-label dark:text-label-dark"
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {show(rsWhole(animatedTotal))}
              </Text>
              <DoubleRule className="mt-1" />
            </View>
          </View>
          {breakdown.map(m => (
            <Row key={m.key} title={m.label} value={show(rsWhole(m.value))} />
          ))}
        </Group>

      {pace && (pace.thisMonth.some(v => v > 0) || pace.lastMonthTotal > 0) ? (
        <>
          <SectionHeader title="Spending vs last month" />
          <Group>
            <View className="p-4">
              <PaceCompare pace={pace} spent={thisMonth.spent} />
              <PaceChart pace={pace} />
            </View>
          </Group>
        </>
      ) : null}

        <SectionHeader title="Daily spending" />
        <Group>
          <View className="p-4">
            {hasSpendData ? (
              <DailyStrip daily={daily} />
            ) : (
              <View className="h-16 items-center justify-center">
                <Text className="text-[15px] text-secondary dark:text-secondary-dark">
                  No spending in the last 30 days
                </Text>
              </View>
            )}
          </View>
        </Group>

      {topCategories && topCategories.length > 0 ? (
        <>
          <SectionHeader title="Top categories this month" />
          <CategoryBars items={topCategories} />
          <GroupFooter>Change compares the same days of last month</GroupFooter>
        </>
      ) : null}
      {biggest ? (
        <>
          <SectionHeader title="Biggest expense" />
          <Group>
            <Row
              first
              left={<CategoryIcon name={biggest.category ?? biggest.item} />}
              title={biggest.item}
              subtitle={[biggest.category, friendlyDate(biggest.date)].filter(Boolean).join(' · ')}
              value={show(rsWhole(biggest.amount))}
              chevron
              onPress={() =>
                navigation.navigate('HistoryTab', {
                  screen: 'TxnDetail',
                  params: { id: biggest.id },
                  initial: false,
                })
              }
            />
          </Group>
        </>
      ) : null}
      {analytics ? (
        <>
          <ForecastCard f={analytics.forecast} />
          <HeadsUpCard items={analytics.anomalies} />
          <ComingUpCard items={analytics.comingUp} />
        </>
      ) : null}
      </ScrollView>
    </View>
  );
}
