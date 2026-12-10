import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  TextInput,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { TagPicker, type TagOption } from '../components/TagPicker';
import { SearchablePicker } from '../components/ui/SearchablePicker';
import { SkeletonCard } from '../components/ui/Skeleton';
import { DangerAction } from '../components/ui/DangerAction';
import { apiFetch, ApiError } from '../lib/api';
import { useAccent } from '../lib/accent';

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

type TxnType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'loan_given'
  | 'loan_taken'
  | 'repayment_in'
  | 'repayment_out'
  | 'adjustment'
  | 'investment_buy'
  | 'investment_sell'
  | 'dividend';

interface TxnDetail {
  id: string;
  type: TxnType;
  amount: number;
  item: string;
  note: string;
  date: string;
  accountId: string;
  accountName?: string;
  toAccountName?: string;
  personName?: string;
  holdingName?: string;
  quantityDelta?: number;
  categoryId: string;
  categoryName?: string;
  tagIds: string[];
  tagNames: string[];
  rawText: string;
  source: string;
  financialsLocked: boolean;
}

interface Account {
  id: string;
  name: string;
}

interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  parentName?: string;
  usageCount: number;
}

interface ContextData {
  accounts: Account[];
  categories: Category[];
}

// Each type has its own idea of "what's editable here" — an expense's item/
// category/account are all real fields the user can correct; a transfer or
// loan's amount/account are structurally immutable (lib/ledger.ts's
// updateTransaction refuses those edits outright, balance math depends on
// them), so showing them as editable inputs was always a lie. This screen
// used to render ONE fixed field set for every type; now it renders only
// what that type actually lets you touch, plus read-only context (person,
// to-account, holding) that used to be invisible entirely.
type Kind = 'ledger' | 'transfer' | 'loan' | 'investment' | 'adjustment';

function kindOf(type: TxnType): Kind {
  if (type === 'expense' || type === 'income') return 'ledger';
  if (type === 'transfer') return 'transfer';
  if (
    type === 'loan_given' ||
    type === 'loan_taken' ||
    type === 'repayment_in' ||
    type === 'repayment_out'
  ) {
    return 'loan';
  }
  if (
    type === 'investment_buy' ||
    type === 'investment_sell' ||
    type === 'dividend'
  ) {
    return 'investment';
  }
  return 'adjustment';
}

const TYPE_LABEL: Record<TxnType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  loan_given: 'Loan given',
  loan_taken: 'Loan taken',
  repayment_in: 'Repayment received',
  repayment_out: 'Repayment made',
  adjustment: 'Balance adjustment',
  investment_buy: 'Investment buy',
  investment_sell: 'Investment sell',
  dividend: 'Dividend',
};

function categoryLabel(category: Category): string {
  return category.parentName
    ? `${category.parentName} › ${category.name}`
    : category.name;
}

/** The most identifying field for this transaction's type — a person for a
 *  loan/repayment, a holding for an investment, "Transfer" for a transfer,
 *  otherwise whatever the entry was logged as. */
function detailTitle(txn: TxnDetail): string {
  if (txn.type === 'transfer') return 'Transfer';
  return txn.personName || txn.holdingName || txn.item || TYPE_LABEL[txn.type];
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
      {children}
    </Text>
  );
}

/** A field this type structurally can't change here — shown as plain text,
 *  not a greyed-out input, so it doesn't look like a disabled control the
 *  user might expect to eventually unlock. */
function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-4">
      <FieldLabel>{label}</FieldLabel>
      <Text className="text-base text-neutral-900 dark:text-neutral-50">
        {value}
      </Text>
    </View>
  );
}

