import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CloudOff } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { TagPicker, type TagOption } from '../components/TagPicker';
import { SearchablePicker } from '../components/ui/SearchablePicker';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  Button,
  CategoryIcon,
  Group,
  GroupFooter,
  GroupLabel,
  Row,
} from '../components/ui/Kit';
import { DELETE_MESSAGE, DELETE_TITLE } from './HistoryScreen';
import { apiFetch, ApiError } from '../lib/api';
import { PLACEHOLDER } from '../lib/colors';
import { friendlyDate, rs, useHideAmounts } from '../lib/money';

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
// category/account are real fields the user can correct; a transfer or
// loan's amount/account are structurally immutable (lib/ledger.ts's
// updateTransaction refuses those edits outright, balance math depends on
// them), so they render as read-only rows instead of inputs.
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

const INFLOW: ReadonlySet<TxnType> = new Set([
  'income',
  'loan_taken',
  'repayment_in',
  'investment_sell',
  'dividend',
]);

const LOCKED_NOTE: Record<Exclude<Kind, 'ledger'>, string> = {
  transfer:
    "A transfer's amount and accounts can't be edited — delete and re-enter instead.",
  loan: "A loan or repayment's amount, person, and account can't be edited — delete and re-enter instead.",
  investment:
    "An investment entry's amount and holding can't be edited — delete and re-enter instead.",
  adjustment:
    "A balance adjustment's amount and account can't be edited — delete and re-enter instead.",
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

function iconName(txn: TxnDetail): string | undefined {
  const kind = kindOf(txn.type);
  if (txn.type === 'expense') return txn.categoryName ?? txn.item;
  if (txn.type === 'income' || txn.type === 'dividend') return 'income';
  if (kind === 'investment') return 'invest';
  if (kind === 'loan') return 'loan';
  return txn.type;
}

const INPUT_CLASS =
  'min-w-0 flex-1 py-0 text-right text-[17px] text-label dark:text-label-dark';

function InfoRow({
  label,
  value,
  first,
}: {
  label: string;
  value: string;
  first?: boolean;
}) {
  return (
    <Row
      first={first}
      minHeight={44}
      title={label}
      value={value}
      valueClassName="text-secondary dark:text-secondary-dark"
    />
  );
}

export function TxnDetailScreen({ route, navigation }: any) {
  const id: string = route.params.id;
  const { show } = useHideAmounts();

  const [detail, setDetail] = useState<TxnDetail | null>(null);
  const [context, setContext] = useState<ContextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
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
      <View className="flex-1 bg-grouped p-4 dark:bg-grouped-dark">
        <SkeletonCard height={200} />
      </View>
    );
  }

  if (error || !detail || !context) {
    return (
      <View className="flex-1 justify-center bg-grouped dark:bg-grouped-dark">
        <EmptyState
          icon={CloudOff}
          title="Couldn't load this entry"
          message={error ?? "Couldn't reach the server."}
          actionLabel="Retry"
          onAction={() => load()}
        />
      </View>
    );
  }

  const selectedAccount = context.accounts.find(a => a.id === accountId);
  const selectedCategory = context.categories.find(c => c.id === categoryId);
  const kind = kindOf(detail.type);
  const inflow = INFLOW.has(detail.type);
  const amountClass =
    detail.type === 'transfer' || detail.type === 'adjustment'
      ? 'text-secondary dark:text-secondary-dark'
      : inflow
      ? 'text-positive dark:text-positive-dark'
      : 'text-label dark:text-label-dark';

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <View className="items-center px-5 pb-2 pt-6">
        <CategoryIcon name={iconName(detail)} size={52} />
        <Text className="mt-3 text-[13px] uppercase text-secondary dark:text-secondary-dark">
          {TYPE_LABEL[detail.type]}
        </Text>
        {kind === 'ledger' ? (
          <View className="mt-1 flex-row items-baseline justify-center">
            <Text className={`text-[28px] font-bold ${amountClass}`}>
              {inflow ? '+Rs ' : 'Rs '}
            </Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              accessibilityLabel="Amount"
              placeholder="0"
              placeholderTextColor={PLACEHOLDER}
              className={`min-w-[60px] py-0 text-[40px] font-bold tabular-nums ${amountClass}`}
            />
          </View>
        ) : (
          <Text
            className={`mt-1 text-[40px] font-bold tabular-nums ${amountClass}`}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {show(rs(detail.amount, { sign: inflow }))}
          </Text>
        )}
        <Text
          className="mt-0.5 text-[17px] text-secondary dark:text-secondary-dark"
          numberOfLines={1}
        >
          {detailTitle(detail)}
        </Text>
      </View>

      {kind === 'ledger' ? (
        <Group className="mt-5">
          <Row
            first
            minHeight={44}
            title="Item"
            right={
              <TextInput
                value={item}
                onChangeText={setItem}
                maxLength={80}
                placeholder="Biryani, Petrol, Flat rent…"
                placeholderTextColor={PLACEHOLDER}
                className={INPUT_CLASS}
              />
            }
          />
          <Row
            minHeight={44}
            title="Category"
            value={selectedCategory ? categoryLabel(selectedCategory) : 'None'}
            valueClassName="text-secondary dark:text-secondary-dark"
            onPress={() => setPicker('category')}
            chevron
          />
          <Row
            minHeight={44}
            title="Account"
            value={selectedAccount ? selectedAccount.name : 'Not specified'}
            valueClassName="text-secondary dark:text-secondary-dark"
            onPress={() => setPicker('account')}
            chevron
          />
          <Row
            minHeight={44}
            title="Date"
            value={friendlyDate(date)}
            valueClassName="text-secondary dark:text-secondary-dark"
            onPress={() => setShowDatePicker(true)}
            chevron
          />
        </Group>
      ) : (
        <>
          <Group className="mt-5">
            {kind === 'transfer' ? (
              <>
                <InfoRow
                  first
                  label="From"
                  value={detail.accountName ?? 'Not specified'}
                />
                <InfoRow
                  label="To"
                  value={detail.toAccountName ?? 'Not specified'}
                />
              </>
            ) : null}
            {kind === 'loan' ? (
              <>
                <InfoRow
                  first
                  label="Person"
                  value={detail.personName ?? 'Unknown'}
                />
                <InfoRow
                  label="Account"
                  value={detail.accountName ?? 'Not specified'}
                />
              </>
            ) : null}
            {kind === 'investment' ? (
              <>
                <InfoRow
                  first
                  label="Holding"
                  value={detail.holdingName ?? 'Unknown'}
                />
                {detail.quantityDelta ? (
                  <InfoRow
                    label="Quantity"
                    value={String(detail.quantityDelta)}
                  />
                ) : null}
              </>
            ) : null}
            {kind === 'adjustment' ? (
              <InfoRow
                first
                label="Account"
                value={detail.accountName ?? 'Not specified'}
              />
            ) : null}
            <Row
              minHeight={44}
              title="Date"
              value={friendlyDate(date)}
              valueClassName="text-secondary dark:text-secondary-dark"
              onPress={() => setShowDatePicker(true)}
              chevron
            />
          </Group>
          <GroupFooter>{LOCKED_NOTE[kind]}</GroupFooter>
        </>
      )}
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

      <GroupLabel>Note</GroupLabel>
      <Group>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={200}
          placeholder="flat → office"
          placeholderTextColor={PLACEHOLDER}
          multiline
          numberOfLines={2}
          className="min-h-[44px] px-4 py-3 text-[17px] text-label dark:text-label-dark"
        />
      </Group>

      <GroupLabel>Tags</GroupLabel>
      <Group className="p-3">
        <TagPicker selected={tags} onChange={setTags} initialTags={tags} />
      </Group>

      {saveError ? (
        <Text className="px-5 pt-3 text-[13px] text-negative dark:text-negative-dark">
          {saveError}
        </Text>
      ) : null}

      <Button
        title="Save"
        onPress={save}
        busy={saving}
        disabled={!amount}
        className="mx-4 mt-6"
      />

      <Group className="mt-6">
        <Button
          title="Delete entry"
          variant="destructive"
          onPress={() => setConfirmingDelete(true)}
          busy={deleting}
        />
      </Group>

      <ConfirmDialog
        visible={confirmingDelete}
        title={DELETE_TITLE}
        message={DELETE_MESSAGE}
        confirmLabel="Delete"
        cancelLabel="Keep it"
        destructive
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() => {
          setConfirmingDelete(false);
          doDelete();
        }}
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
