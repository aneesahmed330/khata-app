import React, { useMemo, useState } from 'react';
import { View, TextInput, FlatList } from 'react-native';
import { AppText as Text } from './ui/AppText';
import { AnimatedPressable } from './AnimatedPressable';
import { useColorScheme } from 'nativewind';

// RN port of expense-tracker/components/CategoryPicker.tsx, simplified per
// plan: most-used chips + search + a flat list (grouped by root when idle).
// The collapsible tree-with-chevrons is skipped for v1.
export interface CategoryOption {
  id: string;
  name: string;
  type: 'expense' | 'income';
  /** Absent for a root. */
  parentName?: string;
  /** Commit count — how often this one actually gets used. */
  usageCount?: number;
}

/** How many "most used" shortcuts sit above the list — small on purpose, see
 *  web original's comment: a 10-chip row is just the flat list with extra steps. */
const SUGGESTED_COUNT = 4;

function normalize(s: string): string {
  return s.trim().toLowerCase();
}

export function CategoryPicker({
  categories,
  onPick,
}: {
  categories: CategoryOption[];
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const suggested = useMemo(
    () =>
      categories
        .filter(c => (c.usageCount ?? 0) > 0)
        .sort((a, b) => (b.usageCount ?? 0) - (a.usageCount ?? 0))
        .slice(0, SUGGESTED_COUNT),
    [categories],
  );

  // A leaf matches on its own name or its parent's, so "transport" lists
  // every Transport child even though none of them contain that word. When
  // idle (no query), group roots-then-children instead of the web's
  // collapsible tree — a flat alphabetical-by-root list is enough for v1.
  const rows = useMemo(() => {
    const q = normalize(query);
    if (!q) {
      return [...categories].sort((a, b) => {
        const rootA = a.parentName ?? a.name;
        const rootB = b.parentName ?? b.name;
        if (rootA !== rootB) return rootA.localeCompare(rootB);
        if (!a.parentName && b.parentName) return -1;
        if (a.parentName && !b.parentName) return 1;
        return a.name.localeCompare(b.name);
      });
    }
    return categories.filter(
      c =>
        normalize(c.name).includes(q) ||
        (c.parentName ? normalize(c.parentName).includes(q) : false),
    );
  }, [categories, query]);

  return (
    <View className="rounded-xl border border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900">
      {suggested.length > 0 && !query ? (
        <View className="border-b border-neutral-200 p-3 dark:border-zinc-800">
          <Text className="mb-2 text-[13px] uppercase text-neutral-400 dark:text-neutral-500">
            Most used
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {suggested.map(c => (
              <AnimatedPressable
                key={c.id}
                onPress={() => onPick(c.id)}
                className="rounded-full border border-neutral-200 bg-white px-3 py-1.5 active:opacity-80 dark:border-zinc-700 dark:bg-zinc-800"
              >
                <Text className="text-[15px] text-neutral-800 dark:text-neutral-200">
                  {c.name}
                  {c.parentName ? (
                    <Text className="text-neutral-400 dark:text-neutral-500">
                      {' '}
                      · {c.parentName}
                    </Text>
                  ) : null}
                </Text>
              </AnimatedPressable>
            ))}
          </View>
        </View>
      ) : null}

      <View className="flex-row items-center border-b border-neutral-200 px-3 py-2.5 dark:border-zinc-800">
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search categories…"
          placeholderTextColor={isDark ? '#71717a' : '#a3a3a3'}
          autoCapitalize="none"
          className="flex-1 text-[15px] text-neutral-900 dark:text-neutral-50"
        />
      </View>

      <FlatList
        data={rows}
        keyExtractor={item => item.id}
        style={{ maxHeight: 280 }}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text className="px-3 py-6 text-center text-[15px] text-neutral-400 dark:text-neutral-500">
            {query ? `Nothing matches "${query}".` : 'No categories yet.'}
          </Text>
        }
        renderItem={({ item }) => (
          <AnimatedPressable
            onPress={() => onPick(item.id)}
            className="flex-row items-center gap-2 border-b border-neutral-100 px-3 py-2.5 active:bg-neutral-100 dark:border-zinc-800 dark:active:bg-zinc-800"
          >
            <Text
              className="min-w-0 flex-1 text-[15px] text-neutral-900 dark:text-neutral-50"
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.parentName ? (
              <Text className="shrink-0 text-[15px] text-neutral-400 dark:text-neutral-500">
                {item.parentName}
              </Text>
            ) : null}
          </AnimatedPressable>
        )}
      />
    </View>
  );
}
