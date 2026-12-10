import React, { useState } from 'react';
import { View, Modal, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Check } from 'lucide-react-native';
import { AppText as Text } from './ui/AppText';
import { AnimatedPressable } from './AnimatedPressable';
import { Chip, Group, GroupLabel, Row, useIsDark } from './ui/Kit';
import { chevron, tint } from '../lib/colors';
import { friendlyDate } from '../lib/money';

export interface HistoryRange {
  from?: string;
  to?: string;
}

// Same preset vocabulary as the web app's HistoryFilter.tsx — presets cover
// the question people actually ask ("what did I spend this month") in one
// tap; the calendar range stays for the rare exact lookup.
const PRESETS = [
  { key: 'all', label: 'All time' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'last', label: 'Last month' },
] as const;

type PresetKey = (typeof PRESETS)[number]['key'];

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function presetRange(key: PresetKey): HistoryRange {
  const now = new Date();
  switch (key) {
    case '30d': {
      const from = new Date(now);
      from.setDate(from.getDate() - 29);
      return { from: isoDay(from), to: isoDay(now) };
    }
    case 'month':
      return {
        from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: isoDay(now),
      };
    case 'last': {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: isoDay(first), to: isoDay(last) };
    }
    default:
      return {};
  }
}

function activeKey(range: HistoryRange): PresetKey | null {
  if (!range.from && !range.to) return 'all';
  for (const p of PRESETS) {
    if (p.key === 'all') continue;
    const r = presetRange(p.key);
    if (r.from === range.from && r.to === range.to) return p.key;
  }
  return null;
}

function rangeLabel(range: HistoryRange): string {
  const key = activeKey(range);
  if (key) return PRESETS.find(p => p.key === key)!.label;
  if (range.from && range.to) {
    return `${friendlyDate(range.from)} – ${friendlyDate(range.to)}`;
  }
  return range.from
    ? `From ${friendlyDate(range.from)}`
    : `Until ${friendlyDate(range.to!)}`;
}

/** iOS-style bottom sheet: grabber, centered title, Done in tint. */
export function FilterSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const isDark = useIsDark();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <AnimatedPressable
        onPress={onClose}
        className="flex-1 justify-end bg-black/40"
      >
        <AnimatedPressable onPress={() => {}}>
          <View
            className="rounded-t-[14px] bg-grouped pt-1.5 dark:bg-grouped-dark"
            style={{ paddingBottom: insets.bottom + 16 }}
          >
            <View
              className="mx-auto h-[5px] w-9 rounded-full"
              style={{ backgroundColor: chevron(isDark) }}
            />
            <View className="h-11 flex-row items-center justify-center px-4">
              <Text className="text-[17px] font-semibold text-label dark:text-label-dark">
                {title}
              </Text>
              <AnimatedPressable
                onPress={onClose}
                hitSlop={10}
                className="absolute right-4"
              >
                <Text
                  className="text-[17px] font-semibold"
                  style={{ color: tint(isDark) }}
                >
                  Done
                </Text>
              </AnimatedPressable>
            </View>
            {children}
          </View>
        </AnimatedPressable>
      </AnimatedPressable>
    </Modal>
  );
}

export function CheckMark({ on }: { on: boolean }) {
  const isDark = useIsDark();
  return on ? <Check size={20} color={tint(isDark)} strokeWidth={2.5} /> : null;
}

/** Date-range chip; opens a sheet with presets + a custom from/to range. */
export function HistoryFilter({
  range,
  onChange,
}: {
  range: HistoryRange;
  onChange: (next: HistoryRange) => void;
}) {
  const active = activeKey(range);
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  const draftFrom = range.from ? new Date(`${range.from}T00:00:00`) : undefined;
  const draftTo = range.to ? new Date(`${range.to}T00:00:00`) : undefined;

  function pick(which: 'from' | 'to', date?: Date) {
    if (Platform.OS === 'android') setPicking(null);
    if (!date) return;
    onChange({ ...range, [which]: isoDay(date) });
  }

  return (
    <>
      <Chip
        label={`${rangeLabel(range)} ▾`}
        selected={active !== 'all'}
        onPress={() => setOpen(true)}
      />
      <FilterSheet
        visible={open}
        title="Date range"
        onClose={() => {
          setPicking(null);
          setOpen(false);
        }}
      >
        <Group className="mt-2">
          {PRESETS.map((p, i) => (
            <Row
              key={p.key}
              first={i === 0}
              minHeight={44}
              title={p.label}
              onPress={() => {
                setPicking(null);
                onChange(presetRange(p.key));
              }}
              right={<CheckMark on={active === p.key} />}
            />
          ))}
        </Group>
        <GroupLabel>Custom range</GroupLabel>
        <Group>
          <Row
            first
            minHeight={44}
            title="From"
            value={range.from ? friendlyDate(range.from) : 'Any'}
            valueClassName="text-secondary dark:text-secondary-dark"
            onPress={() => setPicking('from')}
            chevron
          />
          <Row
            minHeight={44}
            title="To"
            value={range.to ? friendlyDate(range.to) : 'Any'}
            valueClassName="text-secondary dark:text-secondary-dark"
            onPress={() => setPicking('to')}
            chevron
          />
        </Group>
        {picking ? (
          <View className="px-4 pt-2">
            <DateTimePicker
              value={(picking === 'from' ? draftFrom : draftTo) ?? new Date()}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              maximumDate={new Date()}
              onChange={(_, date) => pick(picking, date)}
            />
          </View>
        ) : null}
      </FilterSheet>
    </>
  );
}
