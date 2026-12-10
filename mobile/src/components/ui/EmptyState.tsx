import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from './AppText';
import { type LucideIcon } from 'lucide-react-native';
import { AnimatedPressable } from '../AnimatedPressable';
import { iconMuted } from '../../lib/colors';
import { useColorScheme } from 'nativewind';

// Replaces the plain-gray-sentence empty states repeated across History/
// Loans/Investments/Budgets/Insights — several told the user what to do
// without giving them a button to do it from, so the CTA is a first-class
// prop here, not an afterthought.
export function EmptyState({
  icon: Icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  return (
    <View className="items-center gap-3 px-6 py-14">
      <View className="size-12 items-center justify-center rounded-full bg-neutral-100 dark:bg-zinc-800">
        <Icon size={22} strokeWidth={1.75} color={iconMuted(isDark)} />
      </View>
      <View className="items-center gap-1">
        <Text className="text-[15px] font-medium text-neutral-700 dark:text-neutral-300">
          {title}
        </Text>
        {message ? (
          <Text className="text-center text-[13px] text-neutral-400 dark:text-neutral-500">
            {message}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <AnimatedPressable
          onPress={onAction}
          className="mt-1 rounded-full bg-indigo-600 px-5 py-2.5 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-white">
            {actionLabel}
          </Text>
        </AnimatedPressable>
      ) : null}
    </View>
  );
}
