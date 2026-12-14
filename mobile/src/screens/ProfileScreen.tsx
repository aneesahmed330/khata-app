import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
import { launchImageLibrary } from 'react-native-image-picker';
import { apiFetch, ApiError, peekCache } from '../lib/api';
import { PLACEHOLDER, label, tint } from '../lib/colors';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import {
  Avatar,
  Button,
  Group,
  GroupFooter,
  GroupLabel,
  Row,
  useIsDark,
} from '../components/ui/Kit';

type Profile = { name?: string | null; avatar?: string | null; email?: string | null };

export function ProfileScreen({ navigation }: any) {
  const isDark = useIsDark();
  const [initial, setInitial] = useState<Profile>(() => peekCache<Profile>('/api/settings') ?? {});
  const [name, setName] = useState<string>(initial.name ?? '');
  const [avatar, setAvatar] = useState<string | null>(initial.avatar ?? null);
  const touched = useRef(false);

  // Opened from Home's avatar there are no route params, so the screen loads
  // its own profile instead of relying on the caller.
  useEffect(() => {
    apiFetch<Profile>('/api/settings')
      .then(p => {
        setInitial(p);
        if (!touched.current) {
          setName(p.name ?? '');
          setAvatar(p.avatar ?? null);
        }
      })
      .catch(() => {});
  }, []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickPhoto() {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      maxWidth: 256,
      maxHeight: 256,
      quality: 0.7,
      selectionLimit: 1,
    });
    const asset = res.assets?.[0];
    if (!asset?.base64) return;
    touched.current = true;
    setAvatar(`data:${asset.type === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${asset.base64}`);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ field: 'profile', name, avatar }),
      });
      navigation.goBack();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save your profile.");
      setSaving(false);
    }
  }

  const trimmed = name.trim();

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <View className="items-center gap-3 pb-2 pt-6">
        <AnimatedPressable onPress={pickPhoto} accessibilityLabel="Change photo">
          <Avatar name={trimmed || initial.email} uri={avatar} size={104} />
        </AnimatedPressable>
        <View className="flex-row gap-6">
          <AnimatedPressable onPress={pickPhoto} hitSlop={8}>
            <Text className="text-[17px]" style={{ color: tint(isDark) }}>
              {avatar ? 'Change photo' : 'Add photo'}
            </Text>
          </AnimatedPressable>
          {avatar ? (
            <AnimatedPressable onPress={() => {
              touched.current = true;
              setAvatar(null);
            }} hitSlop={8}>
              <Text className="text-[17px] text-negative dark:text-negative-dark">
                Remove
              </Text>
            </AnimatedPressable>
          ) : null}
        </View>
      </View>

      <GroupLabel>Name</GroupLabel>
      <Group>
        <View className="min-h-[50px] justify-center px-4">
          <TextInput
            value={name}
            onChangeText={v => {
              touched.current = true;
              setName(v);
            }}
            placeholder="Your name"
            placeholderTextColor={PLACEHOLDER}
            maxLength={40}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={() => trimmed && save()}
            style={{ fontSize: 17, color: label(isDark), paddingVertical: 12 }}
          />
        </View>
      </Group>
      {initial.email ? (
        <>
          <GroupLabel>Account</GroupLabel>
          <Group>
            <Row first title="Email" value={initial.email} valueClassName="text-secondary dark:text-secondary-dark" />
          </Group>
        </>
      ) : null}
      {error ? <GroupFooter>{error}</GroupFooter> : null}

      <View className="px-4 pt-8">
        <Button title="Save" onPress={save} busy={saving} disabled={!trimmed} />
      </View>
    </ScrollView>
  );
}
