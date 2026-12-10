import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChartPie } from 'lucide-react-native';
import { useAuth } from '../lib/AuthContext';
import { apiFetch, ApiError } from '../lib/api';
import { savedThemePref, useTheme, type ThemePref } from '../lib/theme';
import { useFontScale, FONT_SIZE_PRESETS } from '../lib/fontScale';
import { rsWhole, useHideAmounts, MASK } from '../lib/money';
import { tint } from '../lib/colors';
import { AppText as Text } from '../components/ui/AppText';
import { SkeletonList } from '../components/ui/Skeleton';
import {
  Avatar,
  Button,
  Group,
  GroupFooter,
  GroupLabel,
  IconSquare,
  LargeTitle,
  Row,
  Segmented,
  SwitchRow,
  accountSpec,
  categorySpec,
  useIsDark,
} from '../components/ui/Kit';

interface SettingsData {
  accountsCount: number;
  categoriesCount: number;
  peopleCount: number;
  countLoansInNetWorth: boolean;
  countInvestmentsInNetWorth: boolean;
  name: string;
  email: string;
  avatar: string | null;
}

interface Account {
  id: string;
  name: string;
  balance: number;
  type?: string;
  hideBalance?: boolean;
}

interface HomeData {
  netWorth: { total: number };
  accounts: Account[];
}

type NetWorthField = 'loans' | 'investments';

const THEME_OPTIONS: Array<{ value: ThemePref; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Auto' },
];

const LOAN_ICON = categorySpec('loan');
const INVEST_ICON = categorySpec('invest');

