import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Animated,
  Easing,
  PanResponder,
  type LayoutChangeEvent,
  Platform,
} from 'react-native';
import { AppText as Text } from './ui/AppText';
import Svg, { Path, Line, Circle, G, Text as SvgText } from 'react-native-svg';

const SVG_FONT = Platform.OS === 'android' ? 'Inter' : undefined;
import { apiFetch, ApiError } from '../lib/api';
import {
  Button,
  Group,
  ProgressBar,
  Row,
  SectionHeader,
  categorySpec,
  useIsDark,
} from './ui/Kit';
import { SkeletonCard } from './ui/Skeleton';
import {
  CHART_OTHER,
  CHART_SERIES,
  fill,
  label,
  negative,
  secondary,
  separator,
  surface,
  tint,
} from '../lib/colors';
import { friendlyDate, rs, rsWhole, useHideAmounts } from '../lib/money';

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

// ---------- geometry ----------

// Top band is left empty so the floating scrub label never covers the data.
const PAD_TOP = 28;
const LEAD_PLOT_H = 160;
const PLOT_H = 96;
const X_LABEL_H = 20;
const AXIS_W = 40;
const ENTER_MS = 300;
const STAGGER_MS = 20;
const PAST_OPACITY = 0.55;
const SCRUB_LABEL_W = 180;

const LOAN_KEYS = ['given', 'taken', 'repaidIn', 'repaidOut'] as const;
// Money going out leads in red; the rest sit in neutral steps.
const loanColors = (isDark: boolean) => ({
  given: negative(isDark),
  repaidOut: isDark ? '#7A2E30' : '#F2A3A3',
  taken: label(isDark),
  repaidIn: comparisonGray(isDark),
});
const LOAN_LABELS = {
  given: 'Given',
  taken: 'Taken',
  repaidIn: 'Repaid in',
  repaidOut: 'Repaid out',
} as const;

const comparisonGray = (isDark: boolean) => (isDark ? '#48484A' : '#C7C7CC');
const TREND_GRAYS = ['#8E8E93', '#AEAEB2', '#C7C7CC', '#D1D1D6'];
const TREND_GRAYS_DARK = ['#8E8E93', '#6C6C70', '#545458', '#48484A'];
const trendGray = (isDark: boolean, i: number) =>
  (isDark ? TREND_GRAYS_DARK : TREND_GRAYS)[(i - 1) % TREND_GRAYS.length]!;

/** 1,20,000 -> "1.2L", 45,000 -> "45K" (lakh/crore, matching rs()). */
function abbrev(v: number, extra = 0): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  const unit = (n: number, u: string) => {
    const q = a / n;
    return `${sign}${Number(q.toFixed((q >= 10 ? 0 : 1) + extra))}${u}`;
  };
  if (a >= 1e7) return unit(1e7, 'Cr');
  if (a >= 1e5) return unit(1e5, 'L');
  if (a >= 1e3) return unit(1e3, 'K');
  return `${sign}${Math.round(a)}`;
}

/** Tight ranges (3,79,563 vs 3,81,644) would print "3.8L" twice; add decimals until ticks differ. */
function tickLabels(ticks: number[]): string[] {
  for (let extra = 0; extra < 3; extra++) {
    const labels = ticks.map((t) => abbrev(t, extra));
    if (new Set(labels).size === labels.length) return labels;
  }
  return ticks.map((t) => abbrev(t, 3));
}

function niceScale(min: number, max: number, count = 2) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { lo: 0, hi: 1, ticks: [0] };
  }
  if (max === min) max = min + (Math.abs(min) || 1);
  const rough = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rough) ?? 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + step / 2; i++)
    ticks.push(lo + i * step);
  return { lo, hi, ticks };
}

