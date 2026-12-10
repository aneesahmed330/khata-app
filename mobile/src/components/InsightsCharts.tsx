import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Animated, Easing, PanResponder } from 'react-native';
import { AppText as Text } from './ui/AppText';
import Svg, {
  Path,
  Line,
  Rect,
  Circle,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import { useColorScheme } from 'nativewind';
import { apiFetch, ApiError } from '../lib/api';
import { useAccent } from '../lib/accent';
import { Donut, type DonutSlice } from '../screens/InsightsScreen';
import { Card } from './ui/Card';
import { SectionLabel } from './ui/Typography';
import { SkeletonCard } from './ui/Skeleton';

// New /api/insights/charts payload — a second endpoint rather than folding
// into /api/insights, so a slow trend query never blocks the summary/donut
// content that screen already renders above this section.

interface NetWorthPoint {
  date: string;
  value: number;
}

interface CategoryTrendSeries {
  category: string;
  points: { month: string; value: number }[];
}

interface IncomeExpensePoint {
  month: string;
  income: number;
  expense: number;
}

interface PortfolioHolding {
  name: string;
  type: string;
  value: number;
}

interface LoanTimelinePoint {
  month: string;
  given: number;
  taken: number;
  repaidIn: number;
  repaidOut: number;
}

interface TagBreakdownItem {
  name: string;
  total: number;
  count: number;
}

interface ChartsData {
  netWorthTrend: NetWorthPoint[];
  categoryTrend: CategoryTrendSeries[];
  incomeVsExpense: IncomeExpensePoint[];
  portfolio: PortfolioHolding[];
  loanTimeline: LoanTimelinePoint[];
  tagBreakdown: TagBreakdownItem[];
}

// Same hand-built SVG line/bar approach as HomeScreen's DailyChart — these
// small helpers are re-derived per-file rather than shared, matching this
// app's existing convention of local chart/format helpers per screen.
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

// Same lakh/crore grouping as InsightsScreen.tsx's formatPKRWhole — not
// exported from there, so re-derived here per this file's local-helper
// convention rather than reaching across files for one function.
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

function pickLabelIndices(len: number): number[] {
  if (len <= 1) return [0];
  if (len <= 6) return Array.from({ length: len }, (_, i) => i);
  return [0, Math.floor((len - 1) / 2), len - 1];
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short' });
}

// Mirrors HomeScreen's DailyChart entrance: fade + rise + slight scale-in on
// mount/data-change, driven by a native-thread Animated.Value. Reused as-is
// by every chart below so the whole app's charts move the same way.
export function useChartReveal(dep: unknown) {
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
  }, [dep]);
  return reveal;
}

export function revealStyle(reveal: Animated.Value) {
  return {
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
  };
}

const CHART_VB_W = 320;
const CHART_HEIGHT = 140;
const CHART_GUTTER = 34;
const CHART_PAD_R = 4;
const CHART_PAD_TOP = 10;

const CATEGORY_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
const LOAN_COLORS = {
  given: '#f59e0b',
  taken: '#3b82f6',
  repaidIn: '#10b981',
  repaidOut: '#ef4444',
} as const;
const LOAN_LABELS = {
  given: 'Given',
  taken: 'Taken',
  repaidIn: 'Repaid in',
  repaidOut: 'Repaid out',
} as const;

