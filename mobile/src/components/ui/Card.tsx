import React from 'react';
import { View, useColorScheme as useRNColorScheme } from 'react-native';

// The ONE card surface for the app — before this existed, half the screens
// used a flat `border bg-neutral-50` box and the other half used this
// shadowed white surface, which reads as two different products side by
// side. Every card everywhere should be this component now.
export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const isDark = useRNColorScheme() === 'dark';
  return (
    <View
      className={`rounded-2xl border border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${className}`}
      style={{
        shadowColor: '#000',
        shadowOffset: { width: 0, height: isDark ? 0 : 1 },
        shadowOpacity: isDark ? 0 : 0.04,
        shadowRadius: 3,
        elevation: isDark ? 0 : 1,
      }}
    >
      {children}
    </View>
  );
}