function linePath(points: { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function pathLength(points: { x: number; y: number }[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(
      points[i]!.x - points[i - 1]!.x,
      points[i]!.y - points[i - 1]!.y,
    );
  }
  return len + 1;
}

/** Bar with only the top corners rounded. */
function barPath(x: number, top: number, w: number, h: number): string {
  const r = Math.min(3.5, w / 2, h);
  const b = top + h;
  return `M ${x} ${b} L ${x} ${top + r} Q ${x} ${top} ${x + r} ${top} L ${
    x + w - r
  } ${top} Q ${x + w} ${top} ${x + w} ${top + r} L ${x + w} ${b} Z`;
}

function labelIndices(len: number): number[] {
  if (len <= 1) return [0];
  if (len <= 5) return Array.from({ length: len }, (_, i) => i);
  return [0, Math.floor((len - 1) / 2), len - 1];
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short' });
}

const ease = (x: number) => 1 - (1 - Math.min(Math.max(x, 0), 1)) ** 3;

// ---------- hooks ----------

/** Elapsed ms of a one-shot entrance, restarted when `dep` changes. */
function useEntrance(dep: unknown, totalMs: number) {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = Date.now();
    setT(0);
    const tick = () => {
      const e = Date.now() - start;
      setT(Math.min(e, totalMs));
      if (e < totalMs) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);
  return t;
}

function useChartReveal(dep: unknown) {
  const reveal = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: ENTER_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);
  return reveal;
}

function revealStyle(reveal: Animated.Value) {
  return { opacity: reveal };
}

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width),
    [],
  );
  return [width, onLayout];
}

/** Touch-scrub over any chart's x positions (px within the chart view). */
function useScrub(xs: number[], onActive?: (i: number | null) => void) {
  const [active, setActive] = useState<number | null>(null);
  const xsRef = useRef(xs);
  xsRef.current = xs;
  const onActiveRef = useRef(onActive);
  onActiveRef.current = onActive;

  const update = useCallback((i: number | null) => {
    setActive(i);
    onActiveRef.current?.(i);
  }, []);

  const nearest = useCallback(
    (x: number) => {
      const arr = xsRef.current;
      if (arr.length === 0) return;
      let best = 0;
      let bestDist = Infinity;
      arr.forEach((v, i) => {
        const d = Math.abs(v - x);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      update(best);
    },
    [update],
  );

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: e => nearest(e.nativeEvent.locationX),
      onPanResponderMove: e => nearest(e.nativeEvent.locationX),
      onPanResponderRelease: () => update(null),
      onPanResponderTerminate: () => update(null),
    }),
  ).current;

  return { active, panHandlers: pan.panHandlers };
}

// ---------- primitives ----------

function Grid({
  ticks,
  y,
  width,
}: {
  ticks: number[];
  y: (v: number) => number;
  width: number;
}) {
  const isDark = useIsDark();
  const { hidden } = useHideAmounts();
  const labels = tickLabels(ticks);
  return (
    <>
      {ticks.map((t, i) => (
        <React.Fragment key={t}>
          <Line
            x1={0}
            x2={width - AXIS_W}
            y1={y(t)}
            y2={y(t)}
            stroke={separator(isDark)}
            strokeWidth={0.5}
            strokeDasharray="3 3"
          />
          {hidden ? null : (
            <SvgText
              fontFamily={SVG_FONT}
              x={width}
              y={y(t) + 4}
              textAnchor="end"
              fontSize={11}
              fill={secondary(isDark)}
            >
              {labels[i]}
            </SvgText>
          )}
        </React.Fragment>
      ))}
    </>
  );
}

function XLabels({
  xs,
  labels,
  width,
  svgH,
}: {
  xs: number[];
  labels: string[];
  width: number;
  svgH: number;
}) {
  const isDark = useIsDark();
  const right = width - AXIS_W;
  return (
    <>
      {labelIndices(labels.length).map(i => {
        const x = xs[i] ?? 0;
        const anchor = x < 16 ? 'start' : x > right - 16 ? 'end' : 'middle';
        return (
          <SvgText
            fontFamily={SVG_FONT}
            key={i}
            x={anchor === 'start' ? 0 : anchor === 'end' ? right : x}
            y={svgH - 4}
            textAnchor={anchor}
            fontSize={11}
            fill={secondary(isDark)}
          >
            {labels[i] ?? ''}
          </SvgText>
        );
      })}
    </>
  );
}

/** Amount + date floating above the scrub position — no box, no border. */
function ScrubLabel({
  x,
  width,
  value,
  caption,
}: {
  x: number;
  width: number;
  value?: string;
  caption: string;
}) {
  const left = Math.min(
    Math.max(x - SCRUB_LABEL_W / 2, 0),
    Math.max(width - SCRUB_LABEL_W, 0),
  );
  return (
    <View
      pointerEvents="none"
      className="absolute top-0 flex-row items-baseline justify-center gap-2"
      style={{ left, width: SCRUB_LABEL_W }}
    >
      {value ? (
        <Text className="text-[13px] font-medium tabular-nums text-label dark:text-label-dark">
          {value}
        </Text>
      ) : null}
      <Text className="text-[12px] text-secondary dark:text-secondary-dark">
        {caption}
      </Text>
    </View>
  );
}