export function TxnDetailScreen({ route, navigation }: any) {
  const id: string = route.params.id;
  const { color } = useAccent();

  const [detail, setDetail] = useState<TxnDetail | null>(null);
  const [context, setContext] = useState<ContextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [picker, setPicker] = useState<'account' | 'category' | null>(null);

  const [amount, setAmount] = useState('');
  const [item, setItem] = useState('');
  const [note, setNote] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tags, setTags] = useState<TagOption[]>([]);
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [txn, ctx] = await Promise.all([
        apiFetch<TxnDetail>(`/api/transactions/${id}`),
        apiFetch<ContextData>('/api/nl/context'),
      ]);
      setDetail(txn);
      setContext(ctx);
      setAmount(String(txn.amount));
      setItem(txn.item);
      setNote(txn.note);
      setAccountId(txn.accountId);
      setCategoryId(txn.categoryId);
      setDate(new Date(`${txn.date}T00:00:00`));
      setTags(
        txn.tagIds.map((tid, i) => ({ id: tid, name: txn.tagNames[i] ?? '' })),
      );
      navigation.setOptions?.({ title: detailTitle(txn) });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setLoading(false);
    }
  }, [id, navigation]);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    if (!detail) return;
    setSaving(true);
    setSaveError(null);
    try {
      await apiFetch(`/api/transactions/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          amount,
          item,
          note,
          date: isoDay(date),
          account_id: accountId,
          category_id: categoryId,
          tagIds: tags.map(t => t.id),
        }),
      });
      navigation.goBack();
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      'Delete this entry?',
      'This also reverses the account balance. The entry stays in the record — it isn’t permanently erased.',
      [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ],
    );
  }

  async function doDelete() {
    setDeleting(true);
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      navigation.goBack();
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <View className="flex-1 bg-white p-6 dark:bg-zinc-950">
        <SkeletonCard height={200} />
      </View>
    );
  }

  if (error || !detail || !context) {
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

  const selectedAccount = context.accounts.find(a => a.id === accountId);
  const selectedCategory = context.categories.find(c => c.id === categoryId);
  const kind = kindOf(detail.type);

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text className="mb-4 text-xs uppercase text-neutral-400 dark:text-neutral-500">
        {TYPE_LABEL[detail.type]}
      </Text>

      {kind === 'ledger' ? (
        <>
          <FieldLabel>Amount</FieldLabel>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
          />

          <FieldLabel>What was it</FieldLabel>
          <TextInput
            value={item}
            onChangeText={setItem}
            maxLength={80}
            placeholder="Biryani, Petrol, Flat rent…"
            className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
          />

          <FieldLabel>Category</FieldLabel>
          <AnimatedPressable
            onPress={() => setPicker('category')}
            className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 active:opacity-70 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <Text className="text-base text-neutral-900 dark:text-neutral-50">
              {selectedCategory ? categoryLabel(selectedCategory) : '(none)'}
            </Text>
          </AnimatedPressable>

          <FieldLabel>Account</FieldLabel>
          <AnimatedPressable
            onPress={() => setPicker('account')}
            className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 active:opacity-70 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <Text className="text-base text-neutral-900 dark:text-neutral-50">
              {selectedAccount ? selectedAccount.name : 'Not specified'}
            </Text>
          </AnimatedPressable>
        </>
      ) : (
        <>
          <ReadOnlyField label="Amount" value={String(detail.amount)} />
          {kind === 'transfer' ? (
            <>
              <ReadOnlyField
                label="From account"
                value={detail.accountName ?? 'Not specified'}
              />
              <ReadOnlyField
                label="To account"
                value={detail.toAccountName ?? 'Not specified'}
              />
            </>
          ) : null}
          {kind === 'loan' ? (
            <>
              <ReadOnlyField
                label="Person"
                value={detail.personName ?? 'Unknown'}
              />
              <ReadOnlyField
                label="Account"
                value={detail.accountName ?? 'Not specified'}
              />
            </>
          ) : null}
          {kind === 'investment' ? (
            <>
              <ReadOnlyField
                label="Holding"
                value={detail.holdingName ?? 'Unknown'}
              />
              {detail.quantityDelta ? (
                <ReadOnlyField
                  label="Quantity"
                  value={String(detail.quantityDelta)}
                />
              ) : null}
            </>
          ) : null}
          {kind === 'adjustment' ? (
            <ReadOnlyField
              label="Account"
              value={detail.accountName ?? 'Not specified'}
            />
          ) : null}
          <Text className="mb-4 text-xs text-neutral-400 dark:text-neutral-500">
            {kind === 'transfer'
              ? "A transfer's amount and accounts can't be edited — delete and re-enter instead."
              : kind === 'loan'
              ? "A loan or repayment's amount, person, and account can't be edited — delete and re-enter instead."
              : kind === 'investment'
              ? "An investment entry's amount and holding can't be edited — delete and re-enter instead."
              : "A balance adjustment's amount and account can't be edited — delete and re-enter instead."}
          </Text>
        </>
      )}

      <FieldLabel>Date</FieldLabel>
      <AnimatedPressable
        onPress={() => setShowDatePicker(true)}
        className="mb-4 self-start rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 active:opacity-70 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <Text className="text-base text-neutral-900 dark:text-neutral-50">
          {isoDay(date)}
        </Text>
      </AnimatedPressable>
      {showDatePicker ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="default"
          maximumDate={new Date()}
          onChange={(_, d) => {
            setShowDatePicker(false);
            if (d) setDate(d);
          }}
        />
      ) : null}

      <FieldLabel>Note</FieldLabel>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={200}
        placeholder="flat → office"
        multiline
        numberOfLines={2}
        className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
      />

      <FieldLabel>Tags</FieldLabel>
      <View className="mb-4">
        <TagPicker selected={tags} onChange={setTags} initialTags={tags} />
      </View>

      {saveError ? (
        <Text className="mb-3 text-sm text-red-600 dark:text-red-400">
          {saveError}
        </Text>
      ) : null}

      <AnimatedPressable
        onPress={save}
        disabled={saving || !amount}
        className="mb-6 items-center rounded-xl py-4 active:opacity-80 disabled:opacity-40"
        style={{ backgroundColor: color }}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-base font-semibold text-white">Save</Text>
        )}
      </AnimatedPressable>

      <DangerAction
        label="Delete this entry"
        onPress={confirmDelete}
        busy={deleting}
      />

      <SearchablePicker
        visible={picker === 'account'}
        title="Account"
        options={context.accounts.map(a => ({ id: a.id, label: a.name }))}
        selectedId={accountId}
        onSelect={setAccountId}
        onClose={() => setPicker(null)}
      />
      <SearchablePicker
        visible={picker === 'category'}
        title="Category"
        options={context.categories.map(c => ({
          id: c.id,
          label: categoryLabel(c),
        }))}
        selectedId={categoryId}
        onSelect={setCategoryId}
        onClose={() => setPicker(null)}
      />
    </ScrollView>
  );
}
