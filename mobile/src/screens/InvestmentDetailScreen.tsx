import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { apiFetch, ApiError } from '../lib/api';
import { MASK, friendlyDate, rsWhole, useHideAmounts } from '../lib/money';
import { tint } from '../lib/colors';
import {
  Button,
  Chip,
  Group,
  GroupFooter,
  GroupLabel,
  IconSquare,
  Row,
  SwitchRow,
  categorySpec,
  useIsDark,
} from '../components/ui/Kit';
import { AccountChips, FieldRow, InlineError } from './LoanDetailScreen';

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

const KIND_LABEL: Record<HoldingTxn['kind'], string> = {
  investment_buy: 'Bought',
  investment_sell: 'Sold',
  dividend: 'Dividend',
};

const INVEST = categorySpec('invest');
const KIND_ICON: Record<HoldingTxn['kind'], ReturnType<typeof categorySpec>> = {
  investment_buy: INVEST,
  investment_sell: { icon: ArrowUpRight, color: '#FF9500' },
  dividend: categorySpec('dividend'),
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
  const isDark = useIsDark();
  const { show } = useHideAmounts();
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
        className="flex-1 bg-grouped dark:bg-grouped-dark"
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      >
        <SkeletonCard height={160} />
        <View className="mt-6 overflow-hidden rounded-xl bg-surface dark:bg-surface-dark">
          <SkeletonList rows={3} />
        </View>
      </ScrollView>
    );
  }

  if (error || !data) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped px-8 dark:bg-grouped-dark">
        <Text className="mb-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
          {error ?? "Couldn't reach the server."}
        </Text>
        <Button title="Retry" onPress={() => load()} className="w-40" />
      </View>
    );
  }

  const mask = (text: string) => (data.hideValue ? MASK : show(text));
  const priced = data.currentValue !== undefined;
  const gain = priced ? data.currentValue! - data.investedTotal : null;
  const headlineValue = priced ? data.currentValue! : data.investedTotal;
  const meta = [
    data.typeLabel,
    data.symbol,
    data.quantity > 0
      ? `${data.quantity}${data.quantityUnit ? ` ${data.quantityUnit}` : ''}`
      : null,
    data.status === 'closed' ? 'Closed' : null,
    data.excludeFromTotal ? 'Not in net worth' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
    >
      <View className="items-center px-6 pb-2 pt-6">
        <IconSquare icon={INVEST.icon} color={INVEST.color} size={56} />
        <Text className="mt-3 text-[13px] text-secondary dark:text-secondary-dark">
          {priced ? 'Current value' : 'Invested'}
        </Text>
        <Text
          className="text-[34px] font-bold tabular-nums text-label dark:text-label-dark"
          style={{ letterSpacing: -0.6 }}
        >
          {mask(rsWhole(headlineValue))}
        </Text>
        {priced && gain !== null ? (
          <Text className="mt-0.5 text-[15px] text-secondary dark:text-secondary-dark">
            <Text
              className={`text-[15px] font-semibold ${
                data.hideValue
                  ? 'text-secondary dark:text-secondary-dark'
                  : gain >= 0
                  ? 'text-positive dark:text-positive-dark'
                  : 'text-negative dark:text-negative-dark'
              }`}
            >
              {mask(rsWhole(gain, { sign: true }))}
            </Text>{' '}
            on {mask(rsWhole(data.investedTotal))}
          </Text>
        ) : (
          <Text className="mt-0.5 text-[15px] text-secondary dark:text-secondary-dark">
            Set a current value to see gain or loss
          </Text>
        )}
        <Text
          className="mt-1 text-center text-[13px] text-secondary dark:text-secondary-dark"
          numberOfLines={2}
        >
          {meta}
          {data.currentValueUpdatedAt
            ? ` · valued ${friendlyDate(data.currentValueUpdatedAt)}`
            : ''}
        </Text>
        {data.dividendsReceived > 0 ? (
          <Text className="mt-1 text-[13px] text-secondary dark:text-secondary-dark">
            {mask(rsWhole(data.dividendsReceived))} in dividends to date
          </Text>
        ) : null}
      </View>

      {data.status === 'open' ? (
        <View className="flex-row flex-wrap justify-center gap-2 px-4 pt-3">
          <Chip
            label="Buy more"
            selected={panel === 'buy'}
            onPress={() => openPanel('buy')}
          />
          <Chip
            label="Sell"
            selected={panel === 'sell'}
            onPress={() => openPanel('sell')}
          />
          <Chip
            label="Dividend"
            selected={panel === 'dividend'}
            onPress={() => openPanel('dividend')}
          />
          <Chip
            label={priced ? 'Update value' : 'Set value'}
            selected={panel === 'value'}
            onPress={() => openPanel('value')}
          />
        </View>
      ) : null}

      {panel === 'buy' || panel === 'sell' || panel === 'dividend' ? (
        <View>
          <GroupLabel>
            {panel === 'buy'
              ? 'Buy more'
              : panel === 'sell'
              ? 'Sell'
              : 'Dividend'}
          </GroupLabel>
          <Group>
            <FieldRow
              first
              label={panel === 'sell' ? 'Proceeds' : 'Amount'}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="Rs 0"
            />
            {panel !== 'dividend' ? (
              <FieldRow
                label="Quantity"
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="decimal-pad"
                placeholder="Optional"
              />
            ) : null}
          </Group>
          <GroupLabel>
            {panel === 'buy' ? 'From account' : 'To account'}
          </GroupLabel>
          <AccountChips
            accounts={data.accounts}
            selected={accountId}
            onSelect={setAccountId}
          />
          {actionError ? <InlineError>{actionError}</InlineError> : null}
          <Button
            className="mx-4 mt-4"
            title={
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
        </View>
      ) : null}

      {panel === 'value' ? (
        <View>
          <GroupLabel>Current value</GroupLabel>
          <Group>
            <FieldRow
              first
              label="Value"
              value={valueInput}
              onChangeText={setValueInput}
              keyboardType="decimal-pad"
              placeholder="Rs 0"
            />
          </Group>
          {actionError ? <InlineError>{actionError}</InlineError> : null}
          <Button
            className="mx-4 mt-4"
            title="Save value"
            busy={actionBusy}
            disabled={!valueInput.trim()}
            onPress={() => submitAction('updateValue')}
          />
        </View>
      ) : null}

      {data.transactions.length > 0 ? (
        <>
          <GroupLabel>History</GroupLabel>
          <Group>
            {data.transactions.map((t, i) => {
              const spec = KIND_ICON[t.kind];
              return (
                <AnimatedListItem key={t.id} index={i}>
                  <Row
                    first={i === 0}
                    left={<IconSquare icon={spec.icon} color={spec.color} />}
                    title={`${KIND_LABEL[t.kind]}${
                      t.quantityDelta
                        ? ` · ${t.quantityDelta}${
                            data.quantityUnit ? ` ${data.quantityUnit}` : ''
                          }`
                        : ''
                    }`}
                    subtitle={`${
                      t.accountName ?? 'No account'
                    } · ${friendlyDate(t.date)}`}
                    value={mask(rsWhole(t.amount))}
                  />
                </AnimatedListItem>
              );
            })}
          </Group>
        </>
      ) : null}

      <GroupLabel>This holding</GroupLabel>
      <Group>
        <SwitchRow
          first
          title="Hide the value"
          subtitle="Masks the figures for this holding"
          value={data.hideValue}
          onValueChange={() => toggleFlag('hideValue')}
        />
        <SwitchRow
          title="Leave out of net worth"
          value={data.excludeFromTotal}
          onValueChange={() => toggleFlag('excludeFromTotal')}
        />
      </Group>
      <GroupFooter>
        Buys, sells and dividends still record here, but a left-out holding
        stops counting toward totals.
      </GroupFooter>
    </ScrollView>
  );
}
