import React, { useCallback, useEffect, useState } from 'react';
import { View, Switch, ScrollView, RefreshControl } from 'react-native';
import { Check } from 'lucide-react-native';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../lib/AuthContext';
import { apiFetch, ApiError } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useAccent, ACCENT_PRESETS } from '../lib/accent';
import { useFontScale, FONT_SIZE_PRESETS } from '../lib/fontScale';
import { Card } from '../components/ui/Card';
import { PageTitle, SectionLabel } from '../components/ui/Typography';
import { SkeletonList } from '../components/ui/Skeleton';
import { AppText as Text } from '../components/ui/AppText';

function AccentSwatches() {
  const { accentKey, setAccent } = useAccent();
  return (
    <Card className="flex-row gap-2 p-4">
      {ACCENT_PRESETS.map(preset => {
        const isSelected = preset.key === accentKey;
        return (
          <AnimatedPressable
            key={preset.key}
            onPress={() => setAccent(preset.key)}
            accessibilityLabel={preset.label}
            className="aspect-square flex-1 items-center justify-center rounded-full"
            style={{ backgroundColor: preset.color }}
          >
            {isSelected ? (
              <Check size={18} color="#fff" strokeWidth={2.5} />
            ) : null}
          </AnimatedPressable>
        );
      })}
    </Card>
  );
}

