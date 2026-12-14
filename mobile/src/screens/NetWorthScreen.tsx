import React, { useCallback, useRef, useState } from 'react';
import {
  PanResponder,
  RefreshControl,
  ScrollView,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Line, Path } from 'react-native-svg';
import { ChartLine } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { apiFetch, peekCache } from '../lib/api';
import { rsWhole, useHideAmounts } from '../lib/money';
import {
  label,
  negative,
  positive,
  secondary,
  separator,
  tint,
} from '../lib/colors';
import {
  DoubleRule,
  Group,
  GroupFooter,
  GroupLabel,
  ProgressBar,
  Row,
  useIsDark,
} from '../components/ui/Kit';

interface Point {
  key: string;
  total: number;
  liquid: number;
  invested: number;
  loans: number;
}

interface NetWorthData {
  netWorth: {
    liquid: number;
    invested: number;
    receivable: number;
    owed: number;
    total: number;
    loansCounted: boolean;
    investmentsCounted: boolean;
  };
  points: Point[];
  accountsCounted: number;
  accountsTotal: number;
}

const PATH = '/api/net-worth';
const CHART_H = 180;
const PAD = 12;

const fmtDay = (key: string, withYear = false) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: withYear ? 'numeric' : undefined,
    timeZone: 'UTC',
  });

