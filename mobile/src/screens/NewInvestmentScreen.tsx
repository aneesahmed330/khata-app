import React, { useEffect, useState } from 'react';
import { View, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { useColorScheme } from 'nativewind';
import { SectionLabel } from '../components/ui/Typography';
import { placeholder } from '../lib/colors';
import { useAccent } from '../lib/accent';
import { apiFetch, ApiError } from '../lib/api';

// Mirrors lib/types.ts's InvestmentType (web app) — kept local since this
// screen doesn't own src/lib/*.
type InvestmentType =
  | 'stock'
  | 'mutual_fund'
  | 'gold'
  | 'crypto'
  | 'real_estate'
  | 'other';

const TYPES: { value: InvestmentType; label: string }[] = [
  { value: 'stock', label: 'Stock' },
  { value: 'mutual_fund', label: 'Mutual fund' },
  { value: 'gold', label: 'Gold' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'real_estate', label: 'Real estate' },
  { value: 'other', label: 'Other' },
];

interface AccountOption {
  id: string;
  name: string;
}

export function NewInvestmentScreen({ navigation }: { navigation: any }) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color } = useAccent();
  const [name, setName] = useState('');
  const [type, setType] = useState<InvestmentType>('stock');
  const [quantity, setQuantity] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('');
  const [investedTotal, setInvestedTotal] = useState('');
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ accounts: AccountOption[] }>('/api/nl/context')
      .then(res => setAccounts(res.accounts))
      .catch(() => {
        // Silent — the account picker just stays empty; the rest of the
        // form still works without it (account is optional here too).
      });
  }, []);

  const canSubmit = name.trim().length > 0 && investedTotal.trim().length > 0;

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch<{ id: string }>('/api/investments', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          type,
          quantity: quantity.trim() || undefined,
          quantityUnit: quantityUnit.trim() || undefined,
          investedTotal: investedTotal.trim(),
          accountId: accountId ?? undefined,
        }),
      });
      navigation.goBack();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
    >
      <SectionLabel>Type</SectionLabel>
      <View className="mb-4 flex-row flex-wrap gap-2">
        {TYPES.map(t => (
          <AnimatedPressable
            key={t.value}
            onPress={() => setType(t.value)}
            className={`rounded-full border px-3.5 py-2 active:opacity-70 ${
              type === t.value
                ? ''
                : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
            }`}
            style={
              type === t.value
                ? { borderColor: color, backgroundColor: color }
                : undefined
            }
          >
            <Text
              className={`text-sm ${
                type === t.value
                  ? 'font-semibold text-white'
                  : 'text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {t.label}
            </Text>
          </AnimatedPressable>
        ))}
      </View>

      <SectionLabel>Name</SectionLabel>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="HUBCO, PSX stocks, DHA plot…"
        placeholderTextColor={placeholder(isDark)}
        className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
      />

      <SectionLabel>Amount invested</SectionLabel>
      <TextInput
        value={investedTotal}
        onChangeText={setInvestedTotal}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={placeholder(isDark)}
        className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
      />

      <View className="mb-4 flex-row gap-3">
        <View className="flex-[2]">
          <SectionLabel>Quantity (optional)</SectionLabel>
          <TextInput
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={placeholder(isDark)}
            className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
          />
        </View>
        <View className="flex-1">
          <SectionLabel>Unit</SectionLabel>
          <TextInput
            value={quantityUnit}
            onChangeText={setQuantityUnit}
            placeholder="shares"
            placeholderTextColor={placeholder(isDark)}
            className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
          />
        </View>
      </View>

      <SectionLabel>From account (optional)</SectionLabel>
      <View className="mb-4">
        <AccountChips
          accounts={accounts}
          selected={accountId}
          onSelect={setAccountId}
        />
      </View>

      {error ? (
        <Text className="mb-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </Text>
      ) : null}

      <AnimatedPressable
        onPress={submit}
        disabled={!canSubmit || submitting}
        className="mt-2 items-center rounded-xl py-4 active:opacity-80 disabled:opacity-40"
        style={{ backgroundColor: color }}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-base font-semibold text-white">
            Add investment
          </Text>
        )}
      </AnimatedPressable>
    </ScrollView>
  );
}

// Same shape as LoanDetailScreen.tsx/InvestmentDetailScreen.tsx's
// AccountChips — "Not sure" defaults to selected (null) rather than the
// first account, matching the fix made to the web app's equivalent picker.
function AccountChips({
  accounts,
  selected,
  onSelect,
}: {
  accounts: AccountOption[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { color } = useAccent();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row gap-1.5">
        <AnimatedPressable
          onPress={() => onSelect(null)}
          className={`rounded-full border px-3 py-1.5 active:opacity-80 ${
            selected === null
              ? ''
              : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
          }`}
          style={
            selected === null
              ? { borderColor: color, backgroundColor: color }
              : undefined
          }
        >
          <Text
            className={`text-xs ${
              selected === null
                ? 'text-white'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            Not sure
          </Text>
        </AnimatedPressable>
        {accounts.map(a => (
          <AnimatedPressable
            key={a.id}
            onPress={() => onSelect(a.id)}
            className={`rounded-full border px-3 py-1.5 active:opacity-80 ${
              selected === a.id
                ? ''
                : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
            }`}
            style={
              selected === a.id
                ? { borderColor: color, backgroundColor: color }
                : undefined
            }
          >
            <Text
              className={`text-xs ${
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
