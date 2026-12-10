import React, { useState } from 'react';
import { View, ActivityIndicator, ScrollView } from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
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
import { AppIcon } from '../components/AppLoading';
import { Button, useIsDark } from '../components/ui/Kit';
import { tint } from '../lib/colors';
import { ApiError } from '../lib/api';

export function LoginScreen() {
  const { login, loginWithGoogle } = useAuth();
  const isDark = useIsDark();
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

  const fieldClass =
    'min-h-[50px] flex-1 py-3 text-[17px] text-label dark:text-label-dark';

  return (
    <ScrollView
      className="flex-1 bg-surface dark:bg-grouped-dark"
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <View className="items-center gap-3.5 px-6">
        <AppIcon size={88} />
        <Text
          className="mt-1.5 text-[30px] font-bold text-label dark:text-label-dark"
          style={{ letterSpacing: -0.4 }}
        >
          Khata
        </Text>
        <Text className="max-w-[290px] text-center text-[17px] leading-[24px] text-secondary dark:text-secondary-dark">
          Bolo ya likho. Hisaab khud ban jata hai.
        </Text>
      </View>

      <View className="gap-4 pt-11">
        <View className="mx-4 overflow-hidden rounded-xl bg-grouped dark:bg-surface-dark">
          <View className="flex-row items-center px-4">
            <Text className="w-[90px] text-[17px] text-label dark:text-label-dark">
              Email
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor="#8E8E93"
              className={fieldClass}
            />
          </View>
          <View className="flex-row items-center pl-4">
            <View
              className="flex-1 flex-row items-center border-t border-separator pr-4 dark:border-separator-dark"
              style={{ borderTopWidth: 0.5 }}
            >
              <Text className="w-[90px] text-[17px] text-label dark:text-label-dark">
                Password
              </Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="Required"
                placeholderTextColor="#8E8E93"
                onSubmitEditing={() => {
                  if (email && password && !submitting) submit();
                }}
                className={fieldClass}
              />
            </View>
          </View>
        </View>

        {error ? (
          <Text className="px-5 text-[13px] text-negative dark:text-negative-dark">
            {error}
          </Text>
        ) : null}

        <View className="px-4">
          <Button
            title="Sign in"
            onPress={submit}
            busy={submitting}
            disabled={!email || !password}
          />
        </View>

        <View className="flex-row items-center gap-3 px-8">
          <View className="h-px flex-1 bg-separator dark:bg-separator-dark" />
          <Text className="text-[13px] text-secondary dark:text-secondary-dark">or</Text>
          <View className="h-px flex-1 bg-separator dark:bg-separator-dark" />
        </View>

        <View className="px-4">
          <AnimatedPressable
            onPress={submitGoogle}
            disabled={googleBusy || submitting}
            className={`h-[50px] flex-row items-center justify-center gap-2 rounded-xl border border-[#D1D1D6] bg-surface dark:border-separator-dark dark:bg-surface-dark ${
              submitting ? 'opacity-40' : ''
            }`}
          >
            {googleBusy ? (
              <ActivityIndicator color={tint(isDark)} />
            ) : (
              <>
                <GoogleLogo size={18} />
                <Text className="text-[17px] font-semibold text-label dark:text-label-dark">
                  Continue with Google
                </Text>
              </>
            )}
          </AnimatedPressable>
        </View>
      </View>
    </ScrollView>
  );
}
