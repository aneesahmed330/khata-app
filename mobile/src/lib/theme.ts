import { useColorScheme } from 'nativewind';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'khata:theme';

export type ThemePref = 'light' | 'dark' | 'system';

/** Restores the saved theme before first paint so a chosen theme never flashes. */
export async function loadSavedTheme(
  setColorScheme: (scheme: ThemePref) => void,
): Promise<void> {
  const saved = await AsyncStorage.getItem(THEME_KEY);
  setColorScheme(saved === 'light' || saved === 'dark' ? saved : 'system');
}

export async function savedThemePref(): Promise<ThemePref> {
  const saved = await AsyncStorage.getItem(THEME_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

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
