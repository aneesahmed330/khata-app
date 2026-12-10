/**
 * Khata
 * @format
 */

import './global.css';
import { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useColorScheme } from 'nativewind';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { AuthProvider } from './src/lib/AuthContext';
import { AccentProvider } from './src/lib/accent';
import { FontScaleProvider } from './src/lib/fontScale';
import { HideAmountsProvider } from './src/lib/money';
import { AppearanceProvider } from './src/lib/appearance';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AppLoading } from './src/components/AppLoading';
import { LaunchSplash } from './src/components/LaunchSplash';
import { loadSavedTheme } from './src/lib/theme';
import { GOOGLE_WEB_CLIENT_ID } from './src/lib/config';

GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

function App() {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [themeReady, setThemeReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const endSplash = useCallback(() => setSplashDone(true), []);

  // Restore the saved theme before the first real paint — otherwise a user
  // who picked "dark" sees a light flash on every cold start (NativeWind
  // defaults to the OS scheme until told otherwise).
  useEffect(() => {
    loadSavedTheme(setColorScheme).finally(() => setThemeReady(true));
  }, [setColorScheme]);

  const isDarkMode = colorScheme === 'dark';

  // AccentProvider wraps AppLoading too — not just the post-theme app tree —
  // so the loading screen picks up the user's chosen accent instead of a
  // hardcoded color, the same one-frame-flash tradeoff accent.tsx already
  // accepts everywhere else.
  return (
    <SafeAreaProvider>
      {/* backgroundColor is required on Android — without it the status bar
          falls back to the native theme's own color, which follows the
          OS's system-wide dark/light setting rather than this app's own
          theme choice. If those two disagree (e.g. phone in dark mode,
          app set to light), icon color and bar color match and the
          battery/wifi icons become invisible. Pinning both to the same
          source (isDarkMode) keeps them always in sync. */}
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={isDarkMode ? '#000000' : '#F2F2F7'}
      />
      <AccentProvider>
        <FontScaleProvider>
          {!themeReady ? (
            <AppLoading />
          ) : (
            <AuthProvider>
              <HideAmountsProvider>
                <AppearanceProvider>
                  <RootNavigator />
                </AppearanceProvider>
              </HideAmountsProvider>
            </AuthProvider>
          )}
          {themeReady && !splashDone ? <LaunchSplash onDone={endSplash} /> : null}
        </FontScaleProvider>
      </AccentProvider>
    </SafeAreaProvider>
  );
}

export default App;
