import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import { View, FlatList, RefreshControl } from 'react-native';
import { Plus, TrendingUp } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { apiFetch, ApiError } from '../lib/api';
import { MASK, rsWhole, useHideAmounts } from '../lib/money';
import { tint } from '../lib/colors';
import {
  Button,
  Group,
  GroupFooter,
  IconSquare,
  Row,
  categorySpec,
  useIsDark,
} from '../components/ui/Kit';
import { Stat } from './LoansScreen';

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

const INVEST = categorySpec('invest');

function gainClass(gain: number) {
  return gain >= 0
    ? 'text-positive dark:text-positive-dark'
    : 'text-negative dark:text-negative-dark';
}

function HoldingRow({
  holding,
  first,
  last,
  onPress,
}: {
  holding: Holding;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { show } = useHideAmounts();
  const priced = holding.currentValue !== undefined;
  const gain = priced ? holding.currentValue! - holding.investedTotal : null;
  const subtitle = [
    holding.typeLabel,
    holding.quantity > 0
      ? `${holding.quantity}${
          holding.quantityUnit ? ` ${holding.quantityUnit}` : ''
        }`
      : null,
    holding.excludeFromTotal ? 'not counted' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const mask = (text: string) => (holding.hideValue ? MASK : show(text));

  return (
    <View
      className={`mx-4 overflow-hidden bg-surface dark:bg-surface-dark ${
        first ? 'rounded-t-xl' : ''
      } ${last ? 'rounded-b-xl' : ''}`}
    >
      <Row
        first={first}
        onPress={onPress}
        chevron
        left={<IconSquare icon={INVEST.icon} color={INVEST.color} />}
        title={holding.name}
        subtitle={subtitle}
        value={mask(rsWhole(holding.currentValue ?? holding.investedTotal))}
        valueSub={
          gain !== null ? (
            <Text
              className={`mt-0.5 text-[13px] tabular-nums ${
                holding.hideValue
                  ? 'text-secondary dark:text-secondary-dark'
                  : gainClass(gain)
              }`}
            >
              {mask(rsWhole(gain, { sign: true }))}
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}

export function InvestmentsScreen({ navigation }: { navigation: any }) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [data, setData] = useState<InvestmentsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <AnimatedPressable
          onPress={() => navigation.navigate('NewInvestment')}
          hitSlop={10}
          accessibilityLabel="Add investment"
        >
          <Plus size={24} color={tint(isDark)} strokeWidth={2.2} />
        </AnimatedPressable>
      ),
    });
  }, [navigation, isDark]);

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

  // Refetch after returning from NewInvestment / InvestmentDetail mutations.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => load());
    return unsubscribe;
  }, [navigation, load]);

  if (loading && !data) {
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

  const { holdings, invested, valued, gain } = data;
  const hasAnyCurrentValue = holdings.some(
    h => !h.excludeFromTotal && h.currentValue !== undefined,
  );
  const excludedCount = holdings.filter(h => h.excludeFromTotal).length;
  const lastIndex = holdings.length - 1;

  return (
    <FlatList
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentInsetAdjustmentBehavior="automatic"
      data={holdings}
      keyExtractor={h => h.id}
      contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
      ListHeaderComponent={
        holdings.length > 0 ? (
          <View className="mb-6">
            <Group>
              <View className="flex-row gap-3 p-4">
                <Stat
                  label="Invested"
                  value={show(rsWhole(invested, { prefix: false }))}
                  className="text-label dark:text-label-dark"
                />
                <Stat
                  label="Current value"
                  value={
                    hasAnyCurrentValue
                      ? show(rsWhole(valued, { prefix: false }))
                      : '—'
                  }
                  className="text-label dark:text-label-dark"
                />
                <Stat
                  label="Gain"
                  value={
                    hasAnyCurrentValue
                      ? show(rsWhole(gain, { sign: true, prefix: false }))
                      : '—'
                  }
                  className={
                    hasAnyCurrentValue
                      ? gainClass(gain)
                      : 'text-secondary dark:text-secondary-dark'
                  }
                />
              </View>
            </Group>
            <GroupFooter>
              {holdings.length} holding{holdings.length === 1 ? '' : 's'}
              {excludedCount > 0 ? ` · ${excludedCount} not counted` : ''}
              {hasAnyCurrentValue
                ? ''
                : " · update a holding's current value to see gain or loss"}
            </GroupFooter>
          </View>
        ) : null
      }
      renderItem={({ item, index }) => (
        <AnimatedListItem index={index}>
          <HoldingRow
            holding={item}
            first={index === 0}
            last={index === lastIndex}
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
  );
}
