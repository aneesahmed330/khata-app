import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from './AppText';

// The type scale every screen should read from instead of hand-rolling its
// own text-[Npx] bracket — the audit gap this fixes: the same conceptual
// role (a page title, a section label, a caption) rendered at a different
// size on every screen it appeared on.

export function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">
      {children}
    </Text>
  );
}

export function SectionLabel({
  children,
  meta,
}: {
  children: React.ReactNode;
  meta?: string;
}) {
  return (
    <View className="mb-2 flex-row items-center justify-between">
      <Text className="text-[13px] font-semibold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
        {children}
      </Text>
      {meta ? (
        <Text className="text-[13px] text-neutral-400 dark:text-neutral-500">
          {meta}
        </Text>
      ) : null}
    </View>
  );
}

/** The number that matters most on a screen — always this size, regardless
 *  of which screen it's on, so "the important figure" carries the same
 *  visual weight everywhere instead of varying 24px-to-36px screen to screen. */
export function Display({
  children,
  toneClassName,
}: {
  children: React.ReactNode;
  toneClassName?: string;
}) {
  return (
    <Text
      className={`text-[32px] font-extrabold text-neutral-900 dark:text-neutral-50 ${
        toneClassName ?? ''
      }`}
    >
      {children}
    </Text>
  );
}

export function BodyText({
  children,
  numberOfLines,
}: {
  children: React.ReactNode;
  numberOfLines?: number;
}) {
  return (
    <Text
      className="text-[15px] text-neutral-900 dark:text-neutral-50"
      numberOfLines={numberOfLines}
    >
      {children}
    </Text>
  );
}

export function Caption({ children }: { children: React.ReactNode }) {
  return (
    <Text className="text-xs text-neutral-400 dark:text-neutral-500">
      {children}
    </Text>
  );
}
