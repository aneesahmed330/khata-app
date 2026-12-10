import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Switch,
  RefreshControl,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { useColorScheme } from 'nativewind';
import { Card } from '../components/ui/Card';
import { Display, SectionLabel, Caption } from '../components/ui/Typography';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { placeholder } from '../lib/colors';
import { useAccent } from '../lib/accent';
import { apiFetch, ApiError } from '../lib/api';

interface HoldingTxn {
  id: string;
  kind: 'investment_buy' | 'investment_sell' | 'dividend';
  amount: number;
  quantityDelta?: number;
  accountName?: string;
  date: string;
}

interface HoldingAccount {
  id: string;
  name: string;
}

interface HoldingDetail {
  id: string;
  name: string;
  symbol?: string;
  type: string;
  typeLabel: string;
  quantity: number;
  quantityUnit?: string;
  investedTotal: number;
  currentValue?: number;
  currentValueUpdatedAt?: string;
  dividendsReceived: number;
  hideValue: boolean;
  excludeFromTotal: boolean;
  status: 'open' | 'closed';
  transactions: HoldingTxn[];
  accounts: HoldingAccount[];
}

// Ported from lib/format.ts (web app).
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

const KIND_LABEL: Record<HoldingTxn['kind'], string> = {
  investment_buy: 'Bought',
  investment_sell: 'Sold',
  dividend: 'Dividend',
};

type Panel = null | 'buy' | 'sell' | 'dividend' | 'value';