function NetWorthChart({ points }: { points: Point[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  const values = points.map(p => p.total);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xs = points.map(
    (_, i) => PAD + (i / Math.max(points.length - 1, 1)) * (width - PAD * 2),
  );
  const ys = values.map(
    v => PAD + (1 - (v - min) / span) * (CHART_H - PAD * 2),
  );

  const xsRef = useRef(xs);
  xsRef.current = xs;
  const nearest = (x: number) => {
    let best = 0;
    let dist = Infinity;
    xsRef.current.forEach((v, i) => {
      const d = Math.abs(v - x);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setActive(best);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => nearest(e.nativeEvent.locationX),
      onPanResponderMove: e => nearest(e.nativeEvent.locationX),
      onPanResponderRelease: () => setActive(null),
      onPanResponderTerminate: () => setActive(null),
    }),
  ).current;

  const line = xs
    .map((x, i) => `${i === 0 ? 'M' : 'L'} ${x} ${ys[i]}`)
    .join(' ');
  const area =
    width > 0
      ? `${line} L ${xs[xs.length - 1]} ${CHART_H} L ${xs[0]} ${CHART_H} Z`
      : '';
  const color = tint(isDark);
  const sel = active !== null ? points[active] : null;

  return (
    <View>
      <View className="h-10 justify-center px-5">
        {sel ? (
          <View className="flex-row items-baseline justify-between">
            <Text className="text-[13px] text-secondary dark:text-secondary-dark">
              {fmtDay(sel.key, true)}
            </Text>
            <Text className="text-[15px] tabular-nums text-label dark:text-label-dark">
              {show(rsWhole(sel.total))}
            </Text>
          </View>
        ) : (
          <Text className="text-[13px] text-secondary dark:text-secondary-dark">
            Touch and drag to read a week
          </Text>
        )}
      </View>
      <View
        style={{ height: CHART_H }}
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(e.nativeEvent.layout.width)
        }
        {...pan.panHandlers}
      >
        {width > 0 ? (
          <Svg width={width} height={CHART_H}>
            <Line
              x1={0}
              x2={width}
              y1={CHART_H - 0.5}
              y2={CHART_H - 0.5}
              stroke={separator(isDark)}
              strokeWidth={0.5}
            />
            <Path d={area} fill={color} fillOpacity={0.08} />
            <Path
              d={line}
              fill="none"
              stroke={color}
              strokeWidth={1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {active !== null ? (
              <Line
                x1={xs[active]}
                x2={xs[active]}
                y1={0}
                y2={CHART_H}
                stroke={secondary(isDark)}
                strokeWidth={1}
              />
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View className="flex-row justify-between px-5 pt-2">
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">
          {fmtDay(points[0]!.key)}
        </Text>
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">
          {fmtDay(points[points.length - 1]!.key)}
        </Text>
      </View>
    </View>
  );
}

function Delta({ title, value }: { title: string; value: number }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const color =
    value > 0 ? positive(isDark) : value < 0 ? negative(isDark) : label(isDark);
  return (
    <View>
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">
        {title}
      </Text>
      <Text className="text-[17px] tabular-nums" style={{ color }}>
        {show(rsWhole(value, { sign: true }))}
      </Text>
    </View>
  );
}

export function NetWorthScreen() {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [data, setData] = useState<NetWorthData | null>(() =>
    peekCache<NetWorthData>(PATH),
  );
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      setData(await apiFetch<NetWorthData>(PATH));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!data) {
    return error ? (
      <View className="flex-1 justify-center bg-grouped dark:bg-grouped-dark">
        <EmptyState
          icon={ChartLine}
          title="Net worth isn't available"
          message="Couldn't load it right now. Pull down to try again later."
          actionLabel="Retry"
          onAction={() => load()}
        />
      </View>
    ) : (
      <View className="flex-1 gap-4 bg-grouped p-5 dark:bg-grouped-dark">
        <Skeleton height={44} width="60%" />
        <Skeleton height={180} />
        <Skeleton height={160} />
      </View>
    );
  }

  const { netWorth: nw, points } = data;
  const now = points[points.length - 1];
  const monthAgo = points[Math.max(0, points.length - 5)];
  const first = points[0];
  const change = now && monthAgo ? now.total - monthAgo.total : 0;
  const sinceStart = now && first ? now.total - first.total : 0;

  const parts = [
    {
      label: 'In accounts',
      value: nw.liquid,
      note: `${data.accountsCounted} of ${data.accountsTotal} accounts counted`,
    },
    {
      label: 'Invested',
      value: nw.investmentsCounted ? nw.invested : 0,
      note: nw.investmentsCounted
        ? 'Latest value you recorded'
        : 'Not counted, see Settings',
    },
    {
      label: 'Owed to you',
      value: nw.loansCounted ? nw.receivable : 0,
      note: nw.loansCounted
        ? 'Open loans you gave'
        : 'Not counted, see Settings',
    },
    {
      label: 'You owe',
      value: nw.loansCounted ? -nw.owed : 0,
      note: 'Open loans you took',
    },
  ];
  const max = Math.max(...parts.map(p => Math.abs(p.value)), 1);

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
    >
      <View className="px-5 pt-4">
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">
          Today
        </Text>
        <View className="self-start">
          <Text className="text-[34px] font-semibold tabular-nums text-label dark:text-label-dark">
            {show(rsWhole(nw.total))}
          </Text>
          <DoubleRule className="mt-1" />
        </View>
        <View className="mt-4 flex-row gap-8">
          <Delta title="Last 4 weeks" value={change} />
          {first ? (
            <Delta title={`Since ${fmtDay(first.key)}`} value={sinceStart} />
          ) : null}
        </View>
      </View>

      <View className="mt-4">
        {points.length > 1 ? (
          <NetWorthChart points={points} />
        ) : (
          <Text className="px-5 py-10 text-center text-[15px] text-secondary dark:text-secondary-dark">
            A timeline appears after your first week of entries
          </Text>
        )}
      </View>

      <GroupLabel>What it is made of</GroupLabel>
      <Group>
        {parts.map((p, i) => (
          <Row
            key={p.label}
            first={i === 0}
            minHeight={72}
            title={
              <View className="gap-1.5">
                <View className="flex-row items-baseline justify-between gap-3">
                  <Text className="text-[17px] text-label dark:text-label-dark">
                    {p.label}
                  </Text>
                  <Text
                    className="text-[17px] tabular-nums"
                    style={{
                      color: p.value < 0 ? negative(isDark) : label(isDark),
                    }}
                  >
                    {show(rsWhole(p.value))}
                  </Text>
                </View>
                <ProgressBar
                  pct={(Math.abs(p.value) / max) * 100}
                  color={p.value < 0 ? negative(isDark) : secondary(isDark)}
                />
                <Text className="text-[13px] text-secondary dark:text-secondary-dark">
                  {p.note}
                </Text>
              </View>
            }
          />
        ))}
      </Group>
      <GroupFooter>
        Earlier weeks are rebuilt from your entries. Investments count at what
        you put in until today, where they use their latest value.
      </GroupFooter>
    </ScrollView>
  );
}
