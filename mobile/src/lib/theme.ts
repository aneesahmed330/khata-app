import { useColorScheme } from 'nativewind';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'khata:theme';

export type ThemePref = 'light' | 'dark';

/** Restores the saved theme on app boot — NativeWind's own colorScheme
 *  otherwise defaults to the OS setting on first paint, which would flash
 *  the wrong theme for a user who picked one explicitly. Call once, before
 *  the first real screen renders (see App.tsx). */
export async function loadSavedTheme(
  setColorScheme: (scheme: ThemePref) => void,
): Promise<void> {
  const saved = await AsyncStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') setColorScheme(saved);
}

/** Same toggle everywhere in the app calls through — persists alongside
 *  flipping NativeWind's own colorScheme so a restart doesn't lose it. */
export function useTheme() {
  const { colorScheme, setColorScheme } = useColorScheme();

  async function setTheme(next: ThemePref) {
    setColorScheme(next);
    await AsyncStorage.setItem(THEME_KEY, next);
  }

  return {
    isDark: colorScheme === 'dark',
    setTheme,
    toggleTheme: () => setTheme(colorScheme === 'dark' ? 'light' : 'dark'),
  };
}