export function SettingsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const isDark = useIsDark();
  const { logout } = useAuth();
  const { setTheme } = useTheme();
  const { fontSizeKey, setFontSize } = useFontScale();
  const { hidden, setHidden, show } = useHideAmounts();

  const [themePref, setThemePref] = useState<ThemePref>('system');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<SettingsData | null>(null);
  const [home, setHome] = useState<HomeData | null>(null);
  const [netWorthError, setNetWorthError] = useState<
    Partial<Record<NetWorthField, string>>
  >({});

  useEffect(() => {
    savedThemePref().then(setThemePref);
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    const [settings, homeData] = await Promise.allSettled([
      apiFetch<SettingsData>('/api/settings'),
      apiFetch<HomeData>('/api/home'),
    ]);
    setData(settings.status === 'fulfilled' ? settings.value : null);
    setHome(homeData.status === 'fulfilled' ? homeData.value : null);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
    return navigation.addListener('focus', () => load(true));
  }, [load, navigation]);

  function changeTheme(next: ThemePref) {
    setThemePref(next);
    setTheme(next);
  }

  async function toggleNetWorthField(field: NetWorthField, next: boolean) {
    if (!data) return;
    const key =
      field === 'loans' ? 'countLoansInNetWorth' : 'countInvestmentsInNetWorth';
    const previous = data[key];

    setData({ ...data, [key]: next });
    setNetWorthError(prev => ({ ...prev, [field]: undefined }));

    try {
      await apiFetch('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ field, value: next }),
      });
    } catch (err) {
      setData(prev => (prev ? { ...prev, [key]: previous } : prev));
      setNetWorthError(prev => ({
        ...prev,
        [field]: err instanceof ApiError ? err.message : "Couldn't save that.",
      }));
    }
  }

  const netWorthNote = netWorthError.loans ?? netWorthError.investments;

  return (
    <ScrollView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={tint(isDark)}
          colors={[tint(isDark)]}
        />
      }
    >
      <LargeTitle title="More" top={insets.top} />

      <Group className="mt-3">
        <Row
          first
          minHeight={72}
          chevron
          onPress={() =>
            navigation.navigate('Profile', {
              name: data?.name ?? '',
              avatar: data?.avatar ?? null,
              email: data?.email ?? '',
            })
          }
          left={<Avatar name={data?.name || data?.email} uri={data?.avatar} />}
          title={
            <Text className="text-[20px] font-semibold text-label dark:text-label-dark" numberOfLines={1}>
              {data?.name || data?.email || 'Your khata'}
            </Text>
          }
          subtitle={
            home ? `Net worth ${show(rsWhole(home.netWorth.total))}` : data?.email
          }
        />
      </Group>

      <GroupLabel>Accounts</GroupLabel>
      {loading ? (
        <Group>
          <SkeletonList rows={3} />
        </Group>
      ) : home && home.accounts.length > 0 ? (
        <Group>
          {home.accounts.map((a, i) => {
            const spec = accountSpec(a.type);
            return (
              <Row
                key={a.id}
                first={i === 0}
                left={<IconSquare icon={spec.icon} color={spec.color} />}
                title={a.name}
                value={a.hideBalance ? MASK : show(rsWhole(a.balance))}
                valueClassName={
                  a.balance < 0 && !a.hideBalance && !hidden
                    ? 'text-negative dark:text-negative-dark'
                    : 'text-secondary dark:text-secondary-dark'
                }
                chevron
                onPress={() =>
                  navigation.navigate('AccountDetail', { id: a.id })
                }
              />
            );
          })}
        </Group>
      ) : (
        <Group>
          <Row
            first
            minHeight={50}
            title={home ? 'No accounts yet' : "Couldn't load accounts"}
            right={
              home ? null : (
                <Text
                  className="text-[17px]"
                  style={{ color: tint(isDark) }}
                  onPress={() => load()}
                >
                  Retry
                </Text>
              )
            }
          />
        </Group>
      )}

      <Group className="mt-8">
        <Row
          first
          minHeight={50}
          left={<IconSquare icon={LOAN_ICON.icon} color={LOAN_ICON.color} />}
          title="Loans"
          chevron
          onPress={() => navigation.navigate('Loans')}
        />
        <Row
          minHeight={50}
          left={
            <IconSquare icon={INVEST_ICON.icon} color={INVEST_ICON.color} />
          }
          title="Investments"
          chevron
          onPress={() => navigation.navigate('Investments')}
        />
        <Row
          minHeight={50}
          left={<IconSquare icon={ChartPie} color="#FF9500" />}
          title="Budgets"
          chevron
          onPress={() => navigation.navigate('Budgets')}
        />
      </Group>

      <GroupLabel>Preferences</GroupLabel>
      <Group>
        <Row
          first
          minHeight={50}
          title="Appearance"
          right={
            <Segmented
              className="w-[180px]"
              options={THEME_OPTIONS}
              value={themePref}
              onChange={changeTheme}
            />
          }
        />
        <SwitchRow
          title="Hide amounts"
          subtitle="Masks money across the app"
          value={hidden}
          onValueChange={setHidden}
        />
        {data ? (
          <>
            <SwitchRow
              title="Count loans in net worth"
              value={data.countLoansInNetWorth}
              onValueChange={next => toggleNetWorthField('loans', next)}
            />
            <SwitchRow
              title="Count investments in net worth"
              value={data.countInvestmentsInNetWorth}
              onValueChange={next => toggleNetWorthField('investments', next)}
            />
          </>
        ) : null}
      </Group>
      {netWorthNote ? (
        <Text className="px-5 pt-1.5 text-[13px] text-negative dark:text-negative-dark">
          {netWorthNote}
        </Text>
      ) : data ? (
        <GroupFooter>
          Lent/borrowed money and holdings count toward your total assets when
          on.
        </GroupFooter>
      ) : null}

      <GroupLabel>Text size</GroupLabel>
      <View className="mx-4">
        <Segmented
          options={FONT_SIZE_PRESETS.map(p => ({
            value: p.key,
            label: p.label,
          }))}
          value={fontSizeKey}
          onChange={setFontSize}
        />
      </View>

      {data ? (
        <GroupFooter>
          {data.accountsCount} accounts · {data.categoriesCount} categories ·{' '}
          {data.peopleCount} people
        </GroupFooter>
      ) : null}

      <Group className="mt-8">
        <Button title="Log out" variant="destructive" onPress={logout} />
      </Group>
    </ScrollView>
  );
}
