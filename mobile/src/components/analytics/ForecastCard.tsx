import React, { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path, Circle } from 'react-native-svg';
import { AppText as Text } from '../ui/AppText';
import { Group, SectionHeader, useIsDark } from '../ui/Kit';
import { negative, positive, secondary, separator, tint } from '../../lib/colors';
import { rsWhole, useHideAmounts } from '../../lib/money';
import type { Forecast } from './types';

const H = 72;
const PAD = 4;

function Trend({ f }: { f: Forecast }) {
  const isDark = useIsDark();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const max = Math.max(f.projected, f.lastMonthTotal, ...f.actual, 1);
  const x = (day: number) =>
    PAD + ((day - 1) / Math.max(f.daysInMonth - 1, 1)) * (w - PAD * 2);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const solid = f.actual.map((v, i) => `${i ? 'L' : 'M'} ${x(i + 1)} ${y(v)}`).join(' ');
  const today = f.actual.length;
  const last = f.actual[today - 1] ?? 0;
  const dashed =
    f.path.length > 0
      ? `M ${x(today)} ${y(last)} ` +
        f.path.map((v, i) => `L ${x(today + i + 1)} ${y(v)}`).join(' ')
      : '';
  const c = tint(isDark);
  return (
    <View onLayout={onLayout} style={{ height: H }}>
      {w > 0 ? (
        <Svg width={w} height={H}>
          <Line x1={0} x2={w} y1={H - PAD} y2={H - PAD} stroke={separator(isDark)} strokeWidth={1} />
          {f.lastMonthTotal > 0 ? (
            <Line
              x1={0}
              x2={w}
              y1={y(f.lastMonthTotal)}
              y2={y(f.lastMonthTotal)}
              stroke={separator(isDark)}
              strokeWidth={1}
              strokeDasharray="2 4"
            />
          ) : null}
          {dashed ? (
            <Path d={dashed} stroke={secondary(isDark)} strokeWidth={1.5} strokeDasharray="4 4" fill="none" />
          ) : null}
          {solid ? <Path d={solid} stroke={c} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {today > 0 ? <Circle cx={x(today)} cy={y(last)} r={3} fill={c} /> : null}
        </Svg>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1">
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">{label}</Text>
      <Text className="mt-0.5 text-[15px] tabular-nums text-label dark:text-label-dark" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function ForecastCard({ f }: { f: Forecast }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const diff = f.projected - f.lastMonthTotal;
  const monthEnd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
  return (
    <>
      <SectionHeader title="Month end forecast" />
      <Group>
        <View className="p-4">
          <View className="flex-row items-baseline justify-between">
            <Text className="text-[15px] text-secondary dark:text-secondary-dark">On pace for</Text>
            <Text className="text-[13px] text-secondary dark:text-secondary-dark">
              {`${f.daysLeft} ${f.daysLeft === 1 ? 'day' : 'days'} left`}
            </Text>
          </View>
          <Text className="mt-1 text-[28px] font-medium tabular-nums text-label dark:text-label-dark" numberOfLines={1} adjustsFontSizeToFit>
            {show(rsWhole(f.projected))}
          </Text>
          <Text className="mt-1 text-[13px] text-secondary dark:text-secondary-dark">
            {`by ${monthEnd}`}
            {f.lastMonthTotal > 0 ? (
              <>
                {' · '}
                <Text style={{ color: diff > 0 ? negative(isDark) : positive(isDark), fontSize: 13 }}>
                  {`${show(rsWhole(Math.abs(diff)))} ${diff > 0 ? 'more' : 'less'}`}
                </Text>
                {' than last month'}
              </>
            ) : null}
          </Text>
          <View className="mt-4">
            <Trend f={f} />
          </View>
          <View className="my-4 h-px bg-separator dark:bg-separator-dark" />
          <View className="flex-row gap-3">
            <Stat label="Spent" value={show(rsWhole(f.spentSoFar))} />
            <Stat label="Everyday" value={show(rsWhole(f.everydayRemaining))} />
            <Stat label="Bills due" value={show(rsWhole(f.recurringRemaining))} />
          </View>
          {f.lastMonthTotal > 0 ? (
            <Text className="mt-3 text-[13px] text-secondary dark:text-secondary-dark">
              {`Last month ended at ${show(rsWhole(f.lastMonthTotal))}`}
            </Text>
          ) : null}
        </View>
      </Group>
    </>
  );
}
