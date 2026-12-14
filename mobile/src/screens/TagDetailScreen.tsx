import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Tag } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { TextInput } from '../components/ui/AppTextInput';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { apiFetch, ApiError, peekCache } from '../lib/api';
import { friendlyDate, rsWhole, useHideAmounts } from '../lib/money';
import { PLACEHOLDER, fill, tint } from '../lib/colors';
import {
  Button,
  CategoryIcon,
  DoubleRule,
  Group,
  GroupLabel,
  ProgressBar,
  Row,
  SectionHeader,
  useIsDark,
} from '../components/ui/Kit';

interface TagDetail {
  id: string;
  name: string;
  total: number;
  count: number;
  thisMonth: number;
  perActiveMonth: number;
  months: { key: string; label: string; value: number }[];
  categories: { name: string; value: number }[];
  recent: {
    id: string;
    item: string | null;
    amount: number;
    date: string;
    category: string | null;
  }[];
}

const BAR_H = 90;

function MonthBars({ months }: { months: TagDetail['months'] }) {
  const isDark = useIsDark();
  const max = Math.max(...months.map(m => m.value), 1);
  return (
    <View
      className="flex-row items-end gap-1 px-5"
      style={{ height: BAR_H + 20 }}
    >
      {months.map((m, i) => (
        <View key={m.key} className="flex-1 items-center justify-end">
          <View
            style={{
              width: '100%',
              height: Math.max((m.value / max) * BAR_H, m.value > 0 ? 2 : 1),
              borderTopLeftRadius: 3,
              borderTopRightRadius: 3,
              backgroundColor:
                i === months.length - 1 ? tint(isDark) : fill(isDark),
            }}
          />
          <Text
            className="mt-1 text-[11px] text-secondary dark:text-secondary-dark"
            numberOfLines={1}
          >
            {m.label.slice(0, 1)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <View>
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">
        {title}
      </Text>
      <Text className="text-[17px] tabular-nums text-label dark:text-label-dark">
        {value}
      </Text>
    </View>
  );
}

export function TagDetailScreen({
  navigation,
  route,
}: {
  navigation: any;
  route: any;
}) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const id: string = route.params.id;
  const path = `/api/tags/${id}`;
  const [data, setData] = useState<TagDetail | null>(() =>
    peekCache<TagDetail>(path),
  );
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mergeInto, setMergeInto] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        setData(await apiFetch<TagDetail>(path));
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        setRefreshing(false);
      }
    },
    [path],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function rename(merge: boolean, target: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch<{ ok: boolean; mergedInto?: string }>(path, {
        method: 'POST',
        body: JSON.stringify(
          merge ? { name: target, merge: true } : { name: target },
        ),
      });
      setRenaming(false);
      setMergeInto(null);
      if (merge) {
        navigation.goBack();
        return;
      }
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && !merge) {
        setMergeInto(target);
      } else {
        setError(
          err instanceof ApiError ? err.message : "Couldn't rename that tag.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setDeleteOpen(false);
    try {
      await apiFetch<{ ok: boolean }>(path, {
        method: 'POST',
        body: JSON.stringify({ action: 'delete' }),
      });
      navigation.goBack();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't delete that tag.",
      );
    }
  }

  if (!data) {
    return failed ? (
      <View className="flex-1 justify-center bg-grouped dark:bg-grouped-dark">
        <EmptyState
          icon={Tag}
          title="Tag isn't available"
          message="Couldn't load it right now."
          actionLabel="Retry"
          onAction={() => load()}
        />
      </View>
    ) : (
      <View className="flex-1 gap-4 bg-grouped p-5 dark:bg-grouped-dark">
        <Skeleton height={44} width="60%" />
        <Skeleton height={120} />
      </View>
    );
  }

  const catMax = Math.max(...data.categories.map(c => c.value), 1);

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
    >
      <View className="px-5 pt-4">
        <Text className="text-[13px] text-secondary dark:text-secondary-dark">
          {data.name} · spent in total
        </Text>
        <View className="self-start">
          <Text className="text-[34px] font-semibold tabular-nums text-label dark:text-label-dark">
            {show(rsWhole(data.total))}
          </Text>
          <DoubleRule className="mt-1" />
        </View>
        <View className="mt-4 flex-row gap-8">
          <Stat title="Entries" value={String(data.count)} />
          <Stat title="This month" value={show(rsWhole(data.thisMonth))} />
          <Stat
            title="Per active month"
            value={show(rsWhole(data.perActiveMonth))}
          />
        </View>
      </View>

      <GroupLabel>Last 12 months</GroupLabel>
      <MonthBars months={data.months} />

      {data.categories.length > 0 ? (
        <>
          <GroupLabel>By category</GroupLabel>
          <Group>
            {data.categories.map((c, i) => (
              <Row
                key={c.name}
                first={i === 0}
                left={<CategoryIcon name={c.name} />}
                minHeight={64}
                title={
                  <View className="gap-1.5">
                    <View className="flex-row items-baseline justify-between gap-3">
                      <Text
                        className="min-w-0 flex-1 text-[17px] text-label dark:text-label-dark"
                        numberOfLines={1}
                      >
                        {c.name}
                      </Text>
                      <Text className="text-[15px] tabular-nums text-label dark:text-label-dark">
                        {show(rsWhole(c.value))}
                      </Text>
                    </View>
                    <ProgressBar
                      pct={(c.value / catMax) * 100}
                      color={tint(isDark)}
                    />
                  </View>
                }
              />
            ))}
          </Group>
        </>
      ) : null}

      {data.recent.length > 0 ? (
        <>
          <SectionHeader title="Entries" />
          <Group>
            {data.recent.map((t, i) => (
              <Row
                key={t.id}
                first={i === 0}
                left={<CategoryIcon name={t.category ?? undefined} />}
                title={t.item || t.category || 'Expense'}
                subtitle={[t.item ? t.category : null, friendlyDate(t.date)]
                  .filter(Boolean)
                  .join(' · ')}
                value={show(rsWhole(t.amount))}
                chevron
                onPress={() =>
                  navigation.navigate('HistoryTab', {
                    screen: 'TxnDetail',
                    params: { id: t.id },
                    initial: false,
                  })
                }
              />
            ))}
          </Group>
        </>
      ) : null}

      <GroupLabel>Manage</GroupLabel>
      {renaming ? (
        <View>
          <Group>
            <View className="px-4 py-3">
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Tag name"
                placeholderTextColor={PLACEHOLDER}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() =>
                  name.trim() && rename(false, name.trim())
                }
                className="py-0 text-[17px] text-label dark:text-label-dark"
              />
            </View>
          </Group>
          {error ? (
            <Text className="px-5 pt-2 text-[13px] text-negative dark:text-negative-dark">
              {error}
            </Text>
          ) : null}
          <View className="mx-4 mt-3 flex-row gap-2">
            <Button
              className="flex-1"
              title="Save"
              busy={busy}
              disabled={!name.trim() || name.trim() === data.name}
              onPress={() => rename(false, name.trim())}
            />
            <Button
              className="flex-1"
              title="Cancel"
              variant="secondary"
              onPress={() => {
                setRenaming(false);
                setError(null);
              }}
            />
          </View>
        </View>
      ) : (
        <View>
          <Group>
            <Row
              first
              title="Rename"
              chevron
              onPress={() => {
                setName(data.name);
                setError(null);
                setRenaming(true);
              }}
            />
            <Row
              title={
                <Text className="text-[17px] text-negative dark:text-negative-dark">
                  Delete tag
                </Text>
              }
              onPress={() => setDeleteOpen(true)}
            />
          </Group>
          {error ? (
            <Text className="px-5 pt-2 text-[13px] text-negative dark:text-negative-dark">
              {error}
            </Text>
          ) : null}
        </View>
      )}

      <ConfirmDialog
        visible={deleteOpen}
        title={`Delete "${data.name}"?`}
        message="It's removed from every entry. The entries themselves stay."
        confirmLabel="Delete"
        destructive
        onConfirm={remove}
        onCancel={() => setDeleteOpen(false)}
      />
      <ConfirmDialog
        visible={mergeInto !== null}
        title={`"${mergeInto ?? ''}" already exists`}
        message={`Merge "${data.name}" into it? Its entries move over and this tag is removed.`}
        confirmLabel="Merge"
        onConfirm={() => mergeInto && rename(true, mergeInto)}
        onCancel={() => setMergeInto(null)}
      />
    </ScrollView>
  );
}
