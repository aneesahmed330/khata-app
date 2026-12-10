import React from 'react';
import { useColorScheme } from 'nativewind';
import { tint } from './colors';

// One brand tint (light/dark pair). Kept as a hook so existing call sites
// (`useAccent().color`) keep working.
export function AccentProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useAccent(): { color: string } {
  const { colorScheme } = useColorScheme();
  return { color: tint(colorScheme === 'dark') };
}
