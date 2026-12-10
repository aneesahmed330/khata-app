import React, {
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { CircleX, Plus, Search, Tags } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { TextInput } from '../components/ui/AppTextInput';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { apiFetch, ApiError } from '../lib/api';
import { PLACEHOLDER, tint } from '../lib/colors';
import { useAppearance } from '../lib/appearance';
import {
  Button,
  CategoryIcon,
  Group,
  Row,
  Segmented,
  useIsDark,
} from '../components/ui/Kit';

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  parentId: string | null;
  icon: string | null;
  color: string | null;
  entries: number;
}

const TYPE_OPTIONS: Array<{ value: CategoryType; label: string }> = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function CategoriesScreen({ navigation }: { navigation: any }) {
  const isDark = useIsDark();
  // Subscribes to appearance changes so custom icons re-render after edits.
  useAppearance();
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [type, setType] = useState<CategoryType>('expense');
  const [query, setQuery] = useState('');

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <AnimatedPressable
          onPress={() => navigation.navigate('CategoryEdit', { type })}
          hitSlop={10}
          accessibilityLabel="Add category"
        >
          <Plus size={24} color={tint(isDark)} strokeWidth={2.2} />
        </AnimatedPressable>
      ),
    });
  }, [navigation, isDark, type]);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const res = await apiFetch<{ categories: Category[] }>('/api/categories');
      setCategories(res.categories);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const groups = useMemo(() => {
    const ofType = (categories ?? []).filter(c => c.type === type);
    const q = query.trim().toLowerCase();
    const hit = (c: Category) => !q || c.name.toLowerCase().includes(q);
    return ofType
      .filter(c => !c.parentId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(parent => {
        const children = ofType
          .filter(c => c.parentId === parent.id)
          .sort((a, b) => a.name.localeCompare(b.name));
        return {
          parent,
          total: children.length,
          children: hit(parent) ? children : children.filter(hit),
          visible: hit(parent) || children.some(hit),
        };
      })
      .filter(g => g.visible);
  }, [categories, type, query]);

  if (!categories && !error) {
    return (
      <View className="flex-1 bg-grouped pt-4 dark:bg-grouped-dark">
        <Group>
          <SkeletonList rows={6} />
        </Group>
      </View>
    );
  }

  if (!categories) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped px-8 dark:bg-grouped-dark">
        <Text className="mb-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
          {error}
        </Text>
        <Button title="Retry" onPress={() => load()} className="w-40" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
    >
      <View className="mx-4 mt-2 h-9 flex-row items-center gap-1.5 rounded-[10px] bg-[#E3E3E8] px-2 dark:bg-[#1C1C1E]">
        <Search size={16} strokeWidth={2} color={PLACEHOLDER} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={PLACEHOLDER}
          returnKeyType="search"
          autoCorrect={false}
          className="min-w-0 flex-1 py-0 text-[17px] text-label dark:text-label-dark"
        />
        {query ? (
          <AnimatedPressable
            onPress={() => setQuery('')}
            accessibilityLabel="Clear search"
            hitSlop={10}
          >
            <CircleX size={17} strokeWidth={2} color={PLACEHOLDER} />
          </AnimatedPressable>
        ) : null}
      </View>

      <Segmented
        className="mx-4 mt-3"
        options={TYPE_OPTIONS}
        value={type}
        onChange={setType}
      />

      {error ? (
        <Text className="px-5 pt-3 text-[13px] text-negative dark:text-negative-dark">
          {error}
        </Text>
      ) : null}

      {groups.length === 0 ? (
        query ? (
          <EmptyState
            icon={Search}
            title="No matches"
            message={`Nothing called "${query.trim()}".`}
          />
        ) : (
          <EmptyState
            icon={Tags}
            title={`No ${type} categories`}
            message="Categories group your entries for budgets and insights."
            actionLabel="Add category"
            onAction={() => navigation.navigate('CategoryEdit', { type })}
          />
        )
      ) : (
        groups.map(({ parent, total, children }) => (
          <View key={parent.id} className="mt-5">
            <Group>
              <Row
                first
                left={<CategoryIcon name={parent.name} />}
                title={
                  <Text
                    className="text-[17px] font-semibold text-label dark:text-label-dark"
                    numberOfLines={1}
                  >
                    {parent.name}
                  </Text>
                }
                subtitle={`${plural(
                  total,
                  'subcategory',
                  'subcategories',
                )} · ${plural(parent.entries, 'entry', 'entries')}`}
                chevron
                onPress={() =>
                  navigation.navigate('CategoryEdit', { id: parent.id })
                }
              />
              {children.map(child => (
                <View key={child.id} className="pl-9">
                  <Row
                    minHeight={52}
                    left={<CategoryIcon name={child.name} size={26} />}
                    title={child.name}
                    subtitle={plural(child.entries, 'entry', 'entries')}
                    chevron
                    onPress={() =>
                      navigation.navigate('CategoryEdit', { id: child.id })
                    }
                  />
                </View>
              ))}
            </Group>
            <AnimatedPressable
              onPress={() =>
                navigation.navigate('CategoryEdit', {
                  type,
                  parentId: parent.id,
                })
              }
              hitSlop={6}
              className="self-start px-5 pt-2"
            >
              <Text className="text-[15px]" style={{ color: tint(isDark) }}>
                + Add subcategory
              </Text>
            </AnimatedPressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}