function NotEnough() {
  return (
    <Text className="py-8 text-center text-[15px] text-secondary dark:text-secondary-dark">
      Not enough data yet
    </Text>
  );
}

// ---------- line chart ----------

interface Series {
  key: string;
  color: string;
  values: number[];
}

function LineChart({
  series,
  xLabels,
  area,
  scrubValue,
  scrubCaption,
  onActive,
  plotH = PLOT_H,
}: {
  series: Series[];
  xLabels: string[];
  area?: boolean;
  scrubValue?: (i: number) => string | undefined;
  scrubCaption: (i: number) => string;
  onActive?: (i: number | null) => void;
  plotH?: number;
}) {
  const svgH = PAD_TOP + plotH + X_LABEL_H;
  const baseline = PAD_TOP + plotH;
  const isDark = useIsDark();
  const [width, onLayout] = useWidth();
  const n = Math.max(...series.map(s => s.values.length), 0);
  const all = series.flatMap(s => s.values);
  const { lo, hi, ticks } = niceScale(Math.min(...all), Math.max(...all));
  const right = width - AXIS_W;
  const x = (i: number) =>
    n <= 1 ? right / 2 : 4 + (i / (n - 1)) * (right - 8);
  const y = (v: number) => baseline - ((v - lo) / (hi - lo || 1)) * plotH;
  const xs = Array.from({ length: n }, (_, i) => x(i));
  const p = ease(useEntrance(all.join(','), ENTER_MS) / ENTER_MS);
  const { active, panHandlers } = useScrub(xs, onActive);
  const single = series.length === 1;

  return (
    <View onLayout={onLayout} style={{ height: svgH }} {...panHandlers}>
      {width > 0 ? (
        <Svg width={width} height={svgH}>
          <Grid ticks={ticks} y={y} width={width} />
          {series.map(s => {
            const pts = s.values.map((v, i) => ({ x: x(i), y: y(v) }));
            if (pts.length === 0) return null;
            const d = linePath(pts);
            const len = pathLength(pts);
            const first = pts[0]!;
            const last = pts[pts.length - 1]!;
            return (
              <G key={s.key}>
                {area ? (
                  <Path
                    d={`${d} L ${last.x} ${baseline} L ${first.x} ${baseline} Z`}
                    fill={s.color}
                    fillOpacity={0.1 * p}
                  />
                ) : null}
                <Path
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={single ? 2.5 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${len} ${len}`}
                  strokeDashoffset={len * (1 - p)}
                />
                {active === null && p >= 1 ? (
                  <Circle cx={last.x} cy={last.y} r={2.75} fill={s.color} />
                ) : null}
              </G>
            );
          })}
          {active !== null ? (
            <>
              <Line
                x1={xs[active]}
                x2={xs[active]}
                y1={PAD_TOP - 4}
                y2={baseline}
                stroke={secondary(isDark)}
                strokeWidth={1}
              />
              {series.map(s =>
                s.values[active] !== undefined ? (
                  <Circle
                    key={s.key}
                    cx={xs[active]}
                    cy={y(s.values[active]!)}
                    r={4}
                    fill={s.color}
                    stroke={surface(isDark)}
                    strokeWidth={2}
                  />
                ) : null,
              )}
            </>
          ) : null}
          <XLabels xs={xs} labels={xLabels} width={width} svgH={svgH} />
        </Svg>
      ) : null}
      {active !== null && width > 0 ? (
        <ScrubLabel
          x={xs[active]!}
          width={width}
          value={scrubValue?.(active)}
          caption={scrubCaption(active)}
        />
      ) : null}
    </View>
  );
}

// ---------- bar chart ----------

function BarChart({
  slots,
  colors,
  xLabels,
  scrubCaption,
  onActive,
  plotH = PLOT_H,
}: {
  /** slots[i][j] = value of series j in period i */
  slots: number[][];
  colors: string[];
  xLabels: string[];
  scrubCaption: (i: number) => string;
  onActive?: (i: number | null) => void;
  plotH?: number;
}) {
  const svgH = PAD_TOP + plotH + X_LABEL_H;
  const baseline = PAD_TOP + plotH;
  const [width, onLayout] = useWidth();
  const n = slots.length;
  const k = colors.length;
  const right = width - AXIS_W;
  const slot = right / Math.max(n, 1);
  // Gap between paired bars = 40% of a bar; 120% between periods.
  const w = Math.min(slot / (k + 0.4 * (k - 1) + 1.2), 14);
  const inner = 0.4 * w;
  const groupW = k * w + (k - 1) * inner;
  const { hi, ticks } = niceScale(0, Math.max(...slots.flat(), 1));
  const y = (v: number) => baseline - (v / (hi || 1)) * plotH;
  const centers = slots.map((_, i) => i * slot + slot / 2);
  const t = useEntrance(
    slots.flat().join(','),
    ENTER_MS + Math.max(n - 1, 0) * STAGGER_MS,
  );
  const { active, panHandlers } = useScrub(centers, onActive);
  const focus = active ?? n - 1;

  return (
    <View onLayout={onLayout} style={{ height: svgH }} {...panHandlers}>
      {width > 0 ? (
        <Svg width={width} height={svgH}>
          <Grid ticks={ticks} y={y} width={width} />
          {slots.map((vals, i) => {
            const grow = ease((t - i * STAGGER_MS) / ENTER_MS);
            const x0 = centers[i]! - groupW / 2;
            return (
              <G key={i} opacity={i === focus ? 1 : PAST_OPACITY}>
                {vals.map((v, j) => {
                  const h = (baseline - y(v)) * grow;
                  if (h <= 0) return null;
                  return (
                    <Path
                      key={j}
                      d={barPath(x0 + j * (w + inner), baseline - h, w, h)}
                      fill={colors[j]}
                    />
                  );
                })}
              </G>
            );
          })}
          <XLabels xs={centers} labels={xLabels} width={width} svgH={svgH} />
        </Svg>
      ) : null}
      {active !== null && width > 0 ? (
        <ScrubLabel
          x={centers[active]!}
          width={width}
          caption={scrubCaption(active)}
        />
      ) : null}
    </View>
  );
}

function LegendRows({
  items,
}: {
  items: { key: string; color: string; label: string; value: number }[];
}) {
  const { show } = useHideAmounts();
  return (
    <View className="mt-3 gap-2">
      {items.map(it => (
        <View key={it.key} className="flex-row items-center gap-2">
          <View
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: it.color }}
          />
          <Text
            className="min-w-0 flex-1 text-[15px] text-label dark:text-label-dark"
            numberOfLines={1}
          >
            {it.label}
          </Text>
          <Text className="text-[15px] tabular-nums text-secondary dark:text-secondary-dark">
            {show(rsWhole(it.value))}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------- donut ----------

/** Each category's iOS color from categorySpec, falling back to an unused
 *  palette color when two categories map to the same one — two blue slices
 *  side by side would be unreadable. */
export function distinctColors(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name, i) => {
    let c = categorySpec(name).color;
    if (used.has(c)) {
      c =
        CHART_SERIES.find(x => !used.has(x)) ??
        CHART_SERIES[i % CHART_SERIES.length]!;
    }
    used.add(c);
    return c;
  });
}

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  isOther?: boolean;
  color?: string;
}

const DONUT_SIZE = 150;
const DONUT_STROKE = 16;
const DONUT_R = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_GAP = 2;
// This react-native-svg version's Circle has no `pathLength` prop, so
// dasharray/dashoffset are real stroke units.
const DONUT_C = 2 * Math.PI * DONUT_R;

export function sliceColor(s: DonutSlice, i: number): string {
  return s.isOther
    ? CHART_OTHER
    : s.color ?? CHART_SERIES[i % CHART_SERIES.length]!;
}

/** Tap an arc to highlight it; the center then shows its value. Pass
 *  `selected`/`onSelect` to drive the highlight from a list too. */
export function Donut({
  slices,
  total,
  centerLabel = 'Total',
  aside,
  selected: selectedProp,
  onSelect,
}: {
  slices: DonutSlice[];
  total: number;
  centerLabel?: string;
  aside?: React.ReactNode;
  selected?: string | null;
  onSelect?: (key: string | null) => void;
}) {
  const [own, setOwn] = useState<string | null>(null);
  const selected = selectedProp !== undefined ? selectedProp : own;
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const reveal = useChartReveal(
    slices.map(s => `${s.key}:${s.value}`).join('|'),
  );
  if (total <= 0 || slices.length === 0) return null;

  const toggle = (key: string) => {
    const next = selected === key ? null : key;
    if (onSelect) onSelect(next);
    else setOwn(next);
  };

  const gap = slices.length > 1 ? DONUT_GAP : 0;
  const usable = DONUT_C - gap * slices.length;
  let cursor = 0;
  const arcs = slices.map((s, i) => {
    const len = Math.max((s.value / total) * usable, 0);
    const offset = DONUT_C - cursor;
    cursor += len + gap;
    return { ...s, len, offset, color: sliceColor(s, i) };
  });
  const activeArc = selected ? arcs.find(a => a.key === selected) : undefined;

  const ring = (
    <View style={{ width: DONUT_SIZE, height: DONUT_SIZE }}>
      <Svg width={DONUT_SIZE} height={DONUT_SIZE}>
        <Circle
          cx={DONUT_SIZE / 2}
          cy={DONUT_SIZE / 2}
          r={DONUT_R}
          fill="none"
          strokeWidth={DONUT_STROKE}
          stroke={fill(isDark)}
        />
        <G transform={`rotate(-90 ${DONUT_SIZE / 2} ${DONUT_SIZE / 2})`}>
          {arcs.map(a => (
            <Circle
              key={a.key}
              cx={DONUT_SIZE / 2}
              cy={DONUT_SIZE / 2}
              r={DONUT_R}
              fill="none"
              strokeWidth={DONUT_STROKE}
              stroke={a.color}
              strokeOpacity={selected !== null && selected !== a.key ? 0.3 : 1}
              strokeDasharray={`${a.len} ${DONUT_C - a.len}`}
              strokeDashoffset={a.offset}
              onPress={() => toggle(a.key)}
            />
          ))}
        </G>
      </Svg>
      <View
        pointerEvents="none"
        className="absolute inset-0 items-center justify-center px-6"
      >
        <Text
          className="text-[12px] text-secondary dark:text-secondary-dark"
          numberOfLines={1}
        >
          {activeArc ? activeArc.label : centerLabel}
        </Text>
        <Text
          className="text-[20px] font-medium tabular-nums text-label dark:text-label-dark"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {show(
            rsWhole(activeArc ? activeArc.value : total),
          )}
        </Text>
      </View>
    </View>
  );

  return (
    <Animated.View style={revealStyle(reveal)}>
      {aside ? (
        <View className="flex-row items-center gap-4">
          {ring}
          {aside}
        </View>
      ) : (
        <View className="items-center">{ring}</View>
      )}
    </Animated.View>
  );
}

// ---------- cards ----------

type Change = { text: string; positive?: boolean };

function ChartCard({
  label,
  value,
  change,
  children,
  footer,
}: {
  label: string;
  value?: string;
  change?: Change;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Group>
      <View className="p-4">
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">
          {label}
        </Text>
        {value ? (
          <Text
            className="mt-0.5 text-[22px] font-medium tabular-nums text-label dark:text-label-dark"
            numberOfLines={1}
          >
            {value}
          </Text>
        ) : null}
        {change ? (
          <Text
            className={`mt-0.5 text-[13px] tabular-nums ${
              change.positive
                ? 'text-positive dark:text-positive-dark'
                : 'text-secondary dark:text-secondary-dark'
            }`}
          >
            {change.text}
          </Text>
        ) : null}
        {children ? <View className="mt-3">{children}</View> : null}
      </View>
      {footer}
    </Group>
  );
}

function pctChange(from: number, to: number): string {
  if (from === 0) return '';
  const pct = Math.abs(((to - from) / Math.abs(from)) * 100);
  return ` · ${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

function NetWorthCard({ points }: { points: NetWorthPoint[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  if (points.length < 2) {
    return (
      <ChartCard label="Net worth">
        <NotEnough />
      </ChartCard>
    );
  }
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const diff = last.value - first.value;
  return (
    <ChartCard
      label="Net worth"
      value={show(rsWhole(last.value))}
      change={{
        text: show(
          `${rsWhole(diff, { sign: true })}${pctChange(
            first.value,
            last.value,
          )} since ${friendlyDate(first.date)}`,
        ),
        positive: diff > 0,
      }}
    >
      <LineChart
        series={[
          { key: 'nw', color: tint(isDark), values: points.map(p => p.value) },
        ]}
        xLabels={points.map(p => friendlyDate(p.date))}
        plotH={LEAD_PLOT_H}
        area
        scrubValue={i => show(rsWhole(points[i]!.value))}
        scrubCaption={i => friendlyDate(points[i]!.date)}
      />
    </ChartCard>
  );
}

function IncomeSpendingCard({ points }: { points: IncomeExpensePoint[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [active, setActive] = useState<number | null>(null);
  if (!points.some(p => p.income > 0 || p.expense > 0)) {
    return (
      <ChartCard label="Income vs spending">
        <NotEnough />
      </ChartCard>
    );
  }
  const last = points[points.length - 1]!;
  const prev = points[points.length - 2];
  const focus = points[active ?? points.length - 1]!;
  const colors = [comparisonGray(isDark), negative(isDark)];
  const spentIn = `Spent in ${formatMonthLabel(last.month)}`;
  return (
    <ChartCard
      label="Income vs spending"
      value={show(rsWhole(last.expense))}
      change={{
        text: prev
          ? show(
              `${spentIn} · ${rs(Math.round(last.expense - prev.expense), {
                sign: true,
              })}${pctChange(prev.expense, last.expense)} vs ${formatMonthLabel(
                prev.month,
              )}`,
            )
          : spentIn,
      }}
    >
      <BarChart
        slots={points.map(p => [p.income, p.expense])}
        colors={colors}
        xLabels={points.map(p => formatMonthLabel(p.month))}
        scrubCaption={i => formatMonthLabel(points[i]!.month)}
        onActive={setActive}
      />
      <LegendRows
        items={[
          {
            key: 'in',
            color: colors[0]!,
            label: 'Income',
            value: focus.income,
          },
          {
            key: 'out',
            color: colors[1]!,
            label: 'Spending',
            value: focus.expense,
          },
        ]}
      />
    </ChartCard>
  );
}

function CategoryTrendCard({ series }: { series: CategoryTrendSeries[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [active, setActive] = useState<number | null>(null);
  const monthCount = Math.max(...series.map(s => s.points.length), 0);
  if (series.length === 0 || monthCount < 2) {
    return (
      <ChartCard label="Top categories">
        <NotEnough />
      </ChartCard>
    );
  }
  const months =
    series
      .find(s => s.points.length === monthCount)
      ?.points.map(p => p.month) ?? [];
  const colors = series.map((_, i) => (i === 0 ? tint(isDark) : trendGray(isDark, i)));
  const sumAt = (i: number) =>
    series.reduce((sum, s) => sum + (s.points[i]?.value ?? 0), 0);
  const lastIdx = monthCount - 1;
  const focus = active ?? lastIdx;
  return (
    <ChartCard
      label="Top categories"
      value={show(rsWhole(sumAt(lastIdx)))}
      change={{
        text: show(
          `In ${formatMonthLabel(months[lastIdx] ?? '')} · ${rs(
            Math.round(sumAt(lastIdx) - sumAt(lastIdx - 1)),
            { sign: true },
          )} vs ${formatMonthLabel(months[lastIdx - 1] ?? '')}`,
        ),
      }}
    >
      <LineChart
        series={series.map((s, i) => ({
          key: s.category,
          color: colors[i]!,
          values: s.points.map(p => p.value),
        }))}
        xLabels={months.map(formatMonthLabel)}
        scrubCaption={i => formatMonthLabel(months[i] ?? '')}
        onActive={setActive}
      />
      <LegendRows
        items={series.map((s, i) => ({
          key: s.category,
          color: colors[i]!,
          label: s.category,
          value: s.points[focus]?.value ?? 0,
        }))}
      />
    </ChartCard>
  );
}

function LoanActivityCard({ points }: { points: LoanTimelinePoint[] }) {
  const isDark = useIsDark();
  const LOAN_COLORS = loanColors(isDark);
  const [active, setActive] = useState<number | null>(null);
  const focus = points[active ?? points.length - 1]!;
  return (
    <ChartCard label="Loan activity">
      <BarChart
        slots={points.map(p => LOAN_KEYS.map(k => p[k]))}
        colors={LOAN_KEYS.map(k => LOAN_COLORS[k])}
        xLabels={points.map(p => formatMonthLabel(p.month))}
        scrubCaption={i => formatMonthLabel(points[i]!.month)}
        onActive={setActive}
      />
      <LegendRows
        items={LOAN_KEYS.map(k => ({
          key: k,
          color: LOAN_COLORS[k],
          label: LOAN_LABELS[k],
          value: focus[k],
        }))}
      />
    </ChartCard>
  );
}

function PortfolioCard({ portfolio }: { portfolio: PortfolioHolding[] }) {
  const { show } = useHideAmounts();
  const [selected, setSelected] = useState<string | null>(null);
  const total = portfolio.reduce((sum, p) => sum + p.value, 0);
  const slices: DonutSlice[] = portfolio.map((p, i) => ({
    key: `${p.name}-${i}`,
    label: p.name,
    value: p.value,
  }));
  return (
    <ChartCard
      label="Portfolio"
      value={show(rsWhole(total))}
      change={{
        text: `${portfolio.length} ${
          portfolio.length === 1 ? 'holding' : 'holdings'
        }`,
      }}
      footer={slices.map((s, i) => (
        <Row
          key={s.key}
          left={
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: sliceColor(s, i) }} />
          }
          title={s.label}
          value={show(rsWhole(s.value))}
          valueSub={`${total > 0 ? Math.round((s.value / total) * 100) : 0}%`}
          onPress={() => setSelected(selected === s.key ? null : s.key)}
        />
      ))}
    >
      <Donut
        slices={slices}
        total={total}
        centerLabel="Value"
        selected={selected}
        onSelect={setSelected}
      />
    </ChartCard>
  );
}

function TagsCard({ tags }: { tags: TagBreakdownItem[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const max = Math.max(...tags.map(t => t.total), 1);
  const total = tags.reduce((sum, t) => sum + t.total, 0);
  return (
    <ChartCard
      label="Spending by tag"
      value={show(rsWhole(total))}
      change={{ text: `${tags.length} ${tags.length === 1 ? 'tag' : 'tags'}` }}
      footer={tags.map(tag => (
        <Row
          key={tag.name}
          title={`#${tag.name}`}
          subtitle={
            <View className="mt-2">
              <ProgressBar pct={(tag.total / max) * 100} color={tint(isDark)} />
            </View>
          }
          value={show(rsWhole(tag.total))}
          valueSub={`${tag.count} ${tag.count === 1 ? 'entry' : 'entries'}`}
        />
      ))}
    />
  );
}

export function ChartsSection({ range }: { range: string }) {
  const [data, setData] = useState<ChartsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

  let body: React.ReactNode;
  if (loading) {
    body = (
      <View className="gap-4 px-4">
        <SkeletonCard height={220} />
        <SkeletonCard height={220} />
      </View>
    );
  } else if (error || !data) {
    body = (
      <Group className="p-4">
        <Text className="text-center text-[15px] text-secondary dark:text-secondary-dark">
          {error ?? "Couldn't load trends."}
        </Text>
        <Button title="Retry" variant="plain" onPress={load} className="mt-1" />
      </Group>
    );
  } else {
    const hasLoanActivity = data.loanTimeline.some(
      m => m.given > 0 || m.taken > 0 || m.repaidIn > 0 || m.repaidOut > 0,
    );
    body = (
      <View className="gap-4">
        <NetWorthCard points={data.netWorthTrend} />
        <IncomeSpendingCard points={data.incomeVsExpense} />
        <CategoryTrendCard series={data.categoryTrend} />
        {data.tagBreakdown.length > 0 ? (
          <TagsCard tags={data.tagBreakdown} />
        ) : null}
        {data.portfolio.length > 0 ? (
          <PortfolioCard portfolio={data.portfolio} />
        ) : (
          <ChartCard label="Portfolio">
            <Text className="py-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
              No investments yet
            </Text>
          </ChartCard>
        )}
        {hasLoanActivity ? (
          <LoanActivityCard points={data.loanTimeline} />
        ) : null}
      </View>
    );
  }

  return (
    <View>
      <SectionHeader title="Trends" />
      {body}
    </View>
  );
}
