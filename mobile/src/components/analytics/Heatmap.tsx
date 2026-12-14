import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText as Text } from '../ui/AppText';
import { Group, GroupFooter, SectionHeader, useIsDark } from '../ui/Kit';
import { fill, tint } from '../../lib/colors';
import { rsWhole, useHideAmounts } from '../../lib/money';
import { dayMonth } from './format';

type Day = { key: string; value: number; count: number };

const CELL = 12;
const GAP = 3;
const OPACITY = [0.28, 0.45, 0.65, 0.85, 1];
const DOW = ['Mon', '', 'Wed', '', 'Fri', '', ''];

export function Heatmap({ days }: { days: Day[] }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const ref = useRef<ScrollView>(null);
  const [picked, setPicked] = useState<Day | null>(null);
  if (days.length === 0) return null;

  const max = Math.max(...days.map(d => d.value), 1);
  const step = (v: number) => (v <= 0 ? -1 : Math.min(4, Math.ceil((v / max) * 5) - 1));
  const weeks: Day[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const active = days.filter(d => d.count > 0).length;

  return (
    <>
      <SectionHeader title="Spending heatmap" />
      <Group>
        <View className="flex-row p-4">
          <View className="mr-2" style={{ gap: GAP }}>
            {DOW.map((d, i) => (
              <View key={i} style={{ height: CELL, justifyContent: 'center' }}>
                <Text className="text-[10px] text-secondary dark:text-secondary-dark">{d}</Text>
              </View>
            ))}
          </View>
          <ScrollView
            ref={ref}
            horizontal
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}
          >
            <View className="flex-row" style={{ gap: GAP }}>
              {weeks.map((w, wi) => (
                <View key={wi} style={{ gap: GAP }}>
                  {w.map(d => {
                    const s = step(d.value);
                    const on = picked?.key === d.key;
                    return (
                      <Pressable
                        key={d.key}
                        onPress={() => setPicked(on ? null : d)}
                        style={{
                          width: CELL,
                          height: CELL,
                          borderRadius: 3,
                          backgroundColor: s < 0 ? fill(isDark) : tint(isDark),
                          opacity: s < 0 ? 1 : OPACITY[s],
                          borderWidth: on ? 1.5 : 0,
                          borderColor: tint(isDark),
                        }}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
        <View className="px-4 pb-4">
          <Text className="text-[15px] text-label dark:text-label-dark">
            {picked
              ? picked.count > 0
                ? `${dayMonth(picked.key)} · ${show(rsWhole(picked.value))}`
                : `${dayMonth(picked.key)} · no spending`
              : `${active} days with spending`}
          </Text>
        </View>
      </Group>
      <GroupFooter>Darker days cost more. Tap a day to see its total</GroupFooter>
    </>
  );
}
