import React from 'react';
import { Group, GroupFooter, Row, SectionHeader } from '../ui/Kit';
import { rsWhole, useHideAmounts } from '../../lib/money';
import { dayMonth } from './format';
import type { Recurring } from './types';

export function ComingUpCard({ items }: { items: Recurring[] }) {
  const { show } = useHideAmounts();
  if (items.length === 0) return null;
  return (
    <>
      <SectionHeader title="Coming up" />
      <Group>
        {items.map((r, i) => (
          <Row
            key={r.key}
            first={i === 0}
            title={r.name}
            subtitle={dayMonth(r.nextDue)}
            value={show(rsWhole(r.amount))}
          />
        ))}
      </Group>
      <GroupFooter>Recurring, not paid yet</GroupFooter>
    </>
  );
}
