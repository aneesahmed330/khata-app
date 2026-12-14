import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from '../ui/AppText';
import { Group, GroupFooter, SectionHeader, useIsDark } from '../ui/Kit';
import { chevron, separator, tint } from '../../lib/colors';
import { rsWhole, useHideAmounts } from '../../lib/money';

type Month = { key: string; label: string; value: number };

const H = 140;

export function MonthBars({ months }: { months: Month[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  if (months.length === 0) return null;
  const logged = months.filter(m => m.value > 0);
  const avg = logged.length ? Math.round(logged.reduce((s, m) => s + m.value, 0) / logged.length) : 0;
  const max = Math.max(...months.map(m => m.value), 1);
  const last = months.length - 1;
  return (
    <>
      <SectionHeader title="Month by month" />
      <Group>
        <View className="p-4">
          {avg > 0 ? (
            <Text className="mb-3 text-[15px] text-label dark:text-label-dark">
              {`About ${show(rsWhole(avg))} a logged month`}
            </Text>
          ) : null}
          <View style={{ height: H }} className="flex-row items-end gap-1">
            {avg > 0 ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: (avg / max) * H,
                  borderTopWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: chevron(isDark),
                }}
              />
            ) : null}
            {months.map((m, i) => (
              <View key={m.key} className="flex-1 justify-end" style={{ height: H }}>
                <View
                  style={{
                    height: m.value > 0 ? Math.max((m.value / max) * H, 2) : 0,
                    borderTopLeftRadius: 3,
                    borderTopRightRadius: 3,
                    backgroundColor: i === last ? tint(isDark) : separator(isDark),
                  }}
                />
              </View>
            ))}
          </View>
          <View className="mt-2 flex-row gap-1">
            {months.map((m, i) => (
              <Text
                key={m.key}
                className={`flex-1 text-center text-[10px] ${
                  i === last ? 'text-label dark:text-label-dark' : 'text-secondary dark:text-secondary-dark'
                }`}
                numberOfLines={1}
              >
                {m.label.slice(0, 1)}
              </Text>
            ))}
          </View>
        </View>
      </Group>
      <GroupFooter>Spending in the last 12 months. This month is highlighted, dashed line is the average</GroupFooter>
    </>
  );
}
