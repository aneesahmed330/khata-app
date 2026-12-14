import React from 'react';
import { Group, GroupFooter, Row, SectionHeader } from '../ui/Kit';
import { rsWhole, useHideAmounts } from '../../lib/money';
import { dayMonth, todayKey } from './format';
import type { Recurring } from './types';

function status(r: Recurring, today: string): string {
  if (r.paidThisMonth) return 'Paid this month';
  if (r.nextDue < today) return `Not logged yet, usually ${dayMonth(r.nextDue)}`;
  if (r.nextDue === today) return 'Usually due today';
  return `Due around ${dayMonth(r.nextDue)}`;
}

export function RecurringSection({ items }: { items: Recurring[] }) {
  const { show } = useHideAmounts();
  if (items.length === 0) return null;
  const monthly = items.reduce((s, r) => s + r.monthly, 0);
  const today = todayKey();
  return (
    <>
      <SectionHeader title="Recurring" />
      <Group>
        <Row first title="About a month" value={show(rsWhole(monthly))} minHeight={48} />
        {items.map(r => (
          <Row
            key={r.key}
            title={r.name}
            subtitle={[r.category, `${r.months} months`].filter(Boolean).join(' · ')}
            value={show(rsWhole(r.amount))}
            valueSub={status(r, today)}
            minHeight={68}
          />
        ))}
      </Group>
      <GroupFooter>Found from items that repeat at a steady amount across 3 or more months</GroupFooter>
    </>
  );
}
