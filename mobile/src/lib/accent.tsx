import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ACCENT_KEY = 'khata:accent';

export interface AccentPreset {
  key: string;
  label: string;
  color: string;
}

// A curated palette, not a color wheel — every entry here is a single hex
// already chosen to read cleanly as a solid button/icon/chart fill on both
// light and dark surfaces (the same "one hex, no light/dark branch" approach
// indigo already used everywhere after the SaaS-polish pass), so picking one
// can never land the user on a color that looks broken in either theme.
export const ACCENT_PRESETS: AccentPreset[] = [
  { key: 'indigo', label: 'Indigo', color: '#4f46e5' },
  { key: 'blue', label: 'Blue', color: '#2563eb' },
  { key: 'teal', label: 'Teal', color: '#0d9488' },
  { key: 'emerald', label: 'Emerald', color: '#059669' },
  { key: 'amber', label: 'Amber', color: '#d97706' },
  { key: 'rose', label: 'Rose', color: '#e11d48' },
  { key: 'violet', label: 'Violet', color: '#7c3aed' },
];

const DEFAULT_ACCENT = ACCENT_PRESETS[0]!;

interface AccentState {
  accentKey: string;
  color: string;
  setAccent: (key: string) => void;
}

const AccentContext = createContext<AccentState | null>(null);

/** One provider at the app root, loading the saved choice on mount — unlike
 *  theme.ts's dark/light flip, a one-frame default-color flash before
 *  AsyncStorage resolves is low-stakes enough not to need App.tsx's
 *  block-first-paint treatment. */
export function AccentProvider({ children }: { children: React.ReactNode }) {
  const [accentKey, setAccentKeyState] = useState(DEFAULT_ACCENT.key);

  useEffect(() => {
    AsyncStorage.getItem(ACCENT_KEY).then(saved => {
      if (saved && ACCENT_PRESETS.some(p => p.key === saved)) {
        setAccentKeyState(saved);
      }
    });
  }, []);

  function setAccent(key: string) {
    setAccentKeyState(key);
    AsyncStorage.setItem(ACCENT_KEY, key);
  }

  const preset =
    ACCENT_PRESETS.find(p => p.key === accentKey) ?? DEFAULT_ACCENT;

  return (
    <AccentContext.Provider
      value={{ accentKey, color: preset.color, setAccent }}
    >
      {children}
    </AccentContext.Provider>
  );
}

/** The one hook every screen reads its "primary accent" color from — a
 *  button/FAB/active-tab/chart-line that was hardcoded to indigo during the
 *  SaaS-polish pass should read `useAccent().color` instead so it follows
 *  whatever the user picks in Settings. */
export function useAccent(): AccentState {
  const ctx = useContext(AccentContext);
  if (!ctx) throw new Error('useAccent must be used within AccentProvider');
  return ctx;
}
