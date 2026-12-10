import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AnimatedPressable } from '../components/AnimatedPressable';
import {
  CategoryPicker,
  type CategoryOption,
} from '../components/CategoryPicker';
import { ReceiptView, type ActionReceipt } from '../components/ReceiptView';
import { TagPicker, type TagOption } from '../components/TagPicker';
import { apiFetch, ApiError } from '../lib/api';
import { useAccent } from '../lib/accent';

// RN port of expense-tracker/components/ManualEntryForm.tsx — the fallback
// path when NL parsing can't handle an entry. Every field is picked from
// something that already exists, so the same /api/nl/commit endpoint
// AddScreen's NL flow uses handles this too; it just receives an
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

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <View>
      <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
        {label}
      </Text>
      {children}
    </View>
  );
}

function fieldInputClass() {
  return 'rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50';
}

function AccountChips({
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
  const { color } = useAccent();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row gap-1.5">
        {placeholder ? (
          <AnimatedPressable
            onPress={() => onSelect('')}
            className={`rounded-full border px-3 py-2 active:opacity-80 ${
              selected === ''
                ? ''
                : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
            }`}
            style={
              selected === ''
                ? { backgroundColor: color, borderColor: color }
                : undefined
            }
          >
            <Text
              className={`text-[13px] ${
                selected === ''
                  ? 'text-white'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {placeholder}
            </Text>
          </AnimatedPressable>
        ) : null}
        {accounts.map(a => (
          <AnimatedPressable
            key={a.id}
            onPress={() => onSelect(a.id)}
            className={`rounded-full border px-3 py-2 active:opacity-80 ${
              selected === a.id
                ? ''
                : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
            }`}
            style={
              selected === a.id
                ? { backgroundColor: color, borderColor: color }
                : undefined
            }
          >
            <Text
              className={`text-[13px] ${
                selected === a.id
                  ? 'text-white'
                  : 'text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {a.name}
            </Text>
          </AnimatedPressable>
        ))}
      </View>
    </ScrollView>
  );
}

export function ManualEntryScreen({ navigation }: any) {
  const { color } = useAccent();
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
  const [tags, setTags] = useState<TagOption[]>([]);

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
      new_tags: tags.length ? tags.map(t => t.name) : undefined,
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
        className="flex-1 bg-white dark:bg-zinc-950"
        contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
      >
        <ReceiptView
          receipt={receipt}
          onUndo={() => void undo()}
          onDone={() => navigation.goBack()}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{ padding: 24, paddingBottom: 40, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Field label="Type">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1.5">
            {INTENTS.map(i => (
              <AnimatedPressable
                key={i.key}
                onPress={() => setIntent(i.key)}
                className={`rounded-full border px-3.5 py-2 active:opacity-80 ${
                  intent === i.key
                    ? ''
                    : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
                }`}
                style={
                  intent === i.key
                    ? { backgroundColor: color, borderColor: color }
                    : undefined
                }
              >
                <Text
                  className={`text-[13px] font-medium ${
                    intent === i.key
                      ? 'text-white'
                      : 'text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {i.label}
                </Text>
              </AnimatedPressable>
            ))}
          </View>
        </ScrollView>
      </Field>

      {intent !== 'declare_account' ? (
        <Field label="Amount">
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            className={fieldInputClass()}
          />
        </Field>
      ) : null}

      {intent === 'add_expense' || intent === 'add_income' ? (
        <>
          <Field label="What was it">
            <TextInput
              value={item}
              onChangeText={setItem}
              maxLength={80}
              placeholder="Biryani, Petrol, Flat rent…"
              className={fieldInputClass()}
            />
          </Field>
          <Field label="Category">
            <AnimatedPressable
              onPress={() => setShowCategoryPicker(v => !v)}
              className={fieldInputClass()}
            >
              <Text className="text-base text-neutral-900 dark:text-neutral-50">
                {selectedCategory
                  ? selectedCategory.parentName
                    ? `${selectedCategory.parentName} › ${selectedCategory.name}`
                    : selectedCategory.name
                  : 'Pick a category…'}
              </Text>
            </AnimatedPressable>
            {showCategoryPicker ? (
              <View className="mt-2">
                <CategoryPicker
                  categories={categoryOptions}
                  onPick={id => {
                    setCategoryId(id);
                    setShowCategoryPicker(false);
                  }}
                />
              </View>
            ) : null}
          </Field>
          <Field label="Account">
            <AccountChips
              accounts={context?.accounts ?? []}
              selected={accountId}
              onSelect={setAccountId}
            />
          </Field>
        </>
      ) : null}

      {intent === 'transfer' ? (
        <>
          <Field label="From account">
            <AccountChips
              accounts={context?.accounts ?? []}
              selected={accountId}
              onSelect={setAccountId}
            />
          </Field>
          <Field label="To account">
            <AccountChips
              accounts={(context?.accounts ?? []).filter(
                a => a.id !== accountId,
              )}
              selected={toAccountId}
              onSelect={setToAccountId}
              placeholder="Pick an account…"
            />
          </Field>
        </>
      ) : null}

      {intent === 'lend_money' || intent === 'borrow_money' ? (
        <>
          <Field label="Person">
            <TextInput
              value={personName}
              onChangeText={setPersonName}
              maxLength={50}
              placeholder="Name"
              className={fieldInputClass()}
            />
          </Field>
          <Field
            label={
              intent === 'lend_money'
                ? 'From account (optional)'
                : 'To account (optional)'
            }
          >
            <AccountChips
              accounts={context?.accounts ?? []}
              selected={accountId}
              onSelect={setAccountId}
              placeholder="Not sure / don't remember"
            />
          </Field>
        </>
      ) : null}

      {intent === 'declare_account' ? (
        <>
          <Field label="Account name">
            <TextInput
              value={declareName}
              onChangeText={setDeclareName}
              maxLength={30}
              placeholder="Meezan, Cash, JazzCash…"
              className={fieldInputClass()}
            />
          </Field>
          <Field label="Type">
            <View className="flex-row gap-1.5">
              {(['bank', 'cash', 'wallet'] as const).map(t => (
                <AnimatedPressable
                  key={t}
                  onPress={() => setDeclareType(t)}
                  className={`flex-1 items-center rounded-xl border py-3 active:opacity-80 ${
                    declareType === t
                      ? ''
                      : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
                  }`}
                  style={
                    declareType === t
                      ? { backgroundColor: color, borderColor: color }
                      : undefined
                  }
                >
                  <Text
                    className={`text-sm capitalize ${
                      declareType === t
                        ? 'text-white'
                        : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {t}
                  </Text>
                </AnimatedPressable>
              ))}
            </View>
          </Field>
          <Field label="Balance">
            <TextInput
              value={declareBalance}
              onChangeText={setDeclareBalance}
              keyboardType="decimal-pad"
              placeholder="0.00"
              className={fieldInputClass()}
            />
          </Field>
        </>
      ) : null}

      <Field label="Date">
        <AnimatedPressable
          onPress={() => setShowDatePicker(true)}
          className={fieldInputClass()}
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
      </Field>

      <Field label="Note">
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          numberOfLines={2}
          maxLength={200}
          placeholder="Optional"
          textAlignVertical="top"
          className={`${fieldInputClass()} min-h-[64px]`}
        />
      </Field>

      <Field label="Tags">
        <TagPicker selected={tags} onChange={setTags} />
      </Field>

      {error ? (
        <Text className="text-sm text-red-600 dark:text-red-400">{error}</Text>
      ) : null}
      {contextError ? (
        <Text className="text-xs text-red-600 dark:text-red-400">
          {contextError}
        </Text>
      ) : null}

      <AnimatedPressable
        onPress={() => submit()}
        disabled={!canSubmit || submitting}
        className="items-center rounded-xl py-4 active:opacity-80 disabled:opacity-40"
        style={{ backgroundColor: color }}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-base font-semibold text-white">Save</Text>
        )}
      </AnimatedPressable>
    </ScrollView>
  );
}
