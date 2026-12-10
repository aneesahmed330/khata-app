import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from './AppText';

export function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text
      className="text-[34px] font-bold text-label dark:text-label-dark"
      style={{ letterSpacing: -0.4 }}
    >
      {children}
    </Text>
  );
}

/** Uppercase group label (iOS grouped-table header). */
export function SectionLabel({
  children,
  meta,
}: {
  children: React.ReactNode;
  meta?: string;
}) {
  return (
    <View className="mb-1.5 flex-row items-center justify-between px-1">
      <Text className="text-[13px] uppercase text-secondary dark:text-secondary-dark">
        {children}
      </Text>
      {meta ? (
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">
          {meta}
        </Text>
      ) : null}
    </View>
  );
}

export function Display({
  children,
  toneClassName,
}: {
  children: React.ReactNode;
  toneClassName?: string;
}) {
  return (
    <Text
      className={`text-[34px] font-bold tabular-nums ${
        toneClassName ?? 'text-label dark:text-label-dark'
      }`}
      style={{ letterSpacing: -0.6 }}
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
      className="text-[17px] text-label dark:text-label-dark"
      numberOfLines={numberOfLines}
    >
      {children}
    </Text>
  );
}

export function Caption({ children }: { children: React.ReactNode }) {
  return (
    <Text className="text-[13px] text-secondary dark:text-secondary-dark">
      {children}
    </Text>
  );
}
