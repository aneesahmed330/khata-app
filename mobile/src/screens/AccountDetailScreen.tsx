import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  TextInput,
  Switch,
  ActivityIndicator,
  ScrollView,
  Animated,
  Alert,
  useColorScheme,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { Eye, RotateCcw, Archive, ArchiveRestore } from 'lucide-react-native';
import { apiFetch, ApiError } from '../lib/api';
import { Card } from '../components/ui/Card';
import { SectionLabel, Display } from '../components/ui/Typography';
import { SkeletonCard } from '../components/ui/Skeleton';
import { DangerAction } from '../components/ui/DangerAction';
import { useAccent } from '../lib/accent';

// RN port of components/AccountDetail.tsx (web) — same four sections
// (balance, details form, flags, danger zone), same actions/accounts.ts
// logic behind the new /api/accounts/:id route.

type AccountType = 'bank' | 'cash' | 'wallet';

interface AccountDetail {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  archived: boolean;
  hideBalance: boolean;
  excludeFromTotal: boolean;
  transactionCount: number;
  createdOn: string;
}

const TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
};
const TYPES: AccountType[] = ['bank', 'cash', 'wallet'];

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

function formatPKR(amount: number): string {
  const negative = amount < 0;
  const [wholePart, decimalPart] = Math.abs(amount).toFixed(2).split('.');
  const grouped = groupIndian(wholePart!);
  const result = `${grouped}.${decimalPart}`;
  return negative ? `-${result}` : result;
}

function Badge({ children }: { children: string }) {
  return (
    <View className="rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-1 dark:border-zinc-700 dark:bg-zinc-800">
      <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
        {children}
      </Text>
    </View>
  );
}

