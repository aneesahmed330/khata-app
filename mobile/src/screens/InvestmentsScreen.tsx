import React, { useCallback, useEffect, useState } from 'react';
import { View, FlatList, RefreshControl } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrendingUp } from 'lucide-react-native';
import { useAccent } from '../lib/accent';
import { Card } from '../components/ui/Card';
import { PageTitle, Caption } from '../components/ui/Typography';
import { StatTile } from '../components/ui/StatTile';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { apiFetch, ApiError } from '../lib/api';

interface Holding {
  id: string;
  name: string;
  typeLabel: string;
  investedTotal: number;
  currentValue?: number;
  quantity: number;
  quantityUnit?: string;
  hideValue: boolean;
  excludeFromTotal: boolean;
}

interface InvestmentsData {
  holdings: Holding[];
  invested: number;
  valued: number;
  gain: number;
}

// Ported from lib/format.ts (web app). PKR uses lakh/crore grouping —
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

function HoldingRow({
  holding,
  onPress,
}: {
  holding: Holding;
  onPress: () => void;
}) {
  const priced = holding.currentValue !== undefined;
  const gain = priced ? holding.currentValue! - holding.investedTotal : null;

  return (
    <Card>
      <AnimatedPressable
        onPress={onPress}
        className="flex-row items-center justify-between px-4 py-3.5 active:opacity-70"
      >
        <View className="min-w-0 flex-1 pr-3">
          <View className="flex-row items-center gap-1.5">
            <Text
              className="flex-shrink text-sm text-neutral-900 dark:text-neutral-50"
              numberOfLines={1}
            >
              {holding.name}
            </Text>
            {holding.excludeFromTotal ? (
              <View className="rounded-full bg-neutral-200 px-2 py-0.5 dark:bg-zinc-800">
                <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
                  not counted
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500"
            numberOfLines={1}
          >
            {holding.typeLabel}
            {holding.quantity > 0
              ? ` · ${holding.quantity}${
                  holding.quantityUnit ? ` ${holding.quantityUnit}` : ''
                }`
              : ''}
          </Text>
        </View>
        <View className="shrink-0 items-end">
          <Text className="text-sm font-semibold text-neutral-900 dark:text-neutral-50">
            {holding.hideValue
              ? '••••••'
              : formatPKRWhole(holding.currentValue ?? holding.investedTotal)}
          </Text>
          {gain !== null && !holding.hideValue ? (
            <Text
              className={`text-[13px] font-medium ${
                gain >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {gain >= 0 ? '+' : ''}
              {formatPKRWhole(gain)}
            </Text>
          ) : null}
        </View>
      </AnimatedPressable>
    </Card>
  );
}

export function InvestmentsScreen({ navigation }: { navigation: any }) {
  const insets = useSafeAreaInsets();
  const { color } = useAccent();
  const [data, setData] = useState<InvestmentsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<InvestmentsData>('/api/investments');
      setData(result);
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

  // Refresh whenever this screen regains focus (e.g. coming back from
  // NewInvestment or InvestmentDetail after a mutation).
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => load());
    return unsubscribe;
  }, [navigation, load]);

  if (loading) {
    return (
      <View
        className="flex-1 bg-white dark:bg-zinc-950"
        style={{ paddingTop: insets.top }}
      >
        <View className="px-6 pt-4 pb-2">
          <PageTitle>Investments</PageTitle>
        </View>
        <View className="px-6 pt-2">
          <SkeletonCard height={110} />
        </View>
        <View className="mt-2">
          <SkeletonList />
        </View>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View
        className="flex-1 items-center justify-center bg-white px-6 dark:bg-zinc-950"
        style={{ paddingTop: insets.top }}
      >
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

  const { holdings, invested, valued, gain } = data;
  const hasAnyCurrentValue = holdings.some(
    h => !h.excludeFromTotal && h.currentValue !== undefined,
  );
  const excludedCount = holdings.filter(h => h.excludeFromTotal).length;

  return (
    <View
      className="flex-1 bg-white dark:bg-zinc-950"
      style={{ paddingTop: insets.top }}
    >
      <View className="flex-row items-center justify-between px-6 pt-4 pb-2">
        <View>
          <PageTitle>Investments</PageTitle>
          <Caption>
            {holdings.length} holding{holdings.length === 1 ? '' : 's'}
            {excludedCount > 0 ? ` · ${excludedCount} not counted` : ''}
          </Caption>
        </View>
        <AnimatedPressable
          onPress={() => navigation.navigate('NewInvestment')}
          className="size-10 items-center justify-center rounded-full active:opacity-80"
          style={{ backgroundColor: color }}
        >
          <Text className="text-xl font-bold text-white">+</Text>
        </AnimatedPressable>
      </View>

      <FlatList
        data={holdings}
        keyExtractor={h => h.id}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 32,
          gap: 8,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
          />
        }
        ListHeaderComponent={
          holdings.length > 0 ? (
            <Card className="mb-4">
              <View className="flex-row divide-x divide-neutral-200 dark:divide-zinc-800">
                <StatTile
                  label="Invested"
                  value={`Rs ${formatPKRWhole(invested)}`}
                />
                <StatTile
                  label={hasAnyCurrentValue ? 'Current value' : 'Invested'}
                  value={`Rs ${formatPKRWhole(valued)}`}
                />
              </View>
              <View className="border-t border-neutral-200 px-3.5 py-2.5 dark:border-zinc-800">
                {hasAnyCurrentValue ? (
                  <Text
                    className={`text-xs font-medium ${
                      gain >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {gain >= 0 ? '+' : ''}
                    {formatPKRWhole(gain)} overall
                  </Text>
                ) : (
                  <Caption>
                    Update a holding's current value to see gain/loss.
                  </Caption>
                )}
              </View>
            </Card>
          ) : null
        }
        renderItem={({ item, index }) => (
          <AnimatedListItem index={index}>
            <HoldingRow
              holding={item}
              onPress={() =>
                navigation.navigate('InvestmentDetail', { id: item.id })
              }
            />
          </AnimatedListItem>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={TrendingUp}
            title="No investments yet"
            message="Track stocks, funds, gold, or anything else you hold."
            actionLabel="Add an investment"
            onAction={() => navigation.navigate('NewInvestment')}
          />
        }
      />
    </View>
  );
}
