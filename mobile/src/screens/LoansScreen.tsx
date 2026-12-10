import React, { useCallback, useEffect, useState } from 'react';
import { View, FlatList, RefreshControl } from 'react-native';
import { HandCoins } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { apiFetch, ApiError } from '../lib/api';
import { rsWhole, useHideAmounts } from '../lib/money';
import { negative, positive, secondary, tint } from '../lib/colors';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { AnimatedListItem } from '../components/AnimatedListItem';
import {
  Button,
  Group,
  GroupFooter,
  ProgressBar,
  Row,
  Segmented,
  useIsDark,
} from '../components/ui/Kit';

interface Loan {
  id: string;
  personName: string;
  direction: 'given' | 'taken';
  principal: number;
  outstanding: number;
  status: 'open' | 'settled';
  excludeFromTotal: boolean;
}

interface Position {
  owedToYou: number;
  youOwe: number;
  net: number;
}

interface LoansData {
  loans: Loan[];
  position: Position;
  excludedCount: number;
}

type LoanTab = 'open' | 'settled';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function Initials({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <View
      className="items-center justify-center rounded-full bg-fill dark:bg-fill-dark"
      style={{ width: size, height: size }}
    >
      <Text
        className="font-semibold text-[#3A3A3C] dark:text-[#D1D1D6]"
        style={{ fontSize: size * 0.39 }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

// Primitive props + one hoisted onPress(id) so memo() can skip unchanged rows.
const LoanRow = React.memo(function LoanRowImpl({
  id,
  personName,
  theyOweYou,
  principal,
  outstanding,
  status,
  excludeFromTotal,
  first,
  last,
  onPress,
}: {
  id: string;
  personName: string;
  theyOweYou: boolean;
  principal: number;
  outstanding: number;
  status: 'open' | 'settled';
  excludeFromTotal: boolean;
  first: boolean;
  last: boolean;
  onPress: (id: string) => void;
}) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const settled = status === 'settled';
  const repaidPct =
    principal > 0
      ? Math.min(
          Math.max(((principal - outstanding) / principal) * 100, 0),
          100,
        )
      : 0;
  const barColor = settled
    ? secondary(isDark)
    : theyOweYou
    ? positive(isDark)
    : negative(isDark);
  const amountClass = settled
    ? 'text-secondary dark:text-secondary-dark'
    : theyOweYou
    ? 'text-positive dark:text-positive-dark'
    : 'text-negative dark:text-negative-dark';
  const meta = [
    theyOweYou ? 'owes you' : 'you owe',
    settled
      ? 'settled'
      : repaidPct === 0
      ? 'new'
      : `${Math.round(repaidPct)}% ${theyOweYou ? 'back' : 'paid'}`,
    excludeFromTotal ? 'not counted' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const handlePress = useCallback(() => onPress(id), [onPress, id]);

  return (
    <View
      className={`mx-4 overflow-hidden bg-surface dark:bg-surface-dark ${
        first ? 'rounded-t-xl' : ''
      } ${last ? 'rounded-b-xl' : ''}`}
    >
      <Row
        first={first}
        minHeight={72}
        onPress={handlePress}
        chevron
        left={<Initials name={personName} />}
        title={
          <View className="gap-1.5">
            <View className="flex-row items-baseline justify-between gap-2">
              <Text
                className="min-w-0 flex-1 text-[17px] text-label dark:text-label-dark"
                numberOfLines={1}
              >
                {personName}
              </Text>
              <Text className={`text-[17px] tabular-nums ${amountClass}`}>
                {show(rsWhole(outstanding))}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <View className="flex-1">
                <ProgressBar pct={repaidPct} color={barColor} />
              </View>
              <Text
                className="text-[12px] text-secondary dark:text-secondary-dark"
                numberOfLines={1}
              >
                {meta}
              </Text>
            </View>
          </View>
        }
      />
    </View>
  );
});

function keyExtractor(item: Loan): string {
  return item.id;
}

export function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className: string;
}) {
  return (
    <View className="flex-1 gap-0.5">
      <Text className="text-[13px] text-secondary dark:text-secondary-dark">
        {label}
      </Text>
      <Text
        className={`text-[20px] font-semibold tabular-nums ${className}`}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

export function LoansScreen({ navigation }: { navigation: any }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [data, setData] = useState<LoansData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<LoanTab>('open');

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<LoansData>('/api/loans');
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

  const handleLoanPress = useCallback(
    (id: string) => navigation.navigate('LoanDetail', { id }),
    [navigation],
  );

  const visibleLoans = data ? data.loans.filter(l => l.status === tab) : [];
  const lastIndex = visibleLoans.length - 1;

  const renderItem = useCallback(
    ({ item, index }: { item: Loan; index: number }) => (
      <AnimatedListItem index={index}>
        <LoanRow
          id={item.id}
          personName={item.personName}
          theyOweYou={item.direction === 'given'}
          principal={item.principal}
          outstanding={item.outstanding}
          status={item.status}
          excludeFromTotal={item.excludeFromTotal}
          first={index === 0}
          last={index === lastIndex}
          onPress={handleLoanPress}
        />
      </AnimatedListItem>
    ),
    [handleLoanPress, lastIndex],
  );

  if (loading) {
    return (
      <View className="flex-1 bg-grouped pt-4 dark:bg-grouped-dark">
        <Group>
          <SkeletonList rows={1} />
        </Group>
        <Group className="mt-6">
          <SkeletonList rows={4} />
        </Group>
      </View>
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

  const { loans, position, excludedCount } = data;
  const net = position.net;
  const openCount = loans.filter(l => l.status === 'open').length;
  const settledCount = loans.length - openCount;

  return (
    <FlatList
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
      data={visibleLoans}
      keyExtractor={keyExtractor}
      ListHeaderComponent={
        <View className="mb-4">
          <Group>
            <View className="flex-row gap-3 p-4">
              <Stat
                label="Owed to you"
                value={show(rsWhole(position.owedToYou, { prefix: false }))}
                className="text-positive dark:text-positive-dark"
              />
              <Stat
                label="You owe"
                value={show(rsWhole(position.youOwe, { prefix: false }))}
                className="text-negative dark:text-negative-dark"
              />
              <Stat
                label="Net"
                value={show(rsWhole(net, { sign: true, prefix: false }))}
                className="text-label dark:text-label-dark"
              />
            </View>
          </Group>
          {excludedCount > 0 ? (
            <GroupFooter>
              {excludedCount} {excludedCount === 1 ? 'loan is' : 'loans are'}{' '}
              left out of net worth.
            </GroupFooter>
          ) : null}
          <Segmented
            className="mx-4 mt-6"
            options={[
              { value: 'open', label: `Open · ${openCount}` },
              { value: 'settled', label: `Settled · ${settledCount}` },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
      }
      ListEmptyComponent={
        loans.length === 0 ? (
          <EmptyState
            icon={HandCoins}
            title="No loans yet"
            message="Lend or borrow, and it'll show up here."
            actionLabel="Add a loan"
            onAction={() => navigation.navigate('AddTab')}
          />
        ) : (
          <EmptyState
            icon={HandCoins}
            title={tab === 'open' ? 'No open loans' : 'No settled loans'}
            message={
              tab === 'open'
                ? 'Everything is settled up.'
                : 'Settled loans will show up here.'
            }
          />
        )
      }
      renderItem={renderItem}
    />
  );
}
