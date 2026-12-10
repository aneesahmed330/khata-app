import React, { useState } from 'react';
import { View, Platform } from 'react-native';
import { AppText as Text } from './ui/AppText';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CalendarRange, X } from 'lucide-react-native';
import { AnimatedPressable } from './AnimatedPressable';
import { useAccent } from '../lib/accent';

export interface HistoryRange {
  from?: string;
  to?: string;
}

// Same preset vocabulary as the web app's HistoryFilter.tsx — presets cover
// the question people actually ask ("what did I spend this month") in one
// tap; the calendar range stays for the rare exact lookup.
const PRESETS = [
  { key: 'all', label: 'All' },
  { key: '30d', label: '30d' },
  { key: 'month', label: 'Month' },
  { key: 'last', label: 'Last' },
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

function formatShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export function HistoryFilter({
  range,
  onChange,
}: {
  range: HistoryRange;
  onChange: (next: HistoryRange) => void;
}) {
  const { color } = useAccent();
  const active = activeKey(range);
  const [showCustom, setShowCustom] = useState(active === null);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  const draftFrom = range.from ? new Date(`${range.from}T00:00:00`) : undefined;
  const draftTo = range.to ? new Date(`${range.to}T00:00:00`) : undefined;

  function pick(which: 'from' | 'to', date?: Date) {
    if (Platform.OS === 'android') setPicking(null);
    if (!date) return;
    onChange({ ...range, [which]: isoDay(date) });
  }

  return (
    <View className="gap-2 px-6 pb-2">
      <View className="flex-row gap-1.5">
        {PRESETS.map(p => {
          const isActive = active === p.key;
          return (
            <AnimatedPressable
              key={p.key}
              onPress={() => {
                setShowCustom(false);
                onChange(presetRange(p.key));
              }}
              style={
                isActive
                  ? { borderColor: color, backgroundColor: color }
                  : undefined
              }
              className={`flex-1 items-center rounded-full border px-2 py-2 active:opacity-80 ${
                isActive
                  ? ''
                  : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
              }`}
            >
              <Text
                className={`text-[13px] font-medium ${
                  isActive
                    ? 'text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {p.label}
              </Text>
            </AnimatedPressable>
          );
        })}
        <AnimatedPressable
          onPress={() => setShowCustom(v => !v)}
          style={
            active === null
              ? { borderColor: color, backgroundColor: color }
              : undefined
          }
          className={`flex-row items-center gap-1 rounded-full border px-3 py-2 active:opacity-80 ${
            active === null
              ? ''
              : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
          }`}
        >
          <CalendarRange
            size={14}
            strokeWidth={1.75}
            color={active === null ? '#fff' : '#a3a3a3'}
          />
        </AnimatedPressable>
      </View>

      {showCustom ? (
        <View className="flex-row items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <AnimatedPressable
            onPress={() => setPicking('from')}
            className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 active:opacity-80 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <Text className="text-[11px] uppercase text-neutral-400 dark:text-neutral-500">
              From
            </Text>
            <Text className="text-[15px] text-neutral-900 dark:text-neutral-50">
              {range.from ? formatShort(range.from) : 'Any'}
            </Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => setPicking('to')}
            className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 active:opacity-80 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <Text className="text-[11px] uppercase text-neutral-400 dark:text-neutral-500">
              To
            </Text>
            <Text className="text-[15px] text-neutral-900 dark:text-neutral-50">
              {range.to ? formatShort(range.to) : 'Any'}
            </Text>
          </AnimatedPressable>
          {range.from || range.to ? (
            <AnimatedPressable
              onPress={() => onChange({})}
              accessibilityLabel="Clear range"
              className="size-9 items-center justify-center rounded-lg border border-neutral-200 active:opacity-80 dark:border-zinc-800"
            >
              <X size={14} strokeWidth={2} color="#a3a3a3" />
            </AnimatedPressable>
          ) : null}
        </View>
      ) : null}

      {picking ? (
        <DateTimePicker
          value={(picking === 'from' ? draftFrom : draftTo) ?? new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          maximumDate={new Date()}
          onChange={(_, date) => pick(picking, date)}
        />
      ) : null}
    </View>
  );
}
