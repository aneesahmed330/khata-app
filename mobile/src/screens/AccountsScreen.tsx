import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { Landmark } from 'lucide-react-native';
import { apiFetch, peekCache } from '../lib/api';
import { MASK, rsWhole, useHideAmounts } from '../lib/money';
import { tint } from '../lib/colors';
import { useAppearance } from '../lib/appearance';
import { AppText as Text } from '../components/ui/AppText';
import { SkeletonList } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import {
  DoubleRule,
  Group,
  GroupFooter,
  GroupLabel,
  IconSquare,
  Row,
  accountSpec,
  useIsDark,
} from '../components/ui/Kit';

interface Account {
  id: string;
  name: string;
  balance: number;
  type?: string;
  hideBalance?: boolean;
  excludeFromTotal?: boolean;
}

const SECTIONS: Array<{ type: string; label: string }> = [
  { type: 'bank', label: 'Banks' },
  { type: 'wallet', label: 'Wallets' },
  { type: 'cash', label: 'Cash' },
];

export function AccountsScreen({ navigation }: any) {
  const isDark = useIsDark();
  const { hidden, show } = useHideAmounts();
  const { version } = useAppearance();
  const [accounts, setAccounts] = useState<Account[] | null>(
    () => peekCache<{ accounts: Account[] }>('/api/home')?.accounts ?? null,
  );
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const home = await apiFetch<{ accounts: Account[] }>('/api/home');
      setAccounts(home.accounts);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
    return navigation.addListener('focus', () => load(true));
  }, [load, navigation]);

  const counted = (accounts ?? []).filter(a => !a.excludeFromTotal);
  const total = counted.reduce((sum, a) => sum + a.balance, 0);
  const notCounted = (accounts?.length ?? 0) - counted.length;

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
      key={version}
    >
      {accounts === null && !failed ? (
        <Group className="mt-4">
          <SkeletonList rows={4} />
        </Group>
      ) : failed && !accounts ? (
        <EmptyState
          icon={Landmark}
          title="Couldn't load accounts"
          actionLabel="Try again"
          onAction={() => load()}
        />
      ) : accounts && accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No accounts yet"
          message="Accounts are created when you add an entry that names one."
        />
      ) : (
        <>
          <View className="px-5 pb-1 pt-4">
            <Text className="text-[13px] text-secondary dark:text-secondary-dark">
              Total in accounts
            </Text>
            <View className="self-start">
              <Text className="text-[34px] font-medium tabular-nums text-label dark:text-label-dark">
                {show(rsWhole(total))}
              </Text>
              <DoubleRule className="mt-1" />
            </View>
          </View>
          {SECTIONS.map(section => {
            const rows = (accounts ?? []).filter(
              a => (a.type ?? 'bank') === section.type,
            );
            if (rows.length === 0) return null;
            return (
              <React.Fragment key={section.type}>
                <GroupLabel>{section.label}</GroupLabel>
                <Group>
                  {rows.map((a, i) => {
                    const spec = accountSpec(a.type, a.name);
                    const masked = a.hideBalance || hidden;
                    return (
                      <Row
                        key={a.id}
                        first={i === 0}
                        left={
                          <IconSquare icon={spec.icon} color={spec.color} />
                        }
                        title={a.name}
                        subtitle={
                          a.excludeFromTotal
                            ? 'Not counted in total'
                            : undefined
                        }
                        value={masked ? MASK : rsWhole(a.balance)}
                        valueClassName={
                          a.balance < 0 && !masked
                            ? 'text-negative dark:text-negative-dark'
                            : 'text-label dark:text-label-dark'
                        }
                        chevron
                        onPress={() =>
                          navigation.navigate('AccountDetail', { id: a.id })
                        }
                      />
                    );
                  })}
                </Group>
              </React.Fragment>
            );
          })}
          {notCounted > 0 ? (
            <GroupFooter>
              {notCounted} account{notCounted === 1 ? '' : 's'} not counted in
              the total.
            </GroupFooter>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
