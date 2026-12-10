import React, { useCallback, useEffect, useState } from 'react';
import { View, FlatList, RefreshControl } from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HandCoins, ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { apiFetch, ApiError } from '../lib/api';
import { Card } from '../components/ui/Card';
import { PageTitle, SectionLabel } from '../components/ui/Typography';
import { StatTile } from '../components/ui/StatTile';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { useAccent } from '../lib/accent';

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

// Ported from expense-tracker/lib/format.ts. PKR uses lakh/crore grouping —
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

// Primitive props (not the whole `loan` object) + a stable `onPress(id)`
// hoisted at the list root, per the list-performance skill's item-memo and
// callbacks rules — lets memo() actually skip re-rendering rows whose values
// haven't changed instead of comparing a new `loan` object reference every render.
const LoanRow = React.memo(function LoanRowImpl({
  id,
  personName,
  theyOweYou,
  principal,
  outstanding,
  status,
  excludeFromTotal,
  onPress,
}: {
  id: string;
  personName: string;
  theyOweYou: boolean;
  principal: number;
  outstanding: number;
  status: 'open' | 'settled';
  excludeFromTotal: boolean;
  onPress: (id: string) => void;
}) {
  const settled = status === 'settled';
  const badgeColor = settled ? '#a3a3a3' : theyOweYou ? '#059669' : '#dc2626';
  const Icon = theyOweYou ? ArrowDownLeft : ArrowUpRight;
  const repaidPct =
    principal > 0
      ? Math.min(
          Math.max(((principal - outstanding) / principal) * 100, 0),
          100,
        )
      : 0;
  const handlePress = useCallback(() => onPress(id), [onPress, id]);

  return (
    <AnimatedPressable onPress={handlePress} className="active:opacity-70">
      <Card className="px-4 py-3.5">
        <View className="flex-row items-center justify-between">
          <View className="min-w-0 flex-1 flex-row items-center gap-3">
            <View
              className="size-9 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: `${badgeColor}1a` }}
            >
              <Icon size={16} color={badgeColor} strokeWidth={2} />
            </View>
            <View className="min-w-0 flex-1">
              <Text
                className="text-[15px] font-medium text-neutral-900 dark:text-neutral-50"
                numberOfLines={1}
              >
                {personName}
              </Text>
              <View className="mt-0.5 flex-row items-center gap-1.5">
                <Text className="text-xs text-neutral-400 dark:text-neutral-500">
                  {theyOweYou ? 'Owes you' : 'You owe'}
                </Text>
                {settled ? (
                  <View className="rounded-full bg-neutral-100 px-1.5 py-0.5 dark:bg-zinc-800">
                    <Text className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      Settled
                    </Text>
                  </View>
                ) : null}
                {excludeFromTotal ? (
                  <View className="rounded-full bg-neutral-100 px-1.5 py-0.5 dark:bg-zinc-800">
                    <Text className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      not counted
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
          <Text
            className={`ml-2 text-[15px] font-semibold ${
              settled
                ? 'text-neutral-400 dark:text-neutral-500'
                : theyOweYou
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatPKRWhole(outstanding)}
          </Text>
        </View>
        {!settled && principal > 0 ? (
          <View className="mt-3 h-1 w-full rounded-full bg-neutral-100 dark:bg-zinc-800">
            <View
              style={{ width: `${repaidPct}%`, backgroundColor: badgeColor }}
              className="h-1 rounded-full"
            />
          </View>
        ) : null}
      </Card>
    </AnimatedPressable>
  );
});

// Hoisted to module scope, not re-created per render — FlatList's
// virtualization relies on stable component/function references
// (list-performance-function-references).
function keyExtractor(item: Loan): string {
  return item.id;
}

function Separator() {
  return <View className="h-2" />;
}

type LoanTab = 'open' | 'settled';

function LoanTabs({
  active,
  openCount,
  settledCount,
  onChange,
}: {
  active: LoanTab;
  openCount: number;
  settledCount: number;
  onChange: (tab: LoanTab) => void;
}) {
  const { color } = useAccent();
  const tabs: { key: LoanTab; label: string; count: number }[] = [
    { key: 'open', label: 'Open', count: openCount },
    { key: 'settled', label: 'Settled', count: settledCount },
  ];
  return (
    <View className="flex-row gap-0.5 rounded-xl border border-neutral-200 bg-neutral-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-800">
      {tabs.map(t => {
        const isActive = t.key === active;
        return (
          <AnimatedPressable
            key={t.key}
            onPress={() => onChange(t.key)}
            className="flex-1 rounded-[10px] py-2 active:opacity-70"
            style={isActive ? { backgroundColor: color } : undefined}
          >
            <Text
              className={`text-center text-[14px] font-medium ${
                isActive
                  ? 'text-white'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {t.label} · {t.count}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

export function LoansScreen({ navigation }: { navigation: any }) {
  const insets = useSafeAreaInsets();
  const { color } = useAccent();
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

  // One stable callback for the whole list — rows call it with their own id
  // instead of each row creating its own onPress closure (list-performance
  // skill's "hoist callbacks to the root of lists" rule).
  const handleLoanPress = useCallback(
    (id: string) => navigation.navigate('LoanDetail', { id }),
    [navigation],
  );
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
          onPress={handleLoanPress}
        />
      </AnimatedListItem>
    ),
    [handleLoanPress],
  );

  if (loading) {
    return (
      <View
        className="flex-1 bg-white dark:bg-zinc-950"
        style={{ paddingTop: insets.top }}
      >
        <View className="px-6 pb-2 pt-4">
          <PageTitle>Loans</PageTitle>
        </View>
        <View className="px-6">
          <SkeletonCard height={110} />
        </View>
        <SkeletonList />
      </View>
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
          style={{ backgroundColor: color }}
        >
          <Text className="text-sm font-semibold text-white">Retry</Text>
        </AnimatedPressable>
      </View>
    );
  }

  const { loans, position, excludedCount } = data;
  const net = position.net;
  const openLoans = loans.filter(l => l.status === 'open');
  const settledLoans = loans.filter(l => l.status === 'settled');
  const visibleLoans = tab === 'open' ? openLoans : settledLoans;

  return (
    <View
      className="flex-1 bg-white dark:bg-zinc-950"
      style={{ paddingTop: insets.top }}
    >
      <View className="px-6 pb-2 pt-4">
        <PageTitle>Loans</PageTitle>
      </View>
      <FlatList
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 32,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
          />
        }
        data={visibleLoans}
        keyExtractor={keyExtractor}
        ListHeaderComponent={
          <View className="mb-5">
            <SectionLabel
              meta={
                excludedCount > 0 ? `${excludedCount} not counted` : undefined
              }
            >
              Position
            </SectionLabel>
            <Card className="flex-row divide-x divide-neutral-100 dark:divide-zinc-800">
              <StatTile
                label="Owed to you"
                value={formatPKRWhole(position.owedToYou)}
                toneClassName="text-emerald-600 dark:text-emerald-400"
              />
              <StatTile
                label="You owe"
                value={formatPKRWhole(position.youOwe)}
                toneClassName="text-red-600 dark:text-red-400"
              />
              <StatTile
                label="Net"
                value={`${net < 0 ? '−' : '+'}${formatPKRWhole(Math.abs(net))}`}
                toneClassName={
                  net < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }
              />
            </Card>

            <View className="mt-5">
              <LoanTabs
                active={tab}
                openCount={openLoans.length}
                settledCount={settledLoans.length}
                onChange={setTab}
              />
            </View>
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
        ItemSeparatorComponent={Separator}
        renderItem={renderItem}
      />
    </View>
  );
}
