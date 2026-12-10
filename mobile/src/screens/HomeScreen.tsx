import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  RefreshControl,
  Animated,
  Easing,
  PanResponder,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Line, Circle, Text as SvgText } from 'react-native-svg';

const SVG_FONT = Platform.OS === 'android' ? 'Inter' : undefined;
import {
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  HandCoins,
  Landmark,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { Skeleton, SkeletonList } from '../components/ui/Skeleton';
import {
  Avatar,
  Button,
  CategoryIcon,
  Group,
  GroupFooter,
  Row,
  SectionHeader,
  useIsDark,
} from '../components/ui/Kit';
import { apiFetch, ApiError } from '../lib/api';
import { chevron, fill, negative, positive, separator, secondary, tint } from '../lib/colors';
import { friendlyDate, rsWhole, useHideAmounts } from '../lib/money';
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
        Math.max(
          (activeCoord.x / CHART_VB_W) * containerWidth - tooltipWidth / 2,
          0,
        ),
        Math.max(containerWidth - tooltipWidth, 0),
      )
    : 0;

  return (
    <Animated.View
      style={{ opacity: reveal }}
      onLayout={e => setContainerWidth(e.nativeEvent.layout.width)}
      {...panResponder.panHandlers}
    >
      <Svg
        width="100%"
        height={CHART_HEIGHT}
        viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}
      >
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
                  fontFamily={SVG_FONT}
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
            fontFamily={SVG_FONT}
            key={i}
            x={coords[i]!.x}
            y={CHART_HEIGHT - 3}
            textAnchor={i === 0 ? 'start' : 'end'}
            fontSize={11}
            fill={axisTextColor}
          >
            {daily[i]!.fullLabel}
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
          <Text
            className="text-[12px] text-secondary dark:text-secondary-dark"
            numberOfLines={1}
          >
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
            stroke={color}
            strokeOpacity={0.45}
            strokeWidth={2}
            strokeDasharray="3 4"
          />
        ) : null}
        <Path d={linePath(now)} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {today ? (
          <Circle cx={today.x} cy={today.y} r={4.5} fill={color} stroke={isDark ? '#1C1C1E' : '#FFFFFF'} strokeWidth={2} />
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
        <Legend color={color} label="Projected" dashed />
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
  const pct = base > 0 ? Math.round(((spent - base) / base) * 100) : null;
  const verdict =
    pct === null
      ? { text: 'No spending recorded last month to compare', cls: 'text-secondary dark:text-secondary-dark' }
      : pct === 0
      ? { text: 'Same as last month so far', cls: 'text-secondary dark:text-secondary-dark' }
      : pct < 0
      ? { text: `▼ ${Math.abs(pct)}% less than last month so far`, cls: 'text-positive dark:text-positive-dark' }
      : { text: `▲ ${pct}% more than last month so far`, cls: 'text-warn dark:text-warn-dark' };
  const endPct =
    pace.lastMonthTotal > 0
      ? Math.round(((pace.projected - pace.lastMonthTotal) / pace.lastMonthTotal) * 100)
      : null;

  const cell = (label: string, value: string, strong?: boolean) => (
    <View className="flex-1">
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">{label}</Text>
      <Text
        className={`text-[20px] tabular-nums text-label dark:text-label-dark ${strong ? 'font-bold' : 'font-semibold'}`}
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
      <Text className={`mt-1 text-[15px] font-medium ${verdict.cls}`}>{verdict.text}</Text>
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
    <View className="flex-row items-center gap-1.5">
      <View
        style={{
          width: 14,
          height: 0,
          borderTopWidth: 2,
          borderColor: color,
          borderStyle: dashed ? 'dashed' : 'solid',
          opacity: dashed ? 0.6 : 1,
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
          <AnimatedListItem key={c.id} index={i}>
            <Row
              first={i === 0}
              left={<CategoryIcon name={c.name} />}
              title={c.name}
              subtitle={
                <View className="mt-1.5 h-[5px] overflow-hidden rounded-full" style={{ backgroundColor: fill(isDark) }}>
                  <View
                    className="h-full rounded-full"
                    style={{ width: `${Math.max((c.total / top) * 100, 3)}%`, backgroundColor: tint(isDark) }}
                  />
                </View>
              }
              value={show(rsWhole(c.total))}
              valueSub={
                <Text
                  className={`mt-0.5 text-[13px] ${
                    change !== null && change > 0
                      ? 'text-warn dark:text-warn-dark'
                      : 'text-secondary dark:text-secondary-dark'
                  }`}
                >
                  {change === null ? 'new' : change === 0 ? 'same' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%`}
                </Text>
              }
            />
          </AnimatedListItem>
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

const bandColor = (isDark: boolean) => (isDark ? '#0C3B2E' : '#0F7B5F');

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Fills the status-bar strip so scrolled content never shows under the clock. */
function StatusBackdrop({ top }: { top: number }) {
  const isDark = useIsDark();
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, zIndex: 10, backgroundColor: bandColor(isDark) }}
    />
  );
}

function GreetingBand({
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
  const first = name?.trim().split(/\s+/)[0];
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <View
      style={{
        backgroundColor: bandColor(isDark),
        paddingTop: top + 14,
        paddingBottom: 76,
        paddingHorizontal: 20,
      }}
    >
      <View className="flex-row items-center">
        <View className="flex-1">
          <Text className="text-[13px] font-medium" style={{ color: 'rgba(255,255,255,0.75)' }}>
            {date}
          </Text>
          <Text className="mt-0.5 text-[24px] font-bold text-white" numberOfLines={1}>
            {first ? `${greeting()}, ${first}` : greeting()}
          </Text>
        </View>
        <AnimatedPressable
          onPress={onToggleHidden}
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
          hitSlop={6}
          className="mr-2.5 h-10 w-10 items-center justify-center rounded-full"
          style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
        >
          {hidden ? (
            <EyeOff size={19} color="#fff" strokeWidth={2} />
          ) : (
            <Eye size={19} color="#fff" strokeWidth={2} />
          )}
        </AnimatedPressable>
        <AnimatedPressable
          onPress={onProfile}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          className="rounded-full"
          style={{ borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' }}
        >
          <Avatar name={name} uri={avatar} size={38} />
        </AnimatedPressable>
      </View>
    </View>
  );
}

function MiniStat({
  label,
  value,
  color,
  icon: Icon,
}: {
  label: string;
  value: string;
  color: string;
  icon: LucideIcon;
}) {
  return (
    <View className="flex-1">
      <View className="flex-row items-center gap-1.5">
        <Icon size={14} color={color} strokeWidth={2.4} />
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">{label}</Text>
      </View>
      <Text
        className="mt-0.5 text-[19px] font-semibold tabular-nums"
        style={{ color }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

interface Metric {
  key: string;
  label: string;
  value: number;
  icon: LucideIcon;
  color: string;
}

function MetricCard({ metric, wide }: { metric: Metric; wide?: boolean }) {
  const { show } = useHideAmounts();
  const Icon = metric.icon;
  const icon = (
    <View
      className="h-10 w-10 items-center justify-center rounded-xl"
      style={{ backgroundColor: `${metric.color}22` }}
    >
      <Icon size={20} color={metric.color} strokeWidth={2.2} />
    </View>
  );
  const value = (
    <Text
      className={`${wide ? 'text-[22px]' : 'text-[18px]'} font-bold tabular-nums text-label dark:text-label-dark`}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {show(rsWhole(metric.value))}
    </Text>
  );
  const label = (
    <Text className="mt-0.5 text-[13px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
      {metric.label}
    </Text>
  );
  if (wide) {
    return (
      <View className="flex-row items-center gap-3.5 rounded-2xl bg-surface px-4 py-4 dark:bg-surface-dark">
        {icon}
        <View className="flex-1">
          {value}
          {label}
        </View>
      </View>
    );
  }
  return (
    <View className="rounded-2xl bg-surface p-4 dark:bg-surface-dark">
      {icon}
      <View className="mt-3">
        {value}
        {label}
      </View>
    </View>
  );
}

export function HomeScreen({ navigation }: any) {
  const scrollRef = useScrollReset<ScrollView>();
  const insets = useSafeAreaInsets();
  const isDark = useIsDark();
  const color = tint(isDark);
  const { hidden, setHidden, show } = useHideAmounts();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false, silent = false) => {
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
  }, []);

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
  const [profile, setProfile] = useState<{ name?: string | null; avatar?: string | null }>({});

  useEffect(() => {
    apiFetch<{ name?: string | null; avatar?: string | null }>('/api/settings')
      .then(p => setProfile({ name: p.name, avatar: p.avatar }))
      .catch(() => {});
  }, []);

  // White status-bar icons over the green band while Home is on screen.
  useFocusEffect(
    useCallback(() => {
      const entry = StatusBar.pushStackEntry({
        barStyle: 'light-content',
        backgroundColor: bandColor(isDark),
      });
      return () => StatusBar.popStackEntry(entry);
    }, [isDark]),
  );

  const band = (
    <GreetingBand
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
        <StatusBackdrop top={insets.top} />
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {band}
          <View className="mx-4 -mt-14 gap-2 rounded-3xl bg-surface p-5 dark:bg-surface-dark">
            <Skeleton width={120} height={15} />
            <Skeleton width={200} height={40} />
            <Skeleton height={40} className="mt-3" />
          </View>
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
        {band}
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
  const metrics: Metric[] = [
    {
      key: 'worth',
      label: onlyAccounts ? `Net worth · ${accountCount} account${accountCount === 1 ? '' : 's'}` : 'Net worth',
      value: animatedTotal,
      icon: Wallet,
      color: tint(isDark),
    },
    ...(onlyAccounts
      ? []
      : [{ key: 'liquid', label: 'In accounts', value: netWorth.liquid, icon: Landmark, color: '#007AFF' }]),
    ...(netWorth.invested > 0
      ? [{ key: 'inv', label: 'Invested', value: netWorth.invested, icon: TrendingUp, color: '#5856D6' }]
      : []),
    ...(netWorth.receivable > 0
      ? [{ key: 'rec', label: 'Owed to you', value: netWorth.receivable, icon: HandCoins, color: '#FF9500' }]
      : []),
    ...(netWorth.owed > 0
      ? [{ key: 'owe', label: 'You owe', value: netWorth.owed, icon: HandCoins, color: '#FF2D55' }]
      : []),
  ];

  return (
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <StatusBackdrop top={insets.top} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            colors={[color]}
            tintColor="#fff"
            progressBackgroundColor={isDark ? '#1C1C1E' : '#fff'}
          />
        }
      >
        {band}

        <View
          className="mx-4 -mt-14 rounded-3xl bg-surface px-5 pb-4 pt-5 dark:bg-surface-dark"
          style={{
            shadowColor: '#000',
            shadowOpacity: isDark ? 0 : 0.08,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: isDark ? 0 : 4,
          }}
        >
          <View className="flex-row items-center gap-2">
            <View
              className="h-7 w-7 items-center justify-center rounded-full"
              style={{ backgroundColor: `${negative(isDark)}1F` }}
            >
              <ArrowUpRight size={16} color={negative(isDark)} strokeWidth={2.4} />
            </View>
            <Text className="text-[15px] text-secondary dark:text-secondary-dark">
              Spent this month
            </Text>
          </View>
          <Text
            className="mt-1 text-[38px] font-bold tabular-nums"
            style={{ letterSpacing: -0.8, color: negative(isDark) }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {show(rsWhole(animatedSpent))}
          </Text>
          {delta ? (
            <Text className={`text-[14px] ${delta.className}`}>{delta.text}</Text>
          ) : null}

          <View className="my-4 h-px bg-separator dark:bg-separator-dark" />

          <View className="flex-row">
            <MiniStat
              label="Received"
              value={show(rsWhole(thisMonth.received, { sign: thisMonth.received > 0 }))}
              color={thisMonth.received > 0 ? positive(isDark) : secondary(isDark)}
              icon={ArrowDownLeft}
            />
            <View className="mx-3 w-px bg-separator dark:bg-separator-dark" />
            <MiniStat
              label="Net"
              value={show(rsWhole(thisMonth.net, { sign: true }))}
              color={thisMonth.net >= 0 ? positive(isDark) : negative(isDark)}
              icon={thisMonth.net >= 0 ? TrendingUp : TrendingDown}
            />
          </View>
        </View>

        <SectionHeader
          title="Overview"
          action="Accounts"
          onAction={() => navigation.navigate('MoreTab', { screen: 'Accounts', initial: false })}
        />
        <View className="flex-row flex-wrap px-4" style={{ gap: 10 }}>
          {metrics.map((m, i) => (
            <View
              key={m.key}
              // Two equal columns; an odd last card takes the full row so nothing is left hanging.
              style={{
                flexBasis: metrics.length % 2 === 1 && i === metrics.length - 1 ? '100%' : '47%',
                flexGrow: 1,
              }}
            >
              <AnimatedListItem index={i}>
                <MetricCard metric={m} wide={metrics.length % 2 === 1 && i === metrics.length - 1} />
              </AnimatedListItem>
            </View>
          ))}
        </View>

        <SectionHeader title="Daily spending" />
        <Group>
          <View className="px-3 pb-2 pt-4">
            {hasSpendData ? (
              <DailyChart daily={daily} />
            ) : (
              <View className="h-[100px] items-center justify-center">
                <Text className="text-[15px] text-secondary dark:text-secondary-dark">
                  No spending in the last 30 days
                </Text>
              </View>
            )}
            {hasSpendData ? (
              <Text className="mt-1 text-center text-[12px] text-secondary dark:text-secondary-dark">
                Last 30 days · press and drag for a day
              </Text>
            ) : null}
          </View>
        </Group>

      {pace && (pace.thisMonth.some(v => v > 0) || pace.lastMonthTotal > 0) ? (
        <>
          <SectionHeader title="Spending pace" />
          <Group>
            <View className="px-4 pb-3 pt-3.5">
              <PaceCompare pace={pace} spent={thisMonth.spent} />
              <PaceChart pace={pace} />
            </View>
          </Group>
        </>
      ) : null}

      {topCategories && topCategories.length > 0 ? (
        <>
          <SectionHeader title="Where it went" />
          <CategoryBars items={topCategories} />
          <GroupFooter>Change compares the same days of last month.</GroupFooter>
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
      </ScrollView>
    </View>
  );
}
