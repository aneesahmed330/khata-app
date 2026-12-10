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
          className="text-[13px] font-medium text-neutral-400 dark:text-neutral-500"
          numberOfLines={1}
        >
          {label}
        </Text>
      </View>
      <Text
        className={`text-[19px] font-bold text-neutral-900 dark:text-neutral-50 ${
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
      <Text className="text-[13px] text-neutral-400 dark:text-neutral-500">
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
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-red-600 dark:text-red-400'
      }`}
    >
      {rising ? '↑' : '↓'} {Math.abs(rounded)}%
    </Text>
  );
}
