import React from 'react';
import { View } from 'react-native';

// Grouped-list surface: white (dark #1C1C1E) on the grouped background,
// no border, no shadow. Kit.Group is the same surface with mx-4 built in.
export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View
      className={`overflow-hidden rounded-xl bg-surface dark:bg-surface-dark ${className}`}
    >
      {children}
    </View>
  );
}
