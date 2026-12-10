import React, { useState } from 'react';
import { View, TextInput, ActivityIndicator } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import {
  GoogleSignin,
  isSuccessResponse,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { GoogleLogo } from '../components/GoogleLogo';
import { useAuth } from '../lib/AuthContext';
import { useAccent } from '../lib/accent';
import { ApiError } from '../lib/api';

export function LoginScreen() {
  const { login, loginWithGoogle } = useAuth();
  const { color: accentColor } = useAccent();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim().toLowerCase(), password);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submitGoogle() {
    setError(null);
    setGoogleBusy(true);
    try {
      await GoogleSignin.hasPlayServices();
      // Play Services otherwise silently reuses whatever account this app
      // last signed in with (or the device's primary account on the very
      // first attempt), skipping the picker even when multiple Google
      // accounts exist. Signing out first forces the chooser sheet to show.
      await GoogleSignin.signOut();
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) return; // user cancelled
      const { idToken } = response.data;
      if (!idToken) throw new Error('Google did not return an ID token.');
      await loginWithGoogle(idToken);
    } catch (err) {
      if (isErrorWithCode(err) && err.code === statusCodes.SIGN_IN_CANCELLED) {
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setGoogleBusy(false);
    }
  }

  return (
    <View className="flex-1 justify-center bg-white px-6 dark:bg-zinc-950">
      <View className="mb-10">
        <Text className="text-4xl font-extrabold tracking-tight text-neutral-900 dark:text-neutral-50">
          Khata
        </Text>
        <Text className="mt-2 text-neutral-500 dark:text-neutral-400">
          Speak or type — it keeps the books for you
        </Text>
      </View>

      <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
        Email
      </Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="you@example.com"
        className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
      />

      <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
        Password
      </Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="••••••••"
        className="mb-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
      />

      {error ? (
        <Text className="mb-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </Text>
      ) : null}

      <AnimatedPressable
        onPress={submit}
        disabled={submitting || !email || !password}
        style={{ backgroundColor: accentColor }}
        className="mt-4 items-center rounded-xl py-4 active:opacity-80 disabled:opacity-40"
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-base font-semibold text-white">Log in</Text>
        )}
      </AnimatedPressable>

      <View className="my-5 flex-row items-center gap-3">
        <View className="h-px flex-1 bg-neutral-200 dark:bg-zinc-800" />
        <Text className="text-xs uppercase text-neutral-400 dark:text-neutral-500">
          or
        </Text>
        <View className="h-px flex-1 bg-neutral-200 dark:bg-zinc-800" />
      </View>

      <AnimatedPressable
        onPress={submitGoogle}
        disabled={googleBusy || submitting}
        className="flex-row items-center justify-center gap-3 rounded-xl border border-neutral-200 bg-white py-4 active:opacity-80 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900"
      >
        {googleBusy ? (
          <ActivityIndicator color={accentColor} />
        ) : (
          <>
            <GoogleLogo size={18} />
            <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-50">
              Continue with Google
            </Text>
          </>
        )}
      </AnimatedPressable>
    </View>
  );
}
