import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  RefreshControl,
  Animated,
  Easing,
  PanResponder,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Line, Circle, Text as SvgText } from 'react-native-svg';
import { Eye, EyeOff } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { Skeleton, SkeletonList } from '../components/ui/Skeleton';
import {
  Button,
  Group,
  GroupFooter,
  IconSquare,
  LargeTitle,
  Row,
  SectionHeader,
  accountSpec,
  useIsDark,
} from '../components/ui/Kit';
import { apiFetch, ApiError } from '../lib/api';
import { chevron, separator, secondary, tint } from '../lib/colors';
import { rsWhole, rs, useHideAmounts } from '../lib/money';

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
const CHART_HEIGHT = 130;
const CHART_GUTTER = 30;
const CHART_PAD_R = 6;
const CHART_PAD_TOP = 8;

function DailyChart({ daily }: { daily: DailyPoint[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const color = tint(isDark);
  const rawMax = Math.max(...daily.map(d => d.value), 1);
  const ticks = niceTicks(rawMax, 2);
  const axisMax = ticks[ticks.length - 1] || 1;
  const baseline = CHART_HEIGHT - 18;

  const xScale = scaleLinear(
    [0, Math.max(daily.length - 1, 1)],
    [CHART_GUTTER, CHART_VB_W - CHART_PAD_R],
  );
  const yScale = scaleLinear([0, axisMax], [baseline, CHART_PAD_TOP]);
  const coords = daily.map((d, i) => ({ x: xScale(i), y: yScale(d.value) }));

  const gridColor = separator(isDark);
  const axisTextColor = secondary(isDark);
  const labelIdx = [0, daily.length - 1];

  const reveal = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [daily, reveal]);

  // Refs (not state) feed the once-created PanResponder so it always reads
  // the current coords/width instead of the ones from its first render.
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
  const lastCoord = coords[coords.length - 1];
  const tooltipWidth = 116;
  const tooltipLeft = activeCoord
    ? Math.min(
        Math.max((activeCoord.x / CHART_VB_W) * containerWidth - tooltipWidth / 2, 0),
        Math.max(containerWidth - tooltipWidth, 0),
      )
    : 0;

  return (
    <Animated.View
      style={{ opacity: reveal }}
      onLayout={e => setContainerWidth(e.nativeEvent.layout.width)}
      {...panResponder.panHandlers}
    >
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
                stroke={gridColor}
                strokeWidth={1}
                strokeDasharray={t === 0 ? undefined : '2 4'}
              />
              {t > 0 ? (
                <SvgText
                  x={CHART_GUTTER - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={10}
                  fill={axisTextColor}
                >
                  {compactNumber(t)}
                </SvgText>
              ) : null}
            </React.Fragment>
          );
        })}

        <Path
          d={linePath(coords)}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {labelIdx.map(i => (
          <SvgText
            key={i}
            x={coords[i]!.x}
            y={CHART_HEIGHT - 3}
            textAnchor={i === 0 ? 'start' : 'end'}
            fontSize={11}
            fill={axisTextColor}
          >
            {daily[i]!.label}
          </SvgText>
        ))}

        {activeCoord ? (
          <>
            <Line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={CHART_PAD_TOP}
              y2={baseline}
              stroke={chevron(isDark)}
              strokeWidth={1}
            />
            <Circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={5}
              fill={color}
              stroke={isDark ? '#000' : '#F2F2F7'}
              strokeWidth={2}
            />
          </>
        ) : lastCoord ? (
          <Circle
            cx={lastCoord.x}
            cy={lastCoord.y}
            r={4.5}
            fill={color}
            stroke={isDark ? '#000' : '#F2F2F7'}
            strokeWidth={2}
          />
        ) : null}
      </Svg>

      {active ? (
        <View
          pointerEvents="none"
          className="absolute top-0 rounded-lg bg-surface px-3 py-1.5 dark:bg-surface-dark"
          style={{ left: tooltipLeft, width: tooltipWidth }}
        >
          <Text className="text-[12px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
            {active.fullLabel}
          </Text>
          <Text
            className="text-[15px] font-semibold tabular-nums text-label dark:text-label-dark"
            numberOfLines={1}
          >
            {show(rsWhole(active.value))}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

function spendDeltaLine(pct: number | null): { text: string; className: string } | null {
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

export function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const isDark = useIsDark();
  const color = tint(isDark);
  const { hidden, setHidden, show } = useHideAmounts();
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
      setError(err instanceof ApiError ? err.message : "Couldn't reach the server.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Called before the early returns so hook order stays stable.
  const animatedSpent = useCountUp(data?.thisMonth.spent ?? 0);
  const animatedTotal = useCountUp(data?.netWorth.total ?? 0);

  const now = new Date();
  const header = (
    <LargeTitle
      top={insets.top}
      title={now.toLocaleDateString('en-GB', { month: 'long' })}
      subtitle={now.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })}
      right={
        <AnimatedPressable
          onPress={() => setHidden(!hidden)}
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
          hitSlop={6}
          className="h-11 w-11 items-center justify-center rounded-full bg-surface dark:bg-surface-dark"
        >
          {hidden ? (
            <EyeOff size={20} color={color} strokeWidth={2} />
          ) : (
            <Eye size={20} color={color} strokeWidth={2} />
          )}
        </AnimatedPressable>
      }
    />
  );

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-grouped dark:bg-grouped-dark"
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {header}
        <View className="gap-2 px-5 pt-4">
          <Skeleton width={120} height={15} />
          <Skeleton width={200} height={40} />
          <Skeleton height={130} className="mt-3" />
        </View>
        <Group className="mt-8">
          <SkeletonList rows={3} />
        </Group>
      </ScrollView>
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

  const { netWorth, thisMonth, daily, accounts, holdings } = data;
  const hasSpendData = daily.some(d => d.value > 0);
  const excludedCount = accounts.filter(a => a.excludeFromTotal).length;
  const delta = spendDeltaLine(thisMonth.spendDeltaPct);
  const showBreakdown = holdings.length > 0 || netWorth.invested > 0;

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          colors={[color]}
          tintColor={color}
        />
      }
    >
      {header}

      <View className="px-5 pt-3.5">
        <Text className="text-[15px] text-secondary dark:text-secondary-dark">
          Spent this month
        </Text>
        <Text
          className="text-[40px] font-bold tabular-nums text-label dark:text-label-dark"
          style={{ letterSpacing: -0.8 }}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {show(rsWhole(animatedSpent))}
        </Text>
        {delta ? (
          <Text className={`text-[15px] ${delta.className}`}>{delta.text}</Text>
        ) : null}

        <View className="mt-4">
          {hasSpendData ? (
            <DailyChart daily={daily} />
          ) : (
            <View className="h-[100px] items-center justify-center rounded-xl border border-dashed border-separator dark:border-separator-dark">
              <Text className="text-[15px] text-secondary dark:text-secondary-dark">
                No spending in the last 30 days
              </Text>
            </View>
          )}
        </View>
        {hasSpendData ? (
          <Text className="mt-1 text-center text-[12px] text-secondary dark:text-secondary-dark">
            Daily spending · last 30 days
          </Text>
        ) : null}
      </View>

      <SectionHeader title="This month" />
      <Group>
        <Row
          first
          minHeight={50}
          title="Received"
          value={show(rsWhole(thisMonth.received, { sign: true }))}
          valueClassName={
            thisMonth.received > 0
              ? 'text-positive dark:text-positive-dark'
              : undefined
          }
        />
        <Row
          minHeight={50}
          title="Net"
          value={show(rsWhole(thisMonth.net, { sign: true }))}
          valueClassName={
            thisMonth.net > 0 ? 'text-positive dark:text-positive-dark' : undefined
          }
        />
        <Row
          minHeight={50}
          title="Net worth"
          subtitle={
            showBreakdown
              ? `${show(rsWhole(netWorth.liquid))} liquid · ${show(rsWhole(netWorth.invested))} invested`
              : undefined
          }
          value={
            <Text className="text-[17px] font-semibold tabular-nums text-label dark:text-label-dark">
              {show(rsWhole(animatedTotal))}
            </Text>
          }
        />
      </Group>

      <SectionHeader title="Accounts" />
      {accounts.length > 0 ? (
        <>
          <Group>
            {accounts.map((account, i) => {
              const spec = accountSpec(account.type);
              return (
                <AnimatedListItem key={account.id} index={i}>
                  <Row
                    first={i === 0}
                    left={<IconSquare icon={spec.icon} color={spec.color} />}
                    title={account.name}
                    subtitle={account.excludeFromTotal ? 'Not counted in net worth' : undefined}
                    value={account.hideBalance ? '••••••' : show(rs(account.balance))}
                    chevron
                    onPress={() => navigation.navigate('AccountDetail', { id: account.id })}
                  />
                </AnimatedListItem>
              );
            })}
          </Group>
          {excludedCount > 0 ? (
            <GroupFooter>
              {excludedCount === 1
                ? '1 account is not counted in net worth.'
                : `${excludedCount} accounts are not counted in net worth.`}
            </GroupFooter>
          ) : null}
        </>
      ) : (
        <Group>
          <View className="items-center gap-1 px-6 py-8">
            <Text className="text-[17px] font-semibold text-label dark:text-label-dark">
              No accounts yet
            </Text>
            <Text className="text-center text-[15px] text-secondary dark:text-secondary-dark">
              Accounts you add show up here with their balances.
            </Text>
          </View>
        </Group>
      )}
    </ScrollView>
  );
}
