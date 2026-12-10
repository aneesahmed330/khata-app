import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const FONT_SCALE_KEY = 'khata:fontScale';

export interface FontSizePreset {
  key: string;
  label: string;
  scale: number;
}

// Independent of the OS "Display > Font size" setting — this multiplies
// every AppText's own fontSize directly, so it works the same regardless of
// what the device's accessibility text size is set to.
export const FONT_SIZE_PRESETS: FontSizePreset[] = [
  { key: 'small', label: 'Small', scale: 0.92 },
  { key: 'medium', label: 'Medium', scale: 1 },
  { key: 'large', label: 'Large', scale: 1.15 },
];

const DEFAULT_PRESET = FONT_SIZE_PRESETS[1]!;

interface FontScaleState {
  fontSizeKey: string;
  scale: number;
  setFontSize: (key: string) => void;
}

const FontScaleContext = createContext<FontScaleState | null>(null);

/** Same one-frame-flash tradeoff as AccentProvider — loads the saved choice
 *  async rather than blocking the first paint on it. */
export function FontScaleProvider({ children }: { children: React.ReactNode }) {
  const [fontSizeKey, setFontSizeKeyState] = useState(DEFAULT_PRESET.key);

  useEffect(() => {
    AsyncStorage.getItem(FONT_SCALE_KEY).then(saved => {
      if (saved && FONT_SIZE_PRESETS.some(p => p.key === saved)) {
        setFontSizeKeyState(saved);
      }
    });
  }, []);

  function setFontSize(key: string) {
    setFontSizeKeyState(key);
    AsyncStorage.setItem(FONT_SCALE_KEY, key);
  }

  const preset =
    FONT_SIZE_PRESETS.find(p => p.key === fontSizeKey) ?? DEFAULT_PRESET;

  return (
    <FontScaleContext.Provider
      value={{ fontSizeKey, scale: preset.scale, setFontSize }}
    >
      {children}
    </FontScaleContext.Provider>
  );
}

export function useFontScale(): FontScaleState {
  const ctx = useContext(FontScaleContext);
  if (!ctx)
    throw new Error('useFontScale must be used within FontScaleProvider');
  return ctx;
}
