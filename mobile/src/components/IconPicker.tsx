import React from 'react';
import { View } from 'react-native';
import { type LucideIcon } from 'lucide-react-native';
import { AnimatedPressable } from './AnimatedPressable';
import { AppText as Text } from './ui/AppText';
import { COLOR_CHOICES, ICON_CHOICES, IconSquare, useIsDark } from './ui/Kit';
import { fill, label, secondary, tint } from '../lib/colors';

export type IconValue = { icon: string | null; color: string | null };

const ICON_ENTRIES = Object.entries(ICON_CHOICES);
const CELL = { width: `${100 / 6}%` } as const;

export function IconPicker({
  value,
  onChange,
  fallback,
}: {
  value: IconValue;
  onChange: (v: IconValue) => void;
  fallback: { icon: LucideIcon; color: string };
}) {
  const isDark = useIsDark();
  const Icon = (value.icon && ICON_CHOICES[value.icon]) || fallback.icon;
  const color = value.color || fallback.color;
  const isDefault = !value.icon && !value.color;

  return (
    <View className="gap-4 p-4">
      <View className="items-center">
        <IconSquare icon={Icon} color={color} size={56} />
      </View>

      <View className="flex-row flex-wrap">
        {COLOR_CHOICES.map(c => {
          const on = c === color;
          return (
            <View key={c} className="items-center py-1" style={CELL}>
              <AnimatedPressable
                onPress={() => onChange({ ...value, color: c })}
                accessibilityLabel={`Color ${c}`}
                accessibilityState={{ selected: on }}
                hitSlop={2}
                className="size-11 items-center justify-center rounded-full"
                style={{
                  borderWidth: 2,
                  borderColor: on ? label(isDark) : 'transparent',
                }}
              >
                <View
                  className="size-8 rounded-full"
                  style={{ backgroundColor: c }}
                />
              </AnimatedPressable>
            </View>
          );
        })}
      </View>

      <View className="flex-row flex-wrap">
        {ICON_ENTRIES.map(([name, Glyph]) => {
          const on = Glyph === Icon;
          return (
            <View
              key={name}
              className="items-center py-2"
              style={CELL}
            >
              <AnimatedPressable
                onPress={() => onChange({ ...value, icon: name })}
                accessibilityLabel={name}
                accessibilityState={{ selected: on }}
                className="size-11 items-center justify-center rounded-[12px]"
                style={{ backgroundColor: on ? color : fill(isDark) }}
              >
                <Glyph
                  size={22}
                  strokeWidth={1.75}
                  color={on ? '#FFFFFF' : secondary(isDark)}
                />
              </AnimatedPressable>
            </View>
          );
        })}
      </View>

      <AnimatedPressable
        onPress={() => onChange({ icon: null, color: null })}
        disabled={isDefault}
        className={`h-11 items-center justify-center ${
          isDefault ? 'opacity-40' : ''
        }`}
      >
        <Text className="text-[17px]" style={{ color: tint(isDark) }}>
          Reset to default
        </Text>
      </AnimatedPressable>
    </View>
  );
}
