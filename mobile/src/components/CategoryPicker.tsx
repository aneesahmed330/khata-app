import React, { useMemo, useState } from 'react';
import { View, FlatList } from 'react-native';
import { TextInput } from './ui/AppTextInput';
import { AppText as Text } from './ui/AppText';
import { Search } from 'lucide-react-native';
import { AnimatedPressable } from './AnimatedPressable';
import { CategoryIcon, Row } from './ui/Kit';
import { PLACEHOLDER } from '../lib/colors';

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

/** Neutral chip for use inside a white group, where Kit's Chip (white) would vanish. */
export function FillChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <AnimatedPressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      className="h-9 justify-center rounded-full bg-fill px-4 dark:bg-fill-dark"
    >
      <Text className="text-[15px] font-medium text-label dark:text-label-dark">{label}</Text>
    </AnimatedPressable>
  );
}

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
    <View className="overflow-hidden rounded-xl bg-surface dark:bg-surface-dark">
      <View className="px-3 pb-2 pt-3">
        <View className="h-9 flex-row items-center gap-2 rounded-[10px] bg-fill px-3 dark:bg-fill-dark">
          <Search size={16} color={PLACEHOLDER} strokeWidth={1.75} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search categories"
            placeholderTextColor={PLACEHOLDER}
            autoCapitalize="none"
            className="flex-1 py-0 text-[17px] text-label dark:text-label-dark"
          />
        </View>
      </View>

      {suggested.length > 0 && !query ? (
        <View className="px-3 pb-3">
          <Text className="mb-2 text-[13px] font-medium text-secondary dark:text-secondary-dark">
            Most used
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {suggested.map(c => (
              <FillChip key={c.id} label={c.name} onPress={() => onPick(c.id)} />
            ))}
          </View>
        </View>
      ) : null}

      <FlatList
        data={rows}
        keyExtractor={item => item.id}
        style={{ maxHeight: 280 }}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text className="px-4 py-6 text-center text-[15px] text-secondary dark:text-secondary-dark">
            {query ? `Nothing matches "${query}"` : 'No categories yet'}
          </Text>
        }
        renderItem={({ item, index }) => (
          <Row
            first={index === 0}
            onPress={() => onPick(item.id)}
            left={<CategoryIcon name={`${item.name} ${item.parentName ?? ''}`} size={28} />}
            title={item.name}
            value={item.parentName ? (
              <Text className="text-[15px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
                {item.parentName}
              </Text>
            ) : undefined}
          />
        )}
      />
    </View>
  );
}
