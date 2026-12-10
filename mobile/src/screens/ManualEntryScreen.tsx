import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Check } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import {
  CategoryPicker,
  FillChip,
  type CategoryOption,
} from '../components/CategoryPicker';
import { ReceiptView, type ActionReceipt } from '../components/ReceiptView';
import { TagPicker, type TagOption } from '../components/TagPicker';
import { apiFetch, ApiError } from '../lib/api';
import {
  Button,
  CategoryIcon,
  Chip,
  Group,
  GroupFooter,
  GroupLabel,
  Row,
  Segmented,
  useIsDark,
} from '../components/ui/Kit';
import { tint } from '../lib/colors';
import { friendlyDate } from '../lib/money';

// Fallback when NL parsing can't handle an entry. Every field is picked from
// something that already exists, so /api/nl/commit receives an
// already-fully-resolved ParsedIntent instead of one it had to guess at.

type Intent =
  | 'add_expense'
  | 'add_income'
  | 'transfer'
  | 'lend_money'
  | 'borrow_money'
  | 'declare_account';

const INTENTS: { key: Intent; label: string }[] = [
  { key: 'add_expense', label: 'Expense' },
  { key: 'add_income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'lend_money', label: 'Lent money' },
  { key: 'borrow_money', label: 'Borrowed money' },
  { key: 'declare_account', label: 'Set account balance' },
];

interface Account {
  id: string;
  name: string;
}

interface NlContext {
  accounts: Account[];
  categories: CategoryOption[];
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

const INPUT_CLASS = 'flex-1 py-3 text-[17px] text-label dark:text-label-dark';

/** Label-left, input-right form row with the inset separator. */
function FormRow({
  label,
  first,
  children,
}: {
  label: string;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View className="flex-row items-center pl-4" style={{ minHeight: 50 }}>
      <View
        className={`flex-1 flex-row items-center gap-3 self-stretch pr-4 ${
          first ? '' : 'border-t border-separator dark:border-separator-dark'
        }`}
        style={first ? undefined : { borderTopWidth: 0.5 }}
      >
        <Text className="w-[92px] text-[17px] text-label dark:text-label-dark">{label}</Text>
        {children}
      </View>
    </View>
  );
}

function AccountList({
  accounts,
  selected,
  onSelect,
  placeholder,
}: {
  accounts: Account[];
  selected: string;
  onSelect: (id: string) => void;
  placeholder?: string;
}) {
  const isDark = useIsDark();
  const check = <Check size={20} color={tint(isDark)} strokeWidth={2.5} />;
  const options = [
    ...(placeholder ? [{ id: '', name: placeholder }] : []),
    ...accounts,
  ];
  if (options.length === 0) {
    return (
      <Group>
        <Row first minHeight={50} title="No accounts yet" />
      </Group>
    );
  }
  return (
    <Group>
      {options.map((a, i) => (
        <Row
          key={a.id || 'none'}
          first={i === 0}
          minHeight={46}
          title={a.name}
          onPress={() => onSelect(a.id)}
          right={selected === a.id ? check : null}
        />
      ))}
    </Group>
  );
}

export function ManualEntryScreen({ navigation }: any) {
  const [context, setContext] = useState<NlContext | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ActionReceipt | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [intent, setIntent] = useState<Intent>('add_expense');
  const [amount, setAmount] = useState('');
  const [item, setItem] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [personName, setPersonName] = useState('');
  const [declareName, setDeclareName] = useState('');
  const [declareType, setDeclareType] = useState<'bank' | 'cash' | 'wallet'>(
    'bank',
  );
  const [declareBalance, setDeclareBalance] = useState('');
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [note, setNote] = useState('');
  const [tags, setTagsState] = useState<TagOption[]>([]);
  const [tagsTouched, setTagsTouched] = useState(false);
  const [suggested, setSuggested] = useState<{ id: string; name: string; auto: boolean }[]>([]);
  const setTags = (next: TagOption[]) => {
    setTagsTouched(true);
    setTagsState(next.slice(0, 3));
  };

  // History-based tag suggestions as the entry takes shape; auto ones are
  // preselected only until the user edits tags themselves.
  useEffect(() => {
    if (intent === 'declare_account' || (!item.trim() && !categoryId)) {
      setSuggested([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await apiFetch<{
          suggestions: { id: string | null; name: string; auto: boolean }[];
        }>('/api/tags/suggest', {
          method: 'POST',
          body: JSON.stringify({ item, categoryId, note }),
        });
        if (cancelled) return;
        const list = data.suggestions.flatMap(t => (t.id ? [{ id: t.id, name: t.name, auto: t.auto }] : []));
        setSuggested(list);
        if (!tagsTouched) setTagsState(list.filter(t => t.auto).map(({ id, name }) => ({ id, name })));
      } catch {
        // Suggestions are optional; the picker still works.
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [intent, item, categoryId, note, tagsTouched]);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch<NlContext>('/api/nl/context');
        setContext(data);
        setAccountId(data.accounts[0]?.id ?? '');
      } catch (err) {
        setContextError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load accounts/categories.",
        );
      }
    })();
  }, []);

  const categoryOptions = useMemo(
    () =>
      (context?.categories ?? []).filter(
        c => c.type === (intent === 'add_income' ? 'income' : 'expense'),
      ),
    [context, intent],
  );
  const selectedCategory = categoryOptions.find(c => c.id === categoryId);

  function buildParsed(): Record<string, unknown> | null {
    const amountNum = Number(amount);
    if (intent !== 'declare_account' && (!amountNum || amountNum <= 0))
      return null;
    const base = {
      date: isoDay(date),
      note: note.trim() || undefined,
      tag_ids: tags.map(t => t.id),
      rejected_tag_ids: suggested
        .filter(t => t.auto && !tags.some(x => x.id === t.id))
        .map(t => t.id),
      confidence: 1,
    };

    switch (intent) {
      case 'add_expense':
      case 'add_income':
        if (!categoryId || !accountId) return null;
        return {
          ...base,
          intent,
          amount: amountNum,
          item: item.trim() || undefined,
          category_id: categoryId,
          account_id: accountId,
        };
      case 'transfer':
        if (!accountId || !toAccountId || accountId === toAccountId)
          return null;
        return {
          ...base,
          intent,
          amount: amountNum,
          account_id: accountId,
          to_account_id: toAccountId,
        };
      case 'lend_money':
      case 'borrow_money':
        if (!personName.trim()) return null;
        return {
          ...base,
          intent,
          amount: amountNum,
          person_name: personName.trim(),
          account_id: accountId || undefined,
        };
      case 'declare_account': {
        const balanceNum = Number(declareBalance);
        if (!declareName.trim() || Number.isNaN(balanceNum)) return null;
        return {
          ...base,
          intent,
          declared_account: {
            name: declareName.trim(),
            type: declareType,
            balance: balanceNum,
          },
        };
      }
      default:
        return null;
    }
  }

  const canSubmit = buildParsed() !== null;

  const submit = useCallback(
    async (overrides: Record<string, unknown> = {}) => {
      const parsed = buildParsed();
      if (!parsed) return;
      setSubmitting(true);
      setError(null);
      try {
        const data = await apiFetch<any>('/api/nl/commit', {
          method: 'POST',
          body: JSON.stringify({
            parsed,
            rawText: '',
            inputMode: 'text',
            source: 'manual',
            tagsReviewed: true,
            ...overrides,
          }),
        });
        if (data.needsConfirmation) {
          if (data.reason === 'account' && data.allowNoAccount) {
            await submit({ confirmNoAccount: true });
            return;
          }
          if (data.reason === 'account' && data.proposal) {
            await submit({ confirmCreateAccount: true });
            return;
          }
          setError("Needs a detail this form doesn't collect yet.");
          return;
        }
        if (data.error) {
          setError(data.error);
          return;
        }
        setReceipt(data);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Save failed. Try again.',
        );
      } finally {
        setSubmitting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      intent,
      amount,
      item,
      categoryId,
      accountId,
      toAccountId,
      personName,
      declareName,
      declareType,
      declareBalance,
      date,
      note,
      tags,
    ],
  );

  const undo = useCallback(async () => {
    if (!receipt) return;
    try {
      await apiFetch('/api/nl/undo', {
        method: 'POST',
        body: JSON.stringify({ undoToken: receipt.undoToken }),
      });
    } catch {
      // Best-effort — the receipt screen is leaving either way.
    }
    navigation.goBack();
  }, [receipt, navigation]);

  if (receipt) {
    return (
      <ScrollView
        className="flex-1 bg-grouped dark:bg-grouped-dark"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}
      >
        <ReceiptView
          receipt={receipt}
          onUndo={() => void undo()}
          onDone={() => navigation.goBack()}
        />
      </ScrollView>
    );
  }

  const accounts = context?.accounts ?? [];

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 16 }}
      >
        {INTENTS.map(i => (
          <Chip
            key={i.key}
            label={i.label}
            selected={intent === i.key}
            onPress={() => setIntent(i.key)}
          />
        ))}
      </ScrollView>

      {intent !== 'declare_account' ? (
        <>
          <GroupLabel>Amount</GroupLabel>
          <Group>
            <View className="flex-row items-center gap-2 px-4">
              <Text className="text-[28px] font-semibold text-secondary dark:text-secondary-dark">
                Rs
              </Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor="#8E8E93"
                className="flex-1 py-3 text-[28px] font-semibold tabular-nums text-label dark:text-label-dark"
              />
            </View>
          </Group>
        </>
      ) : null}

      {intent === 'add_expense' || intent === 'add_income' ? (
        <>
          <GroupLabel>Details</GroupLabel>
          <Group>
            <FormRow label="Item" first>
              <TextInput
                value={item}
                onChangeText={setItem}
                maxLength={80}
                placeholder="Biryani, petrol, rent"
                placeholderTextColor="#8E8E93"
                className={INPUT_CLASS}
              />
            </FormRow>
            <Row
              minHeight={50}
              left={
                selectedCategory ? (
                  <CategoryIcon
                    name={`${selectedCategory.name} ${selectedCategory.parentName ?? ''}`}
                    size={26}
                  />
                ) : undefined
              }
              title="Category"
              value={
                <Text
                  className={`text-[17px] ${
                    selectedCategory
                      ? 'text-label dark:text-label-dark'
                      : 'text-secondary dark:text-secondary-dark'
                  }`}
                  numberOfLines={1}
                >
                  {selectedCategory
                    ? selectedCategory.parentName
                      ? `${selectedCategory.parentName} › ${selectedCategory.name}`
                      : selectedCategory.name
                    : 'Choose'}
                </Text>
              }
              chevron
              onPress={() => setShowCategoryPicker(v => !v)}
            />
          </Group>
          {showCategoryPicker ? (
            <View className="mx-4 mt-2">
              <CategoryPicker
                categories={categoryOptions}
                onPick={id => {
                  setCategoryId(id);
                  setShowCategoryPicker(false);
                }}
              />
            </View>
          ) : null}
          <GroupLabel>Account</GroupLabel>
          <AccountList accounts={accounts} selected={accountId} onSelect={setAccountId} />
        </>
      ) : null}

      {intent === 'transfer' ? (
        <>
          <GroupLabel>From</GroupLabel>
          <AccountList accounts={accounts} selected={accountId} onSelect={setAccountId} />
          <GroupLabel>To</GroupLabel>
          <AccountList
            accounts={accounts.filter(a => a.id !== accountId)}
            selected={toAccountId}
            onSelect={setToAccountId}
          />
        </>
      ) : null}

      {intent === 'lend_money' || intent === 'borrow_money' ? (
        <>
          <GroupLabel>Person</GroupLabel>
          <Group>
            <FormRow label="Name" first>
              <TextInput
                value={personName}
                onChangeText={setPersonName}
                maxLength={50}
                placeholder="Required"
                placeholderTextColor="#8E8E93"
                className={INPUT_CLASS}
              />
            </FormRow>
          </Group>
          <GroupLabel>
            {intent === 'lend_money' ? 'From account' : 'To account'}
          </GroupLabel>
          <AccountList
            accounts={accounts}
            selected={accountId}
            onSelect={setAccountId}
            placeholder="Not sure / don't remember"
          />
          <GroupFooter>Optional.</GroupFooter>
        </>
      ) : null}

      {intent === 'declare_account' ? (
        <>
          <GroupLabel>Account</GroupLabel>
          <Group>
            <FormRow label="Name" first>
              <TextInput
                value={declareName}
                onChangeText={setDeclareName}
                maxLength={30}
                placeholder="Meezan, Cash, JazzCash"
                placeholderTextColor="#8E8E93"
                className={INPUT_CLASS}
              />
            </FormRow>
            <FormRow label="Balance">
              <TextInput
                value={declareBalance}
                onChangeText={setDeclareBalance}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor="#8E8E93"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </FormRow>
          </Group>
          <Segmented
            className="mx-4 mt-3"
            options={[
              { value: 'bank', label: 'Bank' },
              { value: 'cash', label: 'Cash' },
              { value: 'wallet', label: 'Wallet' },
            ]}
            value={declareType}
            onChange={setDeclareType}
          />
        </>
      ) : null}

      <GroupLabel>More</GroupLabel>
      <Group>
        <Row
          first
          minHeight={50}
          title="Date"
          value={friendlyDate(date)}
          chevron
          onPress={() => setShowDatePicker(true)}
        />
        <FormRow label="Note">
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={200}
            placeholder="Optional"
            placeholderTextColor="#8E8E93"
            className={INPUT_CLASS}
          />
        </FormRow>
      </Group>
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

      <GroupLabel>Tags</GroupLabel>
      <Group>
        <View className="p-4">
          {suggested.some(t => !tags.some(x => x.id === t.id)) ? (
            <View className="mb-3 flex-row flex-wrap items-center gap-2">
              <Text className="text-[13px] text-secondary dark:text-secondary-dark">Suggested</Text>
              {suggested
                .filter(t => !tags.some(x => x.id === t.id))
                .map(t => (
                  <FillChip
                    key={t.id}
                    label={`+ #${t.name}`}
                    onPress={() => setTags([...tags, { id: t.id, name: t.name }])}
                  />
                ))}
            </View>
          ) : null}
          <TagPicker selected={tags} onChange={setTags} />
        </View>
      </Group>

      {error ? (
        <Text className="px-5 pt-4 text-[15px] text-negative dark:text-negative-dark">
          {error}
        </Text>
      ) : null}
      {contextError ? (
        <Text className="px-5 pt-2 text-[13px] text-negative dark:text-negative-dark">
          {contextError}
        </Text>
      ) : null}

      <View className="px-4 pt-6">
        <Button
          title="Save"
          onPress={() => submit()}
          busy={submitting}
          disabled={!canSubmit}
        />
      </View>
    </ScrollView>
  );
}
