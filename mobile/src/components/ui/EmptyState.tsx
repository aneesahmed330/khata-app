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
      <View className="size-12 items-center justify-center rounded-full bg-fill dark:bg-fill-dark">
        <Icon size={20} strokeWidth={1.75} color={iconMuted(isDark)} />
      </View>
      <View className="items-center gap-1">
        <Text className="text-[17px] font-semibold text-label dark:text-label-dark">
          {title}
        </Text>
        {message ? (
          <Text className="text-center text-[15px] leading-[20px] text-secondary dark:text-secondary-dark">
            {message}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <AnimatedPressable
          onPress={onAction}
          className="mt-1 rounded-full bg-tint px-5 py-3 active:opacity-80 dark:bg-tint-dark"
        >
          <Text className="text-[15px] font-semibold text-on-tint dark:text-on-tint-dark">
            {actionLabel}
          </Text>
        </AnimatedPressable>
      ) : null}
    </View>
  );
}