export function AccountDetailScreen({ route, navigation }: any) {
  const { id } = route.params;
  const isDark = useColorScheme() === 'dark';
  const { color } = useAccent();

  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const balanceFade = useRef(new Animated.Value(1)).current;
  const isMasked = !!account?.hideBalance && !revealed;

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('cash');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [flagError, setFlagError] = useState<string | null>(null);
  const [recomputing, setRecomputing] = useState(false);
  const [recomputeMsg, setRecomputeMsg] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<AccountDetail>(`/api/accounts/${id}`);
      setAccount(result);
      setName(result.name);
      setType(result.type);
      navigation.setOptions?.({ title: result.name });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setLoading(false);
    }
  }, [id, navigation]);

  useEffect(() => {
    load();
  }, [load]);

  // Cross-fades the balance in whenever it flips between masked and revealed
  // instead of popping straight to the new content.
  useEffect(() => {
    balanceFade.setValue(0);
    Animated.timing(balanceFade, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();
  }, [isMasked, balanceFade]);

  async function saveDetails() {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await apiFetch(`/api/accounts/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'update', name, type }),
      });
      setSaved(true);
      setAccount(prev => (prev ? { ...prev, name, type } : prev));
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleFlag(flag: 'hideBalance' | 'excludeFromTotal') {
    if (!account) return;
    const backendFlag =
      flag === 'hideBalance' ? 'hide_balance' : 'exclude_from_total';
    const next = !account[flag];
    setAccount({ ...account, [flag]: next });
    setFlagError(null);
    try {
      await apiFetch(`/api/accounts/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'toggleFlag',
          flag: backendFlag,
          value: next,
        }),
      });
    } catch (err) {
      setAccount(prev => (prev ? { ...prev, [flag]: !next } : prev));
      setFlagError(
        err instanceof ApiError ? err.message : "Couldn't save that.",
      );
    }
  }

  async function recompute() {
    setRecomputing(true);
    setRecomputeMsg(null);
    try {
      const result = await apiFetch<{ balance: number }>(
        `/api/accounts/${id}`,
        {
          method: 'POST',
          body: JSON.stringify({ action: 'recompute' }),
        },
      );
      setAccount(prev => (prev ? { ...prev, balance: result.balance } : prev));
      setRecomputeMsg('Recalculated.');
    } catch (err) {
      setRecomputeMsg(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setRecomputing(false);
    }
  }

  async function toggleArchive() {
    if (!account) return;
    const next = !account.archived;
    try {
      await apiFetch(`/api/accounts/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'archive', archived: next }),
      });
      setAccount({ ...account, archived: next });
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    }
  }

  async function doDelete() {
    setDeleteError(null);
    try {
      await apiFetch(`/api/accounts/${id}`, { method: 'DELETE' });
      navigation.goBack();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
      setConfirmingDelete(false);
    }
  }

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-neutral-50 dark:bg-zinc-950"
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
      >
        <SkeletonCard height={140} />
      </ScrollView>
    );
  }

  if (error || !account) {
    return (
      <View className="flex-1 items-center justify-center bg-neutral-50 px-6 dark:bg-zinc-950">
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

  const deletable = account.transactionCount === 0;

  return (
    <ScrollView
      className="flex-1 bg-neutral-50 dark:bg-zinc-950"
      contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
    >
      {/* Balance */}
      <Card className="p-4">
        <Text className="text-[13px] uppercase text-neutral-400 dark:text-neutral-500">
          Balance
        </Text>
        <View className="mt-1 flex-row items-baseline gap-2">
          <Text className="text-base text-neutral-400 dark:text-neutral-500">
            Rs
          </Text>
          <Animated.View style={{ opacity: balanceFade }}>
            {isMasked ? (
              <AnimatedPressable
                onPress={() => setRevealed(true)}
                className="flex-row items-baseline gap-2"
              >
                <Display toneClassName="text-neutral-400 dark:text-neutral-500">
                  ••••••
                </Display>
                <View className="flex-row items-center gap-1">
                  <Eye
                    size={13}
                    color={isDark ? '#a1a1aa' : '#737373'}
                    strokeWidth={1.75}
                  />
                  <Text className="text-xs text-neutral-500 dark:text-neutral-400">
                    Reveal
                  </Text>
                </View>
              </AnimatedPressable>
            ) : (
              <Display
                toneClassName={
                  account.balance < 0 ? 'text-red-600 dark:text-red-400' : ''
                }
              >
                {formatPKR(account.balance)}
              </Display>
            )}
          </Animated.View>
        </View>
        <Text className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
          {TYPE_LABEL[account.type]} · {account.transactionCount}{' '}
          {account.transactionCount === 1 ? 'entry' : 'entries'} · since{' '}
          {account.createdOn}
        </Text>
        {account.excludeFromTotal || account.archived ? (
          <View className="mt-3 flex-row gap-1.5">
            {account.excludeFromTotal ? <Badge>Not in net worth</Badge> : null}
            {account.archived ? <Badge>Archived</Badge> : null}
          </View>
        ) : null}
      </Card>

      {/* Details */}
      <View className="mt-6">
        <SectionLabel>Details</SectionLabel>
        <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
          Name
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={30}
          className="mb-4 rounded-xl border border-neutral-200 bg-white px-4 py-3.5 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-neutral-50"
        />
        <Text className="mb-1.5 text-xs uppercase text-neutral-400 dark:text-neutral-500">
          Type
        </Text>
        <View className="mb-3 flex-row gap-2">
          {TYPES.map(t => (
            <AnimatedPressable
              key={t}
              onPress={() => setType(t)}
              className={`flex-1 items-center rounded-xl border py-3 active:opacity-70 ${
                type === t
                  ? ''
                  : 'border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
              }`}
              style={
                type === t
                  ? { borderColor: color, backgroundColor: color }
                  : undefined
              }
            >
              <Text
                className={
                  type === t
                    ? 'font-semibold text-white'
                    : 'text-neutral-700 dark:text-neutral-300'
                }
              >
                {TYPE_LABEL[t]}
              </Text>
            </AnimatedPressable>
          ))}
        </View>
        <Text className="mb-3 text-xs text-neutral-400 dark:text-neutral-500">
          The balance isn&apos;t editable here — it&apos;s the sum of this
          account&apos;s entries. To correct it, add an entry like &ldquo;
          {account.name} mein 5000 pari hai&rdquo;.
        </Text>
        {saveError ? (
          <Text className="mb-2 text-sm text-red-600 dark:text-red-400">
            {saveError}
          </Text>
        ) : null}
        {saved ? (
          <Text className="mb-2 text-sm text-emerald-600 dark:text-emerald-400">
            Saved.
          </Text>
        ) : null}
        <AnimatedPressable
          onPress={saveDetails}
          disabled={saving || !name.trim()}
          className="items-center rounded-xl py-3.5 active:opacity-80 disabled:opacity-40"
          style={{ backgroundColor: color }}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="font-semibold text-white">Save</Text>
          )}
        </AnimatedPressable>
      </View>

      {/* Flags */}
      <View className="mt-6">
        <SectionLabel>This account</SectionLabel>
        <Card className="divide-y divide-neutral-100 dark:divide-zinc-800">
          <View className="flex-row items-start gap-3 px-4 py-3.5">
            <View className="min-w-0 flex-1">
              <Text className="text-neutral-900 dark:text-neutral-50">
                Hide the balance
              </Text>
              <Text className="text-xs text-neutral-400 dark:text-neutral-500">
                Masks it everywhere, even with the global privacy setting off.
              </Text>
            </View>
            <Switch
              value={account.hideBalance}
              onValueChange={() => toggleFlag('hideBalance')}
              trackColor={{ true: color }}
            />
          </View>
          <View className="flex-row items-start gap-3 px-4 py-3.5">
            <View className="min-w-0 flex-1">
              <Text className="text-neutral-900 dark:text-neutral-50">
                Leave out of net worth
              </Text>
              <Text className="text-xs text-neutral-400 dark:text-neutral-500">
                Entries still record here, but the balance stops counting toward
                your total assets.
              </Text>
            </View>
            <Switch
              value={account.excludeFromTotal}
              onValueChange={() => toggleFlag('excludeFromTotal')}
              trackColor={{ true: color }}
            />
          </View>
        </Card>
        {flagError ? (
          <Text className="mt-2 text-xs text-red-600 dark:text-red-400">
            {flagError}
          </Text>
        ) : null}
      </View>

      {/* Danger zone */}
      <View className="mt-6 border-t border-neutral-200 pt-6 dark:border-zinc-800">
        <SectionLabel>Manage</SectionLabel>

        <Card className="mb-2">
          <AnimatedPressable
            onPress={recompute}
            disabled={recomputing}
            className="flex-row items-center gap-2 px-4 py-3 active:opacity-70"
          >
            <RotateCcw
              size={15}
              color={isDark ? '#a1a1aa' : '#525252'}
              strokeWidth={1.75}
            />
            <Text className="text-neutral-700 dark:text-neutral-300">
              Recalculate balance from entries
            </Text>
          </AnimatedPressable>
        </Card>
        {recomputeMsg ? (
          <Text className="mb-2 text-xs text-neutral-400 dark:text-neutral-500">
            {recomputeMsg}
          </Text>
        ) : null}

        <Card className="mb-1">
          <AnimatedPressable
            onPress={toggleArchive}
            className="flex-row items-center gap-2 px-4 py-3 active:opacity-70"
          >
            {account.archived ? (
              <ArchiveRestore
                size={15}
                color={isDark ? '#a1a1aa' : '#525252'}
                strokeWidth={1.75}
              />
            ) : (
              <Archive
                size={15}
                color={isDark ? '#a1a1aa' : '#525252'}
                strokeWidth={1.75}
              />
            )}
            <Text className="text-neutral-700 dark:text-neutral-300">
              {account.archived
                ? 'Unarchive this account'
                : 'Archive this account'}
            </Text>
          </AnimatedPressable>
        </Card>
        <Text className="mb-5 text-xs text-neutral-400 dark:text-neutral-500">
          Archiving hides it from the dashboard and the account pickers. Nothing
          is deleted and the balance is untouched.
        </Text>

        {deleteError ? (
          <Text className="mb-2 text-xs text-red-600 dark:text-red-400">
            {deleteError}
          </Text>
        ) : null}

        {confirmingDelete ? (
          <View className="gap-2">
            <Text className="text-xs text-neutral-500 dark:text-neutral-400">
              Permanently removes {account.name}. It has no entries, so nothing
              else is affected.
            </Text>
            <View className="flex-row gap-2">
              <AnimatedPressable
                onPress={doDelete}
                className="flex-1 items-center rounded-xl bg-red-600 py-3 active:opacity-80"
              >
                <Text className="font-semibold text-white">Delete</Text>
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => setConfirmingDelete(false)}
                className="flex-1 items-center rounded-xl border border-neutral-200 py-3 active:opacity-70 dark:border-zinc-700"
              >
                <Text className="text-neutral-600 dark:text-neutral-300">
                  Keep it
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        ) : deletable ? (
          <DangerAction
            label="Delete this account"
            onPress={() => setConfirmingDelete(true)}
          />
        ) : (
          <Text className="text-center text-xs text-neutral-400 dark:text-neutral-500">
            {account.transactionCount} entries point at this account, so it
            can&apos;t be deleted — archive it instead.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