function TextSizePicker() {
  const { fontSizeKey, setFontSize } = useFontScale();
  const { color } = useAccent();
  return (
    <Card className="flex-row gap-2 p-2">
      {FONT_SIZE_PRESETS.map(preset => {
        const isSelected = preset.key === fontSizeKey;
        return (
          <AnimatedPressable
            key={preset.key}
            onPress={() => setFontSize(preset.key)}
            accessibilityLabel={preset.label}
            className="flex-1 items-center justify-center rounded-xl py-2.5"
            style={{
              backgroundColor: isSelected ? color : 'transparent',
            }}
          >
            <Text
              className={
                isSelected
                  ? 'font-semibold text-white'
                  : 'font-semibold text-neutral-500 dark:text-neutral-400'
              }
              style={{ fontSize: 13 * preset.scale }}
            >
              {preset.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </Card>
  );
}

const HIDE_BALANCES_KEY = 'khata:hideBalances';

interface SettingsData {
  accountsCount: number;
  categoriesCount: number;
  peopleCount: number;
  countLoansInNetWorth: boolean;
  countInvestmentsInNetWorth: boolean;
}

type NetWorthField = 'loans' | 'investments';

function StatRow({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-row items-center justify-between px-4 py-3">
      <Text className="text-neutral-700 dark:text-neutral-300">{label}</Text>
      <Text className="font-semibold text-neutral-900 dark:text-neutral-50">
        {value}
      </Text>
    </View>
  );
}

function ToggleRow({
  title,
  description,
  value,
  onValueChange,
  error,
}: {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  error?: string | null;
}) {
  const { color } = useAccent();
  return (
    <View className="flex-row items-start gap-3 px-4 py-3">
      <View className="min-w-0 flex-1">
        <Text className="text-neutral-900 dark:text-neutral-50">{title}</Text>
        <Text className="text-xs text-neutral-400 dark:text-neutral-500">
          {description}
        </Text>
        {error ? (
          <Text className="mt-1 text-xs text-red-600 dark:text-red-400">
            {error}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: color }}
      />
    </View>
  );
}

function NavRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <AnimatedPressable
      onPress={onPress}
      className="flex-row items-center justify-between px-4 py-3 active:opacity-70"
    >
      <Text className="text-neutral-900 dark:text-neutral-50">{label}</Text>
      <Text className="text-neutral-400 dark:text-neutral-500">›</Text>
    </AnimatedPressable>
  );
}

// Net-worth-inclusion toggles (loans/investments) already round-trip through
// GET/POST /api/settings below. Hide-balances is deliberately AsyncStorage-only
// for now — a device-local preference, not synced across devices — because
// syncing it means adding a field to the backend settings model and to both
// verbs of /api/settings, which is a small backend change but a real one, not
// something to slip into a UI-only pass. Theme stays client-only permanently;
// it has no backend field and needs none. Logout button below is real and
// already wired — keep it here, it's the correct home for it (matches the
// web app's Settings page).
export function SettingsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { color: accentColor } = useAccent();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<SettingsData | null>(null);

  const [hideBalances, setHideBalances] = useState(false);
  const [netWorthError, setNetWorthError] = useState<
    Partial<Record<NetWorthField, string>>
  >({});

  useEffect(() => {
    AsyncStorage.getItem(HIDE_BALANCES_KEY).then(stored => {
      setHideBalances(stored === 'true');
    });
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await apiFetch<SettingsData>('/api/settings');
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleHideBalances(next: boolean) {
    setHideBalances(next);
    await AsyncStorage.setItem(HIDE_BALANCES_KEY, String(next));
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

  return (
    <View
      className="flex-1 bg-white dark:bg-zinc-950"
      style={{ paddingTop: insets.top }}
    >
      <View className="px-6 pb-2 pt-4">
        <PageTitle>Settings</PageTitle>
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
          />
        }
      >
        {loading ? (
          <View className="mb-8">
            <SectionLabel>Overview</SectionLabel>
            <Card>
              <SkeletonList rows={3} />
            </Card>
          </View>
        ) : data ? (
          <View className="mb-8">
            <SectionLabel>Overview</SectionLabel>
            <Card className="divide-y divide-neutral-100 dark:divide-zinc-800">
              <StatRow label="Accounts" value={data.accountsCount} />
              <StatRow label="Categories" value={data.categoriesCount} />
              <StatRow label="People (loans)" value={data.peopleCount} />
            </Card>
          </View>
        ) : (
          <View className="mb-8 items-center">
            <Text className="mb-4 text-center text-neutral-400 dark:text-neutral-500">
              Couldn&apos;t load settings.
            </Text>
            <AnimatedPressable
              onPress={() => load()}
              className="rounded-xl bg-indigo-600 px-6 py-3 active:opacity-80"
            >
              <Text className="text-sm font-semibold text-white">Retry</Text>
            </AnimatedPressable>
          </View>
        )}

        <View className="mb-8">
          <SectionLabel>Preferences</SectionLabel>
          <Card className="divide-y divide-neutral-100 dark:divide-zinc-800">
            <View className="flex-row items-center justify-between px-4 py-3">
              <View>
                <Text className="text-neutral-900 dark:text-neutral-50">
                  Dark mode
                </Text>
                <Text className="text-xs text-neutral-400 dark:text-neutral-500">
                  {isDark ? 'On' : 'Off'} — matches the web app&apos;s theme
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{ true: accentColor }}
              />
            </View>
            <ToggleRow
              title="Hide balances"
              description="Masks amounts across the app"
              value={hideBalances}
              onValueChange={toggleHideBalances}
            />
            {data ? (
              <>
                <ToggleRow
                  title="Count loans"
                  description="Money lent or borrowed counts toward your total assets."
                  value={data.countLoansInNetWorth}
                  onValueChange={next => toggleNetWorthField('loans', next)}
                  error={netWorthError.loans}
                />
                <ToggleRow
                  title="Count investments"
                  description="Stocks, gold and other holdings count toward your total assets."
                  value={data.countInvestmentsInNetWorth}
                  onValueChange={next =>
                    toggleNetWorthField('investments', next)
                  }
                  error={netWorthError.investments}
                />
              </>
            ) : null}
          </Card>
        </View>

        <View className="mb-8">
          <SectionLabel>Text size</SectionLabel>
          <TextSizePicker />
        </View>

        <View className="mb-8">
          <SectionLabel>Accent color</SectionLabel>
          <AccentSwatches />
        </View>

        <View className="mb-8">
          <SectionLabel>More</SectionLabel>
          <Card>
            <NavRow
              label="Budgets"
              onPress={() => navigation.navigate('Budgets')}
            />
          </Card>
        </View>

        <AnimatedPressable
          onPress={logout}
          className="items-center rounded-xl border border-neutral-300 py-3.5 dark:border-zinc-700"
        >
          <Text className="text-neutral-700 dark:text-neutral-300">
            Log out
          </Text>
        </AnimatedPressable>
      </ScrollView>
    </View>
  );
}
