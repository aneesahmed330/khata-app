import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from '../ui/AppText';
import { Group, GroupFooter, SectionHeader, useIsDark } from '../ui/Kit';
import { secondary, separator, tint } from '../../lib/colors';
import { rsWhole, useHideAmounts } from '../../lib/money';

type Weekday = { label: string; total: number; days: number; avg: number };

export function WeekdayBars({ weekdays }: { weekdays: Weekday[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  if (weekdays.length === 0) return null;
  const max = Math.max(...weekdays.map(w => w.avg), 1);
  const heaviest = weekdays.reduce((a, b) => (b.avg > a.avg ? b : a));
  return (
    <>
      <SectionHeader title="By day of the week" />
      <Group>
        <View className="px-4 py-2">
          {weekdays.map((w, i) => (
            <View
              key={w.label}
              className="flex-row items-center gap-3 py-2.5"
              style={i > 0 ? { borderTopWidth: 0.5, borderColor: separator(isDark) } : undefined}
            >
              <Text className="w-[84px] text-[15px] text-label dark:text-label-dark" numberOfLines={1}>
                {w.label}
              </Text>
              <View className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: separator(isDark) }}>
                <View
                  className="h-full rounded-full"
                  style={{
                    width: `${w.avg > 0 ? Math.max((w.avg / max) * 100, 1.5) : 0}%`,
                    backgroundColor: w === heaviest ? tint(isDark) : secondary(isDark),
                  }}
                />
              </View>
              <Text className="w-[84px] text-right text-[15px] tabular-nums text-label dark:text-label-dark" numberOfLines={1}>
                {w.avg > 0 ? show(rsWhole(w.avg)) : '—'}
              </Text>
            </View>
          ))}
        </View>
      </Group>
      <GroupFooter>
        {heaviest.avg > 0
          ? `${heaviest.label}s cost the most. Average on days you spent, last 12 months`
          : 'Average on days you spent, last 12 months'}
      </GroupFooter>
    </>
  );
}