export function InvestmentDetailScreen({
  route,
  navigation,
}: {
  route: any;
  navigation: any;
}) {
  const { id } = route.params;
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color: accentColor } = useAccent();
  const [data, setData] = useState<HoldingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [panel, setPanel] = useState<Panel>(null);
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const result = await apiFetch<HoldingDetail>(`/api/investments/${id}`);
        setData(result);
        setValueInput(
          result.currentValue !== undefined ? String(result.currentValue) : '',
        );
        navigation.setOptions?.({ title: result.name });
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Couldn't reach the server.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, navigation],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function toggleFlag(field: 'excludeFromTotal' | 'hideValue') {
    if (!data) return;
    const next = !data[field];
    setData({ ...data, [field]: next });
    try {
      await apiFetch<{ ok: true }>(`/api/investments/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'toggleFlag', field, value: next }),
      });
    } catch {
      setData(prev => (prev ? { ...prev, [field]: !next } : prev));
    }
  }

  function openPanel(next: Panel) {
    setPanel(panel === next ? null : next);
    setAmount('');
    setQuantity('');
    setAccountId(null);
    setActionError(null);
  }

  async function submitAction(
    action: 'buy' | 'sell' | 'dividend' | 'updateValue',
  ) {
    setActionError(null);
    setActionBusy(true);
    try {
      const body: Record<string, unknown> = { action };
      if (action === 'updateValue') {
        body.currentValue = valueInput.trim();
      } else {
        body.amount = amount.trim();
        if (quantity.trim()) body.quantity = quantity.trim();
        if (accountId) body.accountId = accountId;
      }
      await apiFetch<{ ok: true }>(`/api/investments/${id}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setPanel(null);
      await load(true);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-white dark:bg-zinc-950"
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
      >
        <SkeletonCard height={160} />
        <View className="mt-6">
          <SkeletonList rows={3} />
        </View>
      </ScrollView>
    );
  }

  if (error || !data) {
    return (
      <View className="flex-1 items-center justify-center bg-white px-6 dark:bg-zinc-950">
        <Text className="mb-4 text-center text-neutral-500 dark:text-neutral-400">
          {error ?? "Couldn't reach the server."}
        </Text>
        <AnimatedPressable
          onPress={() => load()}
          className="rounded-xl px-6 py-3 active:opacity-80"
          style={{ backgroundColor: accentColor }}
        >
          <Text className="text-sm font-semibold text-white">Retry</Text>
        </AnimatedPressable>
      </View>
    );
  }

  const priced = data.currentValue !== undefined;
  const gain = priced ? data.currentValue! - data.investedTotal : null;
  const headlineValue = priced ? data.currentValue! : data.investedTotal;
  const headlineTone =
    priced && !data.hideValue
      ? gain !== null && gain >= 0
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-red-600 dark:text-red-400'
      : undefined;

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />
      }
    >
      <Card className="p-4">
        <Text className="text-lg font-bold text-neutral-900 dark:text-neutral-50">
          {data.name}
        </Text>
        <Caption>
          {data.typeLabel}
          {data.symbol ? ` · ${data.symbol}` : ''}
          {data.quantity > 0
            ? ` · ${data.quantity}${
                data.quantityUnit ? ` ${data.quantityUnit}` : ''
              }`
            : ''}
        </Caption>

        <View className="mt-4">
          <SectionLabel>{priced ? 'Current value' : 'Invested'}</SectionLabel>
          <Display toneClassName={headlineTone}>
            {data.hideValue ? '••••••' : `Rs ${formatPKRWhole(headlineValue)}`}
          </Display>
        </View>

        {priced ? (
          <View className="mt-3 flex-row items-center justify-between border-t border-neutral-200 pt-3 dark:border-zinc-800">
            <View>
              <Caption>Invested</Caption>
              <Text className="mt-0.5 text-sm font-medium text-neutral-500 dark:text-neutral-400">
                {data.hideValue
                  ? '••••••'
                  : `Rs ${formatPKRWhole(data.investedTotal)}`}
              </Text>
            </View>
            <View className="items-end">
              <Caption>Unrealised</Caption>
              {data.hideValue ? (
                <Text className="mt-0.5 text-sm font-medium text-neutral-500 dark:text-neutral-400">
                  Hidden
                  {data.currentValueUpdatedAt
                    ? ` · as of ${data.currentValueUpdatedAt}`
                    : ''}
                </Text>
              ) : (
                <Text
                  className={`mt-0.5 text-sm font-semibold ${
                    gain !== null && gain >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {gain !== null && gain >= 0 ? '+' : '-'}
                  {formatPKRWhole(Math.abs(gain ?? 0))}
                  {data.currentValueUpdatedAt
                    ? ` · ${data.currentValueUpdatedAt}`
                    : ''}
                </Text>
              )}
            </View>
          </View>
        ) : (
          <Text className="mt-3 border-t border-neutral-200 pt-3 text-xs text-neutral-400 dark:border-zinc-800 dark:text-neutral-500">
            Set a current value to see gain or loss.
          </Text>
        )}

        {data.dividendsReceived > 0 ? (
          <Text className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            {data.hideValue
              ? '••••'
              : `Rs ${formatPKRWhole(data.dividendsReceived)}`}{' '}
            in dividends to date
          </Text>
        ) : null}

        {data.excludeFromTotal || data.status === 'closed' ? (
          <View className="mt-3 flex-row gap-1.5">
            {data.excludeFromTotal ? (
              <View className="rounded-full bg-neutral-200 px-2 py-1 dark:bg-zinc-800">
                <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
                  Not in net worth
                </Text>
              </View>
            ) : null}
            {data.status === 'closed' ? (
              <View className="rounded-full bg-neutral-200 px-2 py-1 dark:bg-zinc-800">
                <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
                  Closed
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>

      {data.status === 'open' ? (
        <View className="mt-4 flex-row flex-wrap gap-2">
          <ActionChip
            label="Buy more"
            active={panel === 'buy'}
            onPress={() => openPanel('buy')}
          />
          <ActionChip
            label="Sell"
            active={panel === 'sell'}
            onPress={() => openPanel('sell')}
          />
          <ActionChip
            label="Dividend"
            active={panel === 'dividend'}
            onPress={() => openPanel('dividend')}
          />
          <ActionChip
            label={priced ? 'Update value' : 'Set value'}
            active={panel === 'value'}
            onPress={() => openPanel('value')}
          />
        </View>
      ) : null}

      {panel === 'buy' || panel === 'sell' || panel === 'dividend' ? (
        <Card className="mt-3 p-4">
          <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
            {panel === 'sell' ? 'Proceeds' : 'Amount'}
          </Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={placeholder(isDark)}
            className="mb-3 rounded-xl border border-neutral-200 bg-white px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-neutral-50"
          />
          {panel !== 'dividend' ? (
            <>
              <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
                Quantity (optional)
              </Text>
              <TextInput
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={placeholder(isDark)}
                className="mb-3 rounded-xl border border-neutral-200 bg-white px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-neutral-50"
              />
            </>
          ) : null}
          <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
            {panel === 'sell' || panel === 'dividend'
              ? 'To account'
              : 'From account'}
          </Text>
          <View className="mb-3">
            <AccountChips
              accounts={data.accounts}
              selected={accountId}
              onSelect={setAccountId}
            />
          </View>
          {actionError ? (
            <Text className="mb-2 text-sm text-red-600 dark:text-red-400">
              {actionError}
            </Text>
          ) : null}
          <SubmitButton
            label={
              panel === 'buy'
                ? 'Add purchase'
                : panel === 'sell'
                ? 'Record sale'
                : 'Record dividend'
            }
            busy={actionBusy}
            disabled={!amount.trim()}
            onPress={() => submitAction(panel)}
          />
        </Card>
      ) : null}

      {panel === 'value' ? (
        <Card className="mt-3 p-4">
          <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
            Current value
          </Text>
          <TextInput
            value={valueInput}
            onChangeText={setValueInput}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={placeholder(isDark)}
            className="mb-3 rounded-xl border border-neutral-200 bg-white px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-neutral-50"
          />
          {actionError ? (
            <Text className="mb-2 text-sm text-red-600 dark:text-red-400">
              {actionError}
            </Text>
          ) : null}
          <SubmitButton
            label="Save value"
            busy={actionBusy}
            disabled={!valueInput.trim()}
            onPress={() => submitAction('updateValue')}
          />
        </Card>
      ) : null}

      {data.transactions.length > 0 ? (
        <View className="mt-6">
          <SectionLabel>History</SectionLabel>
          <Card>
            {data.transactions.map((t, i) => (
              <AnimatedListItem key={t.id} index={i}>
                <View
                  className={`flex-row items-center justify-between px-4 py-3 ${
                    i > 0
                      ? 'border-t border-neutral-100 dark:border-zinc-800'
                      : ''
                  }`}
                >
                  <View className="min-w-0 flex-1 pr-3">
                    <Text className="text-sm text-neutral-900 dark:text-neutral-50">
                      {KIND_LABEL[t.kind]}
                      {t.quantityDelta
                        ? ` · ${t.quantityDelta}${
                            data.quantityUnit ? ` ${data.quantityUnit}` : ''
                          }`
                        : ''}
                    </Text>
                    <Text className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
                      {[t.accountName ?? '—', t.date]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <Text className="shrink-0 text-sm font-semibold text-neutral-900 dark:text-neutral-50">
                    {formatPKRWhole(t.amount)}
                  </Text>
                </View>
              </AnimatedListItem>
            ))}
          </Card>
        </View>
      ) : null}

      <View className="mt-6">
        <SectionLabel>This holding</SectionLabel>
        <Card>
          <View className="divide-y divide-neutral-100 dark:divide-zinc-800">
            <FlagRow
              title="Hide the value"
              description="Masks the figures for this holding."
              value={data.hideValue}
              onChange={() => toggleFlag('hideValue')}
            />
            <FlagRow
              title="Leave out of net worth"
              description="Buys, sells and dividends still record here, but this stops counting toward totals."
              value={data.excludeFromTotal}
              onChange={() => toggleFlag('excludeFromTotal')}
            />
          </View>
        </Card>
      </View>
    </ScrollView>
  );
}

// Same shape as LoanDetailScreen.tsx's AccountChips — "Not sure" defaults to
// selected (null) so a buy/sell/dividend never silently charges whichever
// account happens to be first, matching the fix made on the web app's own
// account picker for this exact form.
function AccountChips({
  accounts,
  selected,
  onSelect,
}: {
  accounts: HoldingAccount[];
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
              : 'border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-950'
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
                : 'border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-950'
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

function ActionChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { color } = useAccent();
  return (
    <AnimatedPressable
      onPress={onPress}
      className={`rounded-full border px-3.5 py-2 active:opacity-70 ${
        active
          ? ''
          : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
      }`}
      style={
        active ? { borderColor: color, backgroundColor: color } : undefined
      }
    >
      <Text
        className={`text-sm ${
          active
            ? 'font-semibold text-white'
            : 'text-neutral-700 dark:text-neutral-300'
        }`}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function SubmitButton({
  label,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { color } = useAccent();
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={busy || disabled}
      className="items-center rounded-xl py-3.5 active:opacity-80 disabled:opacity-40"
      style={{ backgroundColor: color }}
    >
      {busy ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text className="text-sm font-semibold text-white">{label}</Text>
      )}
    </AnimatedPressable>
  );
}

function FlagRow({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: () => void;
}) {
  const { color } = useAccent();
  return (
    <View className="flex-row items-start gap-3 px-4 py-3">
      <View className="min-w-0 flex-1">
        <Text className="text-sm text-neutral-900 dark:text-neutral-50">
          {title}
        </Text>
        <Text className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
          {description}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: color }}
      />
    </View>
  );
}
