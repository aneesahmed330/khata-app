import React, { useCallback, useLayoutEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Plus, Search, Tags as TagsIcon } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { TextInput } from '../components/ui/AppTextInput';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { apiFetch, ApiError, peekCache } from '../lib/api';
import { rsWhole, useHideAmounts } from '../lib/money';
import { PLACEHOLDER, tint } from '../lib/colors';
import {
  Button,
  Group,
  GroupLabel,
  Row,
  useIsDark,
} from '../components/ui/Kit';

interface TagItem {
  id: string;
  name: string;
  total: number;
  count: number;
  thisMonth: number;
  last: string | null;
}

const PATH = '/api/tags?totals=1';

export function TagsScreen({ navigation }: { navigation: any }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [tags, setTags] = useState<TagItem[] | null>(
    () => peekCache<{ tags: TagItem[] }>(PATH)?.tags ?? null,
  );
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const r = await apiFetch<{ tags: TagItem[] }>(PATH);
      setTags(r.tags);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <AnimatedPressable
          onPress={() => setAdding(true)}
          hitSlop={10}
          accessibilityLabel="New tag"
        >
          <Plus size={24} color={tint(isDark)} strokeWidth={1.75} />
        </AnimatedPressable>
      ),
    });
  }, [navigation, isDark]);

  async function createTag() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setFormError(null);
    try {
      const r = await apiFetch<{ id?: string; tag?: { id: string } }>(
        '/api/tags',
        { method: 'POST', body: JSON.stringify({ name }) },
      );
      setAdding(false);
      setNewName('');
      await load();
      const id = r.id ?? r.tag?.id;
      if (id) navigation.navigate('TagDetail', { id, name });
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Couldn't create that tag.",
      );
    } finally {
      setBusy(false);
    }
  }

  const q = search.trim().toLowerCase();
  const list = (tags ?? []).filter(t => !q || t.name.toLowerCase().includes(q));
  const last = list.length - 1;

  if (!tags) {
    return failed ? (
      <View className="flex-1 justify-center bg-grouped dark:bg-grouped-dark">
        <EmptyState
          icon={TagsIcon}
          title="Tags aren't available"
          message="Couldn't load them right now."
          actionLabel="Retry"
          onAction={() => load()}
        />
      </View>
    ) : (
      <View className="flex-1 bg-grouped pt-4 dark:bg-grouped-dark">
        <Group>
          <SkeletonList rows={5} />
        </Group>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <FlatList
        className="flex-1"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={tint(isDark)}
            colors={[tint(isDark)]}
          />
        }
        data={list}
        keyExtractor={t => t.id}
        ListHeaderComponent={
          <View>
            <View className="mx-4 mb-2 h-9 flex-row items-center gap-2 rounded-[10px] bg-field px-2 dark:bg-field-dark">
              <Search size={16} strokeWidth={1.75} color={PLACEHOLDER} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search tags"
                placeholderTextColor={PLACEHOLDER}
                autoCapitalize="none"
                className="min-w-0 flex-1 py-0 text-[17px] text-label dark:text-label-dark"
              />
            </View>
            {adding ? (
              <View className="mb-2">
                <GroupLabel>New tag</GroupLabel>
                <Group>
                  <View className="px-4 py-3">
                    <TextInput
                      value={newName}
                      onChangeText={setNewName}
                      placeholder="Tag name"
                      placeholderTextColor={PLACEHOLDER}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={createTag}
                      className="py-0 text-[17px] text-label dark:text-label-dark"
                    />
                  </View>
                </Group>
                {formError ? (
                  <Text className="px-5 pt-2 text-[13px] text-negative dark:text-negative-dark">
                    {formError}
                  </Text>
                ) : null}
                <View className="mx-4 mt-3 flex-row gap-2">
                  <Button
                    className="flex-1"
                    title="Create"
                    busy={busy}
                    disabled={!newName.trim()}
                    onPress={createTag}
                  />
                  <Button
                    className="flex-1"
                    title="Cancel"
                    variant="secondary"
                    onPress={() => {
                      setAdding(false);
                      setNewName('');
                      setFormError(null);
                    }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon={TagsIcon}
            title={q ? 'No matching tags' : 'No tags yet'}
            message={
              q
                ? 'Try a different word.'
                : 'Tags group spending across categories, like a trip or a project.'
            }
            actionLabel={q || adding ? undefined : 'New tag'}
            onAction={() => setAdding(true)}
          />
        }
        renderItem={({ item, index }) => (
          <View
            className={`mx-4 overflow-hidden bg-surface dark:bg-surface-dark ${
              index === 0 ? 'rounded-t-xl' : ''
            } ${index === last ? 'rounded-b-xl' : ''}`}
          >
            <Row
              first={index === 0}
              title={item.name}
              subtitle={
                item.count > 0
                  ? `${item.count} ${
                      item.count === 1 ? 'entry' : 'entries'
                    } · this month ${show(rsWhole(item.thisMonth))}`
                  : 'No entries yet'
              }
              value={item.count > 0 ? show(rsWhole(item.total)) : undefined}
              chevron
              onPress={() =>
                navigation.navigate('TagDetail', {
                  id: item.id,
                  name: item.name,
                })
              }
            />
          </View>
        )}
      />
    </View>
  );
}
