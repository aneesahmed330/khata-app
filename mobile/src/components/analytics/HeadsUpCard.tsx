import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from '../ui/AppText';
import { Group, Row, SectionHeader } from '../ui/Kit';
import { rsWhole, useHideAmounts } from '../../lib/money';
import type { Anomaly } from './types';

export function HeadsUpCard({ items }: { items: Anomaly[] }) {
  const { show } = useHideAmounts();
  if (items.length === 0) return null;
  return (
    <>
      <SectionHeader title="Heads up" />
      <Group>
        {items.map((a, i) => (
          <Row
            key={`${a.kind}-${a.title}`}
            first={i === 0}
            title={a.title}
            subtitle={a.detail}
            value={show(rsWhole(a.amount))}
          />
        ))}
      </Group>
      <View className="px-5 pt-2">
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">Above your usual</Text>
      </View>
    </>
  );
}
