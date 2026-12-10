import React from 'react';
import { Platform } from 'react-native';
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme } from 'nativewind';
import { useAuth } from '../lib/AuthContext';
import { useAccent } from '../lib/accent';
import { border, groupedBg, surface } from '../lib/colors';
import { LoginScreen } from '../screens/LoginScreen';
import { TabNavigator } from './TabNavigator';
import { AppLoading } from '../components/AppLoading';

const Stack = createNativeStackNavigator();

// The RN equivalent of middleware.ts's redirect-when-unauthenticated: there is
// no edge layer on a native client, so this root switch (Login vs the real
// app) IS the auth gate, driven by AuthContext's keychain-backed state.
export function RootNavigator() {
  const { ready, loggedIn } = useAuth();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color: accentColor } = useAccent();

  if (!ready) {
    return <AppLoading />;
  }

  // React Navigation's own theme controls the bits NativeWind's className
  // can't reach — the native stack header (its back-button/title tint
  // defaults to RN Navigation's own blue unless `colors.primary` is set) and
  // the brief background flash during screen transitions. `primary` is
  // rebuilt from useAccent() on every render so a picked accent reaches
  // native headers too, not just NativeWind-styled screen content.
  const base = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    // Tab labels and native headers render through these, not AppText.
    fonts:
      Platform.OS === 'android'
        ? {
            regular: { fontFamily: 'Inter', fontWeight: '400' as const },
            medium: { fontFamily: 'Inter', fontWeight: '500' as const },
            bold: { fontFamily: 'Inter', fontWeight: '600' as const },
            heavy: { fontFamily: 'Inter', fontWeight: '700' as const },
          }
        : base.fonts,
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: groupedBg(isDark),
      card: surface(isDark),
      border: border(isDark),
      primary: accentColor,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{ headerShown: false, animation: 'fade' }}
      >
        {loggedIn ? (
          <Stack.Screen name="Tabs" component={TabNavigator} />
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