// Same touch-scrub approach as HomeScreen's DailyChart, generalised over any
// chart's x-positions (line-point x's or bar-slot centers) so all four charts
// below can share one hook instead of four near-identical PanResponders.
function useChartScrub(xs: number[]) {
  const [containerWidth, setContainerWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const xsRef = useRef(xs);
  xsRef.current = xs;
  const widthRef = useRef(containerWidth);
  widthRef.current = containerWidth;

  const updateActive = useCallback((locationX: number) => {
    const w = widthRef.current;
    const arr = xsRef.current;
    if (!w || arr.length === 0) return;
    const svgX = (locationX / w) * CHART_VB_W;
    let nearest = 0;
    let nearestDist = Infinity;
    arr.forEach((x, i) => {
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

  const onLayout = useCallback(
    (e: { nativeEvent: { layout: { width: number } } }) =>
      setContainerWidth(e.nativeEvent.layout.width),
    [],
  );

  // Clamped so the tooltip can't run off either edge of the card at the
  // first/last point.
  const tooltipLeft = useCallback(
    (svgX: number, tooltipWidth: number) =>
      Math.min(
        Math.max((svgX / CHART_VB_W) * containerWidth - tooltipWidth / 2, 0),
        Math.max(containerWidth - tooltipWidth, 0),
      ),
    [containerWidth],
  );

  return {
    activeIndex,
    onLayout,
    panHandlers: panResponder.panHandlers,
    tooltipLeft,
  };
}

function ChartTooltip({
  left,
  width,
  children,
}: {
  left: number;
  width: number;
  children: React.ReactNode;
}) {
  return (
    <View
      pointerEvents="none"
      className="absolute top-0 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-800"
      style={{ left, width }}
    >
      {children}
    </View>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <Text className="py-6 text-center text-neutral-400 dark:text-neutral-500">
      {children}
    </Text>
  );
}

function ChartAxisGrid({
  ticks,
  yScale,
  plotLeft,
  plotRight,
  gridColor,
  axisTextColor,
}: {
  ticks: number[];
  yScale: (v: number) => number;
  plotLeft: number;
  plotRight: number;
  gridColor: string;
  axisTextColor: string;
}) {
  return (
    <>
      {ticks.map(t => {
        const y = yScale(t);
        return (
          <React.Fragment key={t}>
            <Line
              x1={plotLeft}
              x2={plotRight}
              y1={y}
              y2={y}
              stroke={gridColor}
              strokeWidth={1}
              opacity={0.7}
            />
            <SvgText
              x={plotLeft - 6}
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
    </>
  );
}

function NetWorthTrendChart({
  points,
  isDark,
}: {
  points: NetWorthPoint[];
  isDark: boolean;
}) {
  const { color } = useAccent();
  const values = points.map(p => p.value);
  const rawMax = Math.max(...values, 1);
  const rawMin = Math.min(...values, 0);
  const ticks = niceTicks(rawMax, 3);
  const axisMax = ticks[ticks.length - 1] || 1;
  const axisMin = Math.min(0, rawMin);
  const baseline = CHART_HEIGHT - 20;
  const plotLeft = CHART_GUTTER;
  const plotRight = CHART_VB_W - CHART_PAD_R;

  const xScale = scaleLinear(
    [0, Math.max(points.length - 1, 1)],
    [plotLeft, plotRight],
  );
  const yScale = scaleLinear([axisMin, axisMax], [baseline, CHART_PAD_TOP]);
  const coords = points.map((p, i) => ({ x: xScale(i), y: yScale(p.value) }));

  const gridColor = isDark ? '#27272a' : '#f0f0f0';
  const axisTextColor = isDark ? '#71717a' : '#a3a3a3';
  const labelIdx = pickLabelIndices(points.length);
  const reveal = useChartReveal(points);

  const scrub = useChartScrub(coords.map(c => c.x));
  const active =
    scrub.activeIndex !== null ? points[scrub.activeIndex] : undefined;
  const activeCoord =
    scrub.activeIndex !== null ? coords[scrub.activeIndex] : undefined;
  const tooltipWidth = 108;

  return (
    <Animated.View
      style={revealStyle(reveal)}
      onLayout={scrub.onLayout}
      {...scrub.panHandlers}
    >
      <Svg
        width="100%"
        height={CHART_HEIGHT}
        viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}
      >
        <Defs>
          <LinearGradient id="netWorthGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={color} stopOpacity={0.26} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <ChartAxisGrid
          ticks={ticks}
          yScale={yScale}
          plotLeft={plotLeft}
          plotRight={plotRight}
          gridColor={gridColor}
          axisTextColor={axisTextColor}
        />
        <Path d={areaPath(coords, baseline)} fill="url(#netWorthGradient)" />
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
              i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'
            }
            fontSize={9}
            fill={axisTextColor}
          >
            {formatDateLabel(points[i]!.date)}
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
        <ChartTooltip
          left={scrub.tooltipLeft(activeCoord!.x, tooltipWidth)}
          width={tooltipWidth}
        >
          <Text
            className="text-[10px] text-neutral-400 dark:text-neutral-500"
            numberOfLines={1}
          >
            {formatDateLabel(active.date)}
          </Text>
          <Text
            className="text-[13px] font-semibold text-neutral-900 dark:text-neutral-50"
            numberOfLines={1}
          >
            {formatPKRWhole(active.value)}
          </Text>
        </ChartTooltip>
      ) : null}
    </Animated.View>
  );
}

function CategoryTrendChart({
  series,
  isDark,
}: {
  series: CategoryTrendSeries[];
  isDark: boolean;
}) {
  const monthCount = Math.max(...series.map(s => s.points.length), 1);
  const months =
    series
      .find(s => s.points.length === monthCount)
      ?.points.map(p => p.month) ?? [];
  const allValues = series.flatMap(s => s.points.map(p => p.value));
  const rawMax = Math.max(...allValues, 1);
  const ticks = niceTicks(rawMax, 3);
  const axisMax = ticks[ticks.length - 1] || 1;
  const baseline = CHART_HEIGHT - 20;
  const plotLeft = CHART_GUTTER;
  const plotRight = CHART_VB_W - CHART_PAD_R;

  const xScale = scaleLinear(
    [0, Math.max(monthCount - 1, 1)],
    [plotLeft, plotRight],
  );
  const yScale = scaleLinear([0, axisMax], [baseline, CHART_PAD_TOP]);
  const gridColor = isDark ? '#27272a' : '#f0f0f0';
  const axisTextColor = isDark ? '#71717a' : '#a3a3a3';
  const labelIdx = pickLabelIndices(monthCount);
  const reveal = useChartReveal(series);
  const monthXs = Array.from({ length: monthCount }, (_, i) => xScale(i));
  const seriesCoords = series.map(s =>
    s.points.map((p, idx) => ({ x: xScale(idx), y: yScale(p.value) })),
  );

  const scrub = useChartScrub(monthXs);
  const activeIdx = scrub.activeIndex;
  const tooltipWidth = 132;

  return (
    <View>
      <Animated.View
        style={revealStyle(reveal)}
        onLayout={scrub.onLayout}
        {...scrub.panHandlers}
      >
        <Svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}
        >
          <ChartAxisGrid
            ticks={ticks}
            yScale={yScale}
            plotLeft={plotLeft}
            plotRight={plotRight}
            gridColor={gridColor}
            axisTextColor={axisTextColor}
          />
          {series.map((s, i) => (
            <Path
              key={s.category}
              d={linePath(seriesCoords[i]!)}
              fill="none"
              stroke={CATEGORY_COLORS[i % CATEGORY_COLORS.length]!}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {labelIdx.map(i => (
            <SvgText
              key={i}
              x={xScale(i)}
              y={CHART_HEIGHT - 4}
              textAnchor={
                i === 0 ? 'start' : i === monthCount - 1 ? 'end' : 'middle'
              }
              fontSize={9}
              fill={axisTextColor}
            >
              {months[i] ? formatMonthLabel(months[i]!) : ''}
            </SvgText>
          ))}
          {activeIdx !== null ? (
            <React.Fragment>
              <Line
                x1={monthXs[activeIdx]}
                x2={monthXs[activeIdx]}
                y1={CHART_PAD_TOP}
                y2={baseline}
                stroke={axisTextColor}
                strokeWidth={1}
                opacity={0.4}
              />
              {seriesCoords.map((coords, i) =>
                coords[activeIdx] ? (
                  <Circle
                    key={series[i]!.category}
                    cx={coords[activeIdx]!.x}
                    cy={coords[activeIdx]!.y}
                    r={3.5}
                    fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]!}
                  />
                ) : null,
              )}
            </React.Fragment>
          ) : null}
        </Svg>
        {activeIdx !== null ? (
          <ChartTooltip
            left={scrub.tooltipLeft(monthXs[activeIdx]!, tooltipWidth)}
            width={tooltipWidth}
          >
            <Text
              className="text-[10px] text-neutral-400 dark:text-neutral-500"
              numberOfLines={1}
            >
              {months[activeIdx] ? formatMonthLabel(months[activeIdx]!) : ''}
            </Text>
            {series.map((s, i) => {
              const value = s.points[activeIdx]?.value;
              if (value === undefined) return null;
              return (
                <View
                  key={s.category}
                  className="mt-0.5 flex-row items-center gap-1.5"
                >
                  <View
                    style={{
                      backgroundColor:
                        CATEGORY_COLORS[i % CATEGORY_COLORS.length],
                    }}
                    className="h-1.5 w-1.5 rounded-sm"
                  />
                  <Text
                    className="flex-1 text-[10px] text-neutral-500 dark:text-neutral-400"
                    numberOfLines={1}
                  >
                    {s.category}
                  </Text>
                  <Text className="text-[11px] font-semibold text-neutral-900 dark:text-neutral-50">
                    {formatPKRWhole(value)}
                  </Text>
                </View>
              );
            })}
          </ChartTooltip>
        ) : null}
      </Animated.View>
      <View className="mt-3 flex-row flex-wrap gap-x-4 gap-y-1.5">
        {series.map((s, i) => (
          <View key={s.category} className="flex-row items-center gap-1.5">
            <View
              style={{
                backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
              }}
              className="h-2.5 w-2.5 rounded-sm"
            />
            <Text
              className="max-w-[110px] text-[12px] text-neutral-500 dark:text-neutral-400"
              numberOfLines={1}
            >
              {s.category}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View
        style={{ backgroundColor: color }}
        className="h-2.5 w-2.5 rounded-sm"
      />
      <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
        {label}
      </Text>
    </View>
  );
}

function IncomeExpenseChart({
  points,
  isDark,
}: {
  points: IncomeExpensePoint[];
  isDark: boolean;
}) {
  const rawMax = Math.max(...points.flatMap(p => [p.income, p.expense]), 1);
  const ticks = niceTicks(rawMax, 3);
  const axisMax = ticks[ticks.length - 1] || 1;
  const baseline = CHART_HEIGHT - 20;
  const plotLeft = CHART_GUTTER;
  const plotRight = CHART_VB_W - CHART_PAD_R;
  const slotWidth = (plotRight - plotLeft) / Math.max(points.length, 1);
  const barGap = 2;
  const barWidth = Math.max((slotWidth - barGap * 3) / 2, 2);

  const yScale = scaleLinear([0, axisMax], [baseline, CHART_PAD_TOP]);
  const gridColor = isDark ? '#27272a' : '#f0f0f0';
  const axisTextColor = isDark ? '#71717a' : '#a3a3a3';
  const labelIdx = pickLabelIndices(points.length);
  const reveal = useChartReveal(points);
  const slotCenters = points.map(
    (_, i) => plotLeft + i * slotWidth + slotWidth / 2,
  );

  const scrub = useChartScrub(slotCenters);
  const activeIdx = scrub.activeIndex;
  const active = activeIdx !== null ? points[activeIdx] : undefined;
  const tooltipWidth = 118;

  return (
    <View>
      <Animated.View
        style={revealStyle(reveal)}
        onLayout={scrub.onLayout}
        {...scrub.panHandlers}
      >
        <Svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}
        >
          <ChartAxisGrid
            ticks={ticks}
            yScale={yScale}
            plotLeft={plotLeft}
            plotRight={plotRight}
            gridColor={gridColor}
            axisTextColor={axisTextColor}
          />
          {activeIdx !== null ? (
            <Rect
              x={plotLeft + activeIdx * slotWidth}
              y={CHART_PAD_TOP}
              width={slotWidth}
              height={baseline - CHART_PAD_TOP}
              fill={isDark ? '#ffffff' : '#000000'}
              opacity={0.05}
            />
          ) : null}
          {points.map((p, i) => {
            const slotX = plotLeft + i * slotWidth;
            const incomeX = slotX + barGap;
            const expenseX = incomeX + barWidth + barGap;
            const incomeY = yScale(p.income);
            const expenseY = yScale(p.expense);
            return (
              <React.Fragment key={p.month}>
                <Rect
                  x={incomeX}
                  y={incomeY}
                  width={barWidth}
                  height={Math.max(baseline - incomeY, 0)}
                  rx={1.5}
                  fill="#10b981"
                />
                <Rect
                  x={expenseX}
                  y={expenseY}
                  width={barWidth}
                  height={Math.max(baseline - expenseY, 0)}
                  rx={1.5}
                  fill="#ef4444"
                />
              </React.Fragment>
            );
          })}
          {labelIdx.map(i => (
            <SvgText
              key={i}
              x={plotLeft + i * slotWidth + slotWidth / 2}
              y={CHART_HEIGHT - 4}
              textAnchor="middle"
              fontSize={9}
              fill={axisTextColor}
            >
              {formatMonthLabel(points[i]!.month)}
            </SvgText>
          ))}
        </Svg>
        {active ? (
          <ChartTooltip
            left={scrub.tooltipLeft(slotCenters[activeIdx!]!, tooltipWidth)}
            width={tooltipWidth}
          >
            <Text
              className="text-[10px] text-neutral-400 dark:text-neutral-500"
              numberOfLines={1}
            >
              {formatMonthLabel(active.month)}
            </Text>
            <View className="mt-0.5 flex-row items-center justify-between gap-2">
              <Text className="text-[10px] text-emerald-600 dark:text-emerald-400">
                Income
              </Text>
              <Text className="text-[11px] font-semibold text-neutral-900 dark:text-neutral-50">
                {formatPKRWhole(active.income)}
              </Text>
            </View>
            <View className="mt-0.5 flex-row items-center justify-between gap-2">
              <Text className="text-[10px] text-red-600 dark:text-red-400">
                Expense
              </Text>
              <Text className="text-[11px] font-semibold text-neutral-900 dark:text-neutral-50">
                {formatPKRWhole(active.expense)}
              </Text>
            </View>
          </ChartTooltip>
        ) : null}
      </Animated.View>
      <View className="mt-3 flex-row gap-4">
        <LegendDot color="#10b981" label="Income" />
        <LegendDot color="#ef4444" label="Expense" />
      </View>
    </View>
  );
}

function LoanTimelineChart({
  points,
  isDark,
}: {
  points: LoanTimelinePoint[];
  isDark: boolean;
}) {
  const rawMax = Math.max(
    ...points.flatMap(p => [p.given, p.taken, p.repaidIn, p.repaidOut]),
    1,
  );
  const ticks = niceTicks(rawMax, 3);
  const axisMax = ticks[ticks.length - 1] || 1;
  const baseline = CHART_HEIGHT - 20;
  const plotLeft = CHART_GUTTER;
  const plotRight = CHART_VB_W - CHART_PAD_R;
  const slotWidth = (plotRight - plotLeft) / Math.max(points.length, 1);
  const barGap = 1.5;
  const barWidth = Math.max((slotWidth - barGap * 5) / 4, 1.5);

  const yScale = scaleLinear([0, axisMax], [baseline, CHART_PAD_TOP]);
  const gridColor = isDark ? '#27272a' : '#f0f0f0';
  const axisTextColor = isDark ? '#71717a' : '#a3a3a3';
  const labelIdx = pickLabelIndices(points.length);
  const keys = ['given', 'taken', 'repaidIn', 'repaidOut'] as const;
  const reveal = useChartReveal(points);
  const slotCenters = points.map(
    (_, i) => plotLeft + i * slotWidth + slotWidth / 2,
  );

  const scrub = useChartScrub(slotCenters);
  const activeIdx = scrub.activeIndex;
  const active = activeIdx !== null ? points[activeIdx] : undefined;
  const tooltipWidth = 122;

  return (
    <View>
      <Animated.View
        style={revealStyle(reveal)}
        onLayout={scrub.onLayout}
        {...scrub.panHandlers}
      >
        <Svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${CHART_VB_W} ${CHART_HEIGHT}`}
        >
          <ChartAxisGrid
            ticks={ticks}
            yScale={yScale}
            plotLeft={plotLeft}
            plotRight={plotRight}
            gridColor={gridColor}
            axisTextColor={axisTextColor}
          />
          {activeIdx !== null ? (
            <Rect
              x={plotLeft + activeIdx * slotWidth}
              y={CHART_PAD_TOP}
              width={slotWidth}
              height={baseline - CHART_PAD_TOP}
              fill={isDark ? '#ffffff' : '#000000'}
              opacity={0.05}
            />
          ) : null}
          {points.map((p, i) => {
            const slotX = plotLeft + i * slotWidth;
            return (
              <React.Fragment key={p.month}>
                {keys.map((k, ki) => {
                  const x = slotX + barGap + ki * (barWidth + barGap);
                  const y = yScale(p[k]);
                  return (
                    <Rect
                      key={k}
                      x={x}
                      y={y}
                      width={barWidth}
                      height={Math.max(baseline - y, 0)}
                      rx={1}
                      fill={LOAN_COLORS[k]}
                    />
                  );
                })}
              </React.Fragment>
            );
          })}
          {labelIdx.map(i => (
            <SvgText
              key={i}
              x={plotLeft + i * slotWidth + slotWidth / 2}
              y={CHART_HEIGHT - 4}
              textAnchor="middle"
              fontSize={9}
              fill={axisTextColor}
            >
              {formatMonthLabel(points[i]!.month)}
            </SvgText>
          ))}
        </Svg>
        {active ? (
          <ChartTooltip
            left={scrub.tooltipLeft(slotCenters[activeIdx!]!, tooltipWidth)}
            width={tooltipWidth}
          >
            <Text
              className="text-[10px] text-neutral-400 dark:text-neutral-500"
              numberOfLines={1}
            >
              {formatMonthLabel(active.month)}
            </Text>
            {keys.map(k => (
              <View key={k} className="mt-0.5 flex-row items-center gap-1.5">
                <View
                  style={{ backgroundColor: LOAN_COLORS[k] }}
                  className="h-1.5 w-1.5 rounded-sm"
                />
                <Text
                  className="flex-1 text-[10px] text-neutral-500 dark:text-neutral-400"
                  numberOfLines={1}
                >
                  {LOAN_LABELS[k]}
                </Text>
                <Text className="text-[11px] font-semibold text-neutral-900 dark:text-neutral-50">
                  {formatPKRWhole(active[k])}
                </Text>
              </View>
            ))}
          </ChartTooltip>
        ) : null}
      </Animated.View>
      <View className="mt-3 flex-row flex-wrap gap-x-4 gap-y-1.5">
        <LegendDot color={LOAN_COLORS.given} label="Given" />
        <LegendDot color={LOAN_COLORS.taken} label="Taken" />
        <LegendDot color={LOAN_COLORS.repaidIn} label="Repaid in" />
        <LegendDot color={LOAN_COLORS.repaidOut} label="Repaid out" />
      </View>
    </View>
  );
}

function PortfolioDonutChart({ portfolio }: { portfolio: PortfolioHolding[] }) {
  const total = portfolio.reduce((sum, p) => sum + p.value, 0);
  const slices: DonutSlice[] = portfolio.map((p, i) => ({
    key: `${p.name}-${i}`,
    label: p.name,
    value: p.value,
  }));
  return <Donut slices={slices} total={total} />;
}

function TagBreakdownList({ tags }: { tags: TagBreakdownItem[] }) {
  const { color } = useAccent();
  const reveal = useChartReveal(tags);
  const max = Math.max(...tags.map(t => t.total), 1);

  return (
    <Animated.View style={revealStyle(reveal)}>
      {tags.map((tag, i) => {
        const widthPct = Math.max((tag.total / max) * 100, 1.5);
        return (
          <View
            key={tag.name}
            className={
              i > 0
                ? 'mt-2.5 border-t border-neutral-100 pt-2.5 dark:border-zinc-800'
                : ''
            }
          >
            <View className="flex-row items-baseline justify-between gap-3">
              <Text
                className="min-w-0 flex-1 text-[15px] text-neutral-900 dark:text-neutral-50"
                numberOfLines={1}
              >
                #{tag.name}
              </Text>
              <Text className="text-[15px] font-medium text-neutral-900 dark:text-neutral-50">
                {formatPKRWhole(tag.total)}
              </Text>
            </View>
            <View className="mt-1.5 h-1.5 w-full rounded-full bg-neutral-100 dark:bg-zinc-800">
              <View
                style={{ width: `${widthPct}%`, backgroundColor: color }}
                className="h-1.5 rounded-full"
              />
            </View>
          </View>
        );
      })}
    </Animated.View>
  );
}

function ChartCard({
  label,
  meta,
  children,
}: {
  label: string;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mt-5 px-6">
      <SectionLabel meta={meta}>{label}</SectionLabel>
      <Card className="p-4">{children}</Card>
    </View>
  );
}

export function ChartsSection({ range }: { range: string }) {
  const [data, setData] = useState<ChartsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<ChartsData>(
        `/api/insights/charts?range=${range}`,
      );
      setData(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load trends.");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View className="mt-3 gap-5 px-6">
        <SkeletonCard height={180} />
        <SkeletonCard height={180} />
        <SkeletonCard height={180} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View className="mt-8 px-6">
        <Text className="text-center text-neutral-400 dark:text-neutral-500">
          {error ?? "Couldn't load trends."}
        </Text>
      </View>
    );
  }

  const hasLoanActivity = data.loanTimeline.some(
    m => m.given > 0 || m.taken > 0 || m.repaidIn > 0 || m.repaidOut > 0,
  );

  return (
    <View className="mt-3">
      <ChartCard label="Net worth trend">
        {data.netWorthTrend.length === 0 ? (
          <EmptyNote>No net worth history yet.</EmptyNote>
        ) : (
          <NetWorthTrendChart points={data.netWorthTrend} isDark={isDark} />
        )}
      </ChartCard>

      <ChartCard label="Top categories over time">
        {data.categoryTrend.length === 0 ? (
          <EmptyNote>No category trends yet.</EmptyNote>
        ) : (
          <CategoryTrendChart series={data.categoryTrend} isDark={isDark} />
        )}
      </ChartCard>

      {data.tagBreakdown.length === 0 ? null : (
        <ChartCard label="Spending by tag">
          <TagBreakdownList tags={data.tagBreakdown} />
        </ChartCard>
      )}

      <ChartCard label="Income vs expense">
        {data.incomeVsExpense.length === 0 ? (
          <EmptyNote>No income/expense history yet.</EmptyNote>
        ) : (
          <IncomeExpenseChart points={data.incomeVsExpense} isDark={isDark} />
        )}
      </ChartCard>

      <ChartCard label="Portfolio">
        {data.portfolio.length === 0 ? (
          <EmptyNote>No investments yet.</EmptyNote>
        ) : (
          <PortfolioDonutChart portfolio={data.portfolio} />
        )}
      </ChartCard>

      {data.loanTimeline.length === 0 || !hasLoanActivity ? null : (
        <ChartCard label="Loan activity">
          <LoanTimelineChart points={data.loanTimeline} isDark={isDark} />
        </ChartCard>
      )}
    </View>
  );
}
