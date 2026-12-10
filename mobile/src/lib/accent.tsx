import React from 'react';
import { useColorScheme } from 'nativewind';
import { onTint, tint } from './colors';

// One brand tint (light/dark pair). Kept as a hook so existing call sites
// (`useAccent().color`) keep working.
export function AccentProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useAccent(): { color: string; onTint: string } {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  return { color: tint(isDark), onTint: onTint(isDark) };
}
