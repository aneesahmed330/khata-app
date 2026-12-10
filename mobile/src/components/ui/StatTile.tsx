import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from './AppText';

// One KPI tile instead of the three near-duplicates (Home/Insights/Loans)
// that had each drifted to a different value size for the same job.
export function StatTile({
  icon,
  label,
  value,
  toneClassName,
  delta,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  toneClassName?: string;
  delta?: React.ReactNode;
}) {
  return (
    <View className="flex-1 gap-1.5 px-3.5 py-3.5">
      <View className="flex-row items-center gap-1.5">
        {icon}
        <Text
          className="text-[13px] font-medium text-secondary dark:text-secondary-dark"
          numberOfLines={1}
        >
          {label}
        </Text>
      </View>
      <Text
        className={`text-[22px] font-bold tabular-nums text-label dark:text-label-dark ${
          toneClassName ?? ''
        }`}
        numberOfLines={1}
      >
        {value}
      </Text>
      {delta ?? null}
    </View>
  );
}

/** Mirrors the web app's DeltaChip — direction relative to `goodWhen`
 *  decides the color, not the raw sign of pct. */
export function DeltaText({
  pct,
  goodWhen,
}: {
  pct: number | null;
  goodWhen: 'up' | 'down';
}) {
  if (pct === null) return null;
  const rounded = Math.round(pct);
  if (rounded === 0) {
    return (
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">
        flat
      </Text>
    );
  }
  const rising = rounded > 0;
  const good = goodWhen === 'up' ? rising : !rising;
  return (
    <Text
      className={`text-[13px] font-semibold ${
        good
          ? 'text-positive dark:text-positive-dark'
          : 'text-warn dark:text-warn-dark'
      }`}
    >
      {rising ? '↑' : '↓'} {Math.abs(rounded)}%
    </Text>
  );
}
