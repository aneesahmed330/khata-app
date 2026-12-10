import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  TextInput,
  ActivityIndicator,
  FlatList,
  RefreshControl,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { Trash2, Wallet } from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import {
  CategoryPicker,
  type CategoryOption,
} from '../components/CategoryPicker';
import { Card } from '../components/ui/Card';
import { Caption } from '../components/ui/Typography';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { apiFetch, ApiError } from '../lib/api';
import { DANGER, placeholder } from '../lib/colors';
import { useAccent } from '../lib/accent';

interface Budget {
  id: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  spent: number;
  remaining: number;
  percentUsed: number;
}

// Ported from expense-tracker/lib/format.ts. PKR uses lakh/crore grouping —
// 1,24,500 not 124,500 — so Intl.NumberFormat can't be trusted here either.
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(',')},${last3}`;
}

function formatPKRWhole(amount: number): string {
  const negative = amount < 0;
  const grouped = groupIndian(String(Math.round(Math.abs(amount))));
  return negative ? `-${grouped}` : grouped;
}

function BudgetCard({
  budget,
  onDelete,
}: {
  budget: Budget;
  onDelete: () => void;
}) {
  const pct = budget.percentUsed;
  const overBudget = pct >= 100;
  // Semantic 3-state health color (fine / getting close / over-budget) —
  // intentionally NOT part of the indigo primary-accent migration, this is
  // conveying a value, not a tappable action.
  const barColorClassName = overBudget
    ? 'bg-red-500'
    : pct >= 70
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  return (
    <Card className="p-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text
          className="min-w-0 flex-1 text-sm font-medium text-neutral-900 dark:text-neutral-50"
          numberOfLines={1}
        >
          {budget.categoryName}
        </Text>
        <AnimatedPressable
          onPress={onDelete}
          accessibilityLabel={`Delete ${budget.categoryName} budget`}
          className="p-1 active:opacity-70"
        >
          <Trash2 size={15} strokeWidth={1.75} color={DANGER} />
        </AnimatedPressable>
      </View>
      <Text className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
        {formatPKRWhole(budget.spent)} / {formatPKRWhole(budget.amount)}
      </Text>
      <View className="mt-2.5 h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-zinc-800">
        <View
          className={`h-full rounded-full ${barColorClassName}`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </View>
      {overBudget ? (
        <Text className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">
          Over budget
        </Text>
      ) : null}
    </Card>
  );
}

function AddBudgetForm({
  categories,
  budgetedCategoryIds,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  categories: CategoryOption[];
  budgetedCategoryIds: string[];
  busy: boolean;
  error: string | null;
  onSubmit: (categoryId: string, amount: string) => void;
  onCancel: () => void;
}) {
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color } = useAccent();

  // Budgets are a spending-limit concept — income categories have nothing to
  // cap, so the picker only ever offers expense categories.
  const expenseCategories = categories.filter(c => c.type === 'expense');
  const alreadyBudgetedNames = expenseCategories
    .filter(c => budgetedCategoryIds.includes(c.id))
    .map(c => c.name);

  return (
    <Card className="mb-5 gap-3 p-4">
      <Text className="text-xs text-neutral-500 dark:text-neutral-400">
        Set a monthly limit for a category
      </Text>
      {categoryId ? (
        <AnimatedPressable
          onPress={() => {
            setCategoryId(null);
            setCategoryName(null);
          }}
          className="flex-row items-center gap-1.5 self-start rounded-full border px-3 py-1.5 active:opacity-80"
          style={{ backgroundColor: color, borderColor: color }}
        >
          <Text className="text-xs font-medium text-white">
            {categoryName} ✕
          </Text>
        </AnimatedPressable>
      ) : (
        <>
          <CategoryPicker
            categories={expenseCategories}
            onPick={id => {
              setCategoryId(id);
              setCategoryName(
                expenseCategories.find(c => c.id === id)?.name ?? null,
              );
            }}
          />
          {alreadyBudgetedNames.length > 0 ? (
            <Caption>
              Already budgeted: {alreadyBudgetedNames.join(', ')} — picking one
              again replaces its limit.
            </Caption>
          ) : null}
        </>
      )}
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="Monthly limit (PKR)"
        placeholderTextColor={placeholder(isDark)}
        className="rounded-lg border border-neutral-200 bg-white px-3.5 py-3 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-neutral-50"
      />
      {error ? (
        <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text>
      ) : null}
      <View className="flex-row gap-2">
        <AnimatedPressable
          onPress={() => categoryId && onSubmit(categoryId, amount)}
          disabled={busy || !categoryId || !amount}
          className="flex-1 items-center rounded-lg py-3 active:opacity-80 disabled:opacity-40"
          style={{ backgroundColor: color }}
        >
          {busy ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text className="text-sm font-semibold text-white">
              Save budget
            </Text>
          )}
        </AnimatedPressable>
        <AnimatedPressable
          onPress={onCancel}
          className="items-center rounded-lg border border-neutral-200 px-4 py-3 active:opacity-80 dark:border-zinc-800"
        >
          <Text className="text-sm text-neutral-500 dark:text-neutral-400">
            Cancel
          </Text>
        </AnimatedPressable>
      </View>
    </Card>
  );
}

export function BudgetsScreen() {
  const [budgets, setBudgets] = useState<Budget[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { color } = useAccent();

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ budgets: Budget[] }>('/api/budgets');
      setBudgets(result.budgets);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Categories load silently in the background for the add-budget form — a
  // failure here shouldn't block viewing budgets that already exist.
  useEffect(() => {
    (async () => {
      try {
        const ctx = await apiFetch<{ categories: CategoryOption[] }>(
          '/api/nl/context',
        );
        setCategories(ctx.categories);
      } catch {
        // form just shows an empty picker; not worth a second error banner
      }
    })();
  }, []);

  async function submitBudget(categoryId: string, amount: string) {
    setFormBusy(true);
    setFormError(null);
    try {
      await apiFetch<{ ok: true }>('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({ categoryId, amount }),
      });
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Couldn't save that.",
      );
    } finally {
      setFormBusy(false);
    }
  }

  async function deleteBudget(id: string) {
    try {
      await apiFetch<{ ok: true }>(`/api/budgets/${id}`, { method: 'DELETE' });
      await load();
    } catch {
      // best effort — list stays as-is, user can just retry the delete
    }
  }

  if (loading) {
    return (
      <View className="flex-1 bg-white pt-4 dark:bg-zinc-950">
        <SkeletonList />
      </View>
    );
  }

  if (error || !budgets) {
    return (
      <View className="flex-1 items-center justify-center bg-white px-6 dark:bg-zinc-950">
        <Text className="mb-4 text-center text-neutral-500 dark:text-neutral-400">
          {error ?? "Couldn't reach the server."}
        </Text>
        <AnimatedPressable
          onPress={() => load()}
          className="rounded-xl px-6 py-3 active:opacity-80"
          style={{ backgroundColor: color }}
        >
          <Text className="text-sm font-semibold text-white">Retry</Text>
        </AnimatedPressable>
      </View>
    );
  }

  return (
    <FlatList
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{
        paddingTop: 16,
        paddingHorizontal: 24,
        paddingBottom: 32,
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />
      }
      data={budgets}
      keyExtractor={item => item.id}
      ListHeaderComponent={
        <View className="mb-5">
          <AnimatedPressable
            onPress={() => {
              setFormError(null);
              setShowForm(s => !s);
            }}
            className="mb-4 items-center rounded-xl py-3 active:opacity-80"
            style={{ backgroundColor: color }}
          >
            <Text className="text-sm font-semibold text-white">
              {showForm ? 'Cancel' : '+ Add budget'}
            </Text>
          </AnimatedPressable>
          {showForm ? (
            <AddBudgetForm
              categories={categories}
              budgetedCategoryIds={budgets.map(b => b.categoryId)}
              busy={formBusy}
              error={formError}
              onSubmit={submitBudget}
              onCancel={() => {
                setShowForm(false);
                setFormError(null);
              }}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        showForm ? null : (
          <EmptyState
            icon={Wallet}
            title="No budgets yet"
            message="Add one to start tracking spending limits."
            actionLabel="Add budget"
            onAction={() => setShowForm(true)}
          />
        )
      }
      ItemSeparatorComponent={() => <View className="h-2" />}
      renderItem={({ item, index }) => (
        <AnimatedListItem index={index}>
          <BudgetCard budget={item} onDelete={() => deleteBudget(item.id)} />
        </AnimatedListItem>
      )}
    />
  );
}
