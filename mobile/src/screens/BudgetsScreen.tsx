import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import { View, FlatList, RefreshControl } from 'react-native';
import { Plus, Trash2, Wallet } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import {
  CategoryPicker,
  type CategoryOption,
} from '../components/CategoryPicker';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Toast, type ToastState } from '../components/ui/Toast';
import { apiFetch, ApiError } from '../lib/api';
import { rsWhole, useHideAmounts } from '../lib/money';
import { negative, secondary, tint, warning } from '../lib/colors';
import {
  Button,
  CategoryIcon,
  Group,
  GroupFooter,
  GroupLabel,
  ProgressBar,
  Row,
  useIsDark,
} from '../components/ui/Kit';
import { FieldRow, InlineError } from './LoanDetailScreen';

interface Budget {
  id: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  spent: number;
  remaining: number;
  percentUsed: number;
}

function BudgetRow({
  budget,
  first,
  last,
  onDelete,
}: {
  budget: Budget;
  first: boolean;
  last: boolean;
  onDelete: () => void;
}) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const pct = budget.percentUsed;
  const over = pct >= 100;
  const barColor = over
    ? negative(isDark)
    : pct >= 80
    ? warning(isDark)
    : tint(isDark);
  const statusClass = over
    ? 'text-negative dark:text-negative-dark'
    : pct >= 80
    ? 'text-warn dark:text-warn-dark'
    : 'text-secondary dark:text-secondary-dark';

  return (
    <View
      className={`mx-4 overflow-hidden bg-surface dark:bg-surface-dark ${
        first ? 'rounded-t-xl' : ''
      } ${last ? 'rounded-b-xl' : ''}`}
    >
      <Row
        first={first}
        minHeight={76}
        left={<CategoryIcon name={budget.categoryName} />}
        title={
          <View className="gap-1.5">
            <View className="flex-row items-baseline justify-between gap-2">
              <Text
                className="min-w-0 flex-1 text-[17px] text-label dark:text-label-dark"
                numberOfLines={1}
              >
                {budget.categoryName}
              </Text>
              <Text className={`text-[15px] tabular-nums ${statusClass}`}>
                {over
                  ? `Over by ${show(rsWhole(budget.spent - budget.amount))}`
                  : `${show(rsWhole(budget.remaining))} left`}
              </Text>
            </View>
            <ProgressBar pct={pct} color={barColor} />
            <Text className="text-[13px] tabular-nums text-secondary dark:text-secondary-dark">
              {show(rsWhole(budget.spent))} of {show(rsWhole(budget.amount))}
            </Text>
          </View>
        }
        right={
          <AnimatedPressable
            onPress={onDelete}
            hitSlop={10}
            accessibilityLabel={`Delete ${budget.categoryName} budget`}
            className="ml-1 p-1"
          >
            <Trash2 size={18} strokeWidth={1.9} color={secondary(isDark)} />
          </AnimatedPressable>
        }
      />
    </View>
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
  const [amount, setAmount] = useState('');

  // Budgets cap spending — income categories have nothing to cap.
  const expenseCategories = categories.filter(c => c.type === 'expense');
  const picked = expenseCategories.find(c => c.id === categoryId);
  const alreadyBudgetedNames = expenseCategories
    .filter(c => budgetedCategoryIds.includes(c.id))
    .map(c => c.name);

  return (
    <View className="mb-2">
      <GroupLabel>New budget</GroupLabel>
      <Group>
        {picked ? (
          <Row
            first
            minHeight={50}
            left={<CategoryIcon name={picked.name} />}
            title={picked.name}
            value="Change"
            valueClassName="text-tint dark:text-tint-dark"
            onPress={() => setCategoryId(null)}
          />
        ) : (
          <View className="p-3">
            <CategoryPicker
              categories={expenseCategories}
              onPick={setCategoryId}
            />
          </View>
        )}
        <FieldRow
          label="Monthly limit"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="Rs 0"
        />
      </Group>
      {error ? (
        <InlineError>{error}</InlineError>
      ) : !picked && alreadyBudgetedNames.length > 0 ? (
        <GroupFooter>
          Already budgeted: {alreadyBudgetedNames.join(', ')}. Picking one again
          replaces its limit.
        </GroupFooter>
      ) : null}
      <View className="mx-4 mt-4 flex-row gap-2">
        <Button
          className="flex-1"
          title="Save budget"
          busy={busy}
          disabled={!categoryId || !amount}
          onPress={() => categoryId && onSubmit(categoryId, amount)}
        />
        <Button
          className="flex-1"
          title="Cancel"
          variant="secondary"
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

export function BudgetsScreen({ navigation }: { navigation: any }) {
  const isDark = useIsDark();
  const [budgets, setBudgets] = useState<Budget[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Budget | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const hideToast = useCallback(() => setToast(null), []);

  const openForm = useCallback(() => {
    setFormError(null);
    setShowForm(true);
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <AnimatedPressable
          onPress={openForm}
          hitSlop={10}
          accessibilityLabel="Add budget"
        >
          <Plus size={24} color={tint(isDark)} strokeWidth={2.2} />
        </AnimatedPressable>
      ),
    });
  }, [navigation, isDark, openForm]);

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

  // Categories only feed the add form; a failure shouldn't block the list.
  useEffect(() => {
    apiFetch<{ categories: CategoryOption[] }>('/api/nl/context')
      .then(ctx => setCategories(ctx.categories))
      .catch(() => {});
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
      await load(true);
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Couldn't save that.",
      );
    } finally {
      setFormBusy(false);
    }
  }

  async function confirmDelete() {
    const target = pendingDelete;
    setConfirmOpen(false);
    if (!target) return;
    try {
      await apiFetch<{ ok: true }>(`/api/budgets/${target.id}`, {
        method: 'DELETE',
      });
      await load(true);
    } catch (err) {
      setToast({
        tone: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : `Couldn't delete the ${target.categoryName} budget.`,
      });
    }
  }

  if (loading) {
    return (
      <View className="flex-1 bg-grouped pt-4 dark:bg-grouped-dark">
        <Group>
          <SkeletonList rows={4} />
        </Group>
      </View>
    );
  }

  if (error || !budgets) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped px-8 dark:bg-grouped-dark">
        <Text className="mb-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
          {error ?? "Couldn't reach the server."}
        </Text>
        <Button title="Retry" onPress={() => load()} className="w-40" />
      </View>
    );
  }

  const lastIndex = budgets.length - 1;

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
        data={budgets}
        keyExtractor={item => item.id}
        ListHeaderComponent={
          <View className="mb-4">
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
            {budgets.length > 0 ? <GroupLabel>This month</GroupLabel> : null}
          </View>
        }
        ListEmptyComponent={
          showForm ? null : (
            <EmptyState
              icon={Wallet}
              title="No budgets yet"
              message="Add one to start tracking spending limits."
              actionLabel="Add budget"
              onAction={openForm}
            />
          )
        }
        renderItem={({ item, index }) => (
          <AnimatedListItem index={index}>
            <BudgetRow
              budget={item}
              first={index === 0}
              last={index === lastIndex}
              onDelete={() => {
                setPendingDelete(item);
                setConfirmOpen(true);
              }}
            />
          </AnimatedListItem>
        )}
      />
      <ConfirmDialog
        visible={confirmOpen}
        title={`Delete the ${pendingDelete?.categoryName ?? ''} budget?`}
        message="Spending in this category stays as-is; only the monthly limit goes."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
      <Toast toast={toast} onHide={hideToast} />
    </View>
  );
}
