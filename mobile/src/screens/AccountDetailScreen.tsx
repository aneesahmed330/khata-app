import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, ScrollView, Animated } from 'react-native';
import { Archive, ArchiveRestore, Eye, RotateCcw } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { apiFetch, ApiError } from '../lib/api';
import { MASK, friendlyDate, rs, useHideAmounts } from '../lib/money';
import { tint } from '../lib/colors';
import { SkeletonCard } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Toast, type ToastState } from '../components/ui/Toast';
import {
  Button,
  Group,
  GroupFooter,
  GroupLabel,
  IconSquare,
  Row,
  Segmented,
  SwitchRow,
  accountSpec,
  defaultAccountSpec,
  ICON_CHOICES,
  useIsDark,
} from '../components/ui/Kit';
import { FieldRow, InlineError } from './LoanDetailScreen';
import { IconPicker, type IconValue } from '../components/IconPicker';
import { useAppearance } from '../lib/appearance';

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
  icon: string | null;
  color: string | null;
}

const TYPE_OPTIONS: Array<{ value: AccountType; label: string }> = [
  { value: 'bank', label: 'Bank' },
  { value: 'cash', label: 'Cash' },
  { value: 'wallet', label: 'Wallet' },
];
const TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
};

export function AccountDetailScreen({ route, navigation }: any) {
  const { id } = route.params;
  const isDark = useIsDark();
  const { hidden } = useHideAmounts();
  const { refresh } = useAppearance();

  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const balanceFade = useRef(new Animated.Value(1)).current;
  const isMasked = !!account && (account.hideBalance || hidden) && !revealed;

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('cash');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [flagError, setFlagError] = useState<string | null>(null);
  const [recomputing, setRecomputing] = useState(false);
  const [recomputeMsg, setRecomputeMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [look, setLook] = useState<IconValue>({ icon: null, color: null });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [savingLook, setSavingLook] = useState(false);
  const [lookError, setLookError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const hideToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<AccountDetail>(`/api/accounts/${id}`);
      setAccount(result);
      setName(result.name);
      setType(result.type);
      setLook({ icon: result.icon ?? null, color: result.color ?? null });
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
      navigation.setOptions?.({ title: name });
      await refresh();
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveLook() {
    setSavingLook(true);
    setLookError(null);
    try {
      await apiFetch(`/api/accounts/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'appearance', ...look }),
      });
      setAccount(prev => (prev ? { ...prev, ...look } : prev));
      await refresh();
      setPickerOpen(false);
    } catch (err) {
      setLookError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setSavingLook(false);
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
      setToast({
        tone: 'error',
        message:
          err instanceof ApiError ? err.message : "Couldn't reach the server.",
      });
    }
  }

  async function doDelete() {
    setConfirmDelete(false);
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiFetch(`/api/accounts/${id}`, { method: 'DELETE' });
      navigation.goBack();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-grouped dark:bg-grouped-dark"
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      >
        <SkeletonCard height={140} />
      </ScrollView>
    );
  }

  if (error || !account) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped px-8 dark:bg-grouped-dark">
        <Text className="mb-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
          {error ?? "Couldn't reach the server."}
        </Text>
        <Button title="Retry" onPress={() => load()} className="w-40" />
      </View>
    );
  }

  const spec = accountSpec(account.type, account.name);
  const lookFallback = defaultAccountSpec(type);
  const lookDirty =
    look.icon !== (account.icon ?? null) ||
    look.color !== (account.color ?? null);
  const deletable = account.transactionCount === 0;
  const meta = [
    TYPE_LABEL[account.type],
    `${account.transactionCount} ${
      account.transactionCount === 1 ? 'entry' : 'entries'
    }`,
    `since ${friendlyDate(account.createdOn)}`,
    account.excludeFromTotal ? 'not in net worth' : null,
    account.archived ? 'archived' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="items-center px-6 pb-2 pt-6">
          <IconSquare icon={spec.icon} color={spec.color} size={56} />
          <Text className="mt-3 text-[13px] text-secondary dark:text-secondary-dark">
            Balance
          </Text>
          <Animated.View style={{ opacity: balanceFade }}>
            {isMasked ? (
              <AnimatedPressable
                onPress={() => setRevealed(true)}
                accessibilityLabel="Reveal balance"
                className="items-center"
              >
                <Text
                  className="text-[34px] font-bold text-secondary dark:text-secondary-dark"
                  style={{ letterSpacing: -0.6 }}
                >
                  {MASK}
                </Text>
                <View className="flex-row items-center gap-1">
                  <Eye size={14} color={tint(isDark)} strokeWidth={2} />
                  <Text className="text-[15px]" style={{ color: tint(isDark) }}>
                    Reveal
                  </Text>
                </View>
              </AnimatedPressable>
            ) : (
              <Text
                className={`text-[34px] font-bold tabular-nums ${
                  account.balance < 0
                    ? 'text-negative dark:text-negative-dark'
                    : 'text-label dark:text-label-dark'
                }`}
                style={{ letterSpacing: -0.6 }}
              >
                {rs(account.balance)}
              </Text>
            )}
          </Animated.View>
          <Text className="mt-1 text-center text-[13px] text-secondary dark:text-secondary-dark">
            {meta}
          </Text>
        </View>

        <GroupLabel>Details</GroupLabel>
        <Group>
          <FieldRow
            first
            label="Name"
            value={name}
            onChangeText={text => {
              setName(text);
              setSaved(false);
            }}
            maxLength={30}
          />
          <Row
            minHeight={50}
            title="Type"
            right={
              <Segmented
                className="w-[180px]"
                options={TYPE_OPTIONS}
                value={type}
                onChange={t => {
                  setType(t);
                  setSaved(false);
                }}
              />
            }
          />
        </Group>
        {saveError ? (
          <InlineError>{saveError}</InlineError>
        ) : (
          <GroupFooter>
            The balance is the sum of this account&apos;s entries. To correct
            it, add an entry like &ldquo;{account.name} mein 5000 pari
            hai&rdquo;.
          </GroupFooter>
        )}
        <Button
          className="mx-4 mt-4"
          title={saved ? 'Saved' : 'Save'}
          busy={saving}
          disabled={!name.trim() || saved}
          onPress={saveDetails}
        />

        <GroupLabel>Icon</GroupLabel>
        <Group>
          <Row
            first
            minHeight={50}
            left={
              <IconSquare
                icon={(look.icon && ICON_CHOICES[look.icon]) || lookFallback.icon}
                color={look.color || lookFallback.color}
              />
            }
            title="Icon"
            value={look.icon || look.color ? 'Custom' : 'Default'}
            valueClassName="text-secondary dark:text-secondary-dark"
            chevron
            onPress={() => setPickerOpen(o => !o)}
          />
          {pickerOpen ? (
            <View
              className="border-t border-separator dark:border-separator-dark"
              style={{ borderTopWidth: 0.5 }}
            >
              <IconPicker
                value={look}
                onChange={setLook}
                fallback={lookFallback}
              />
            </View>
          ) : null}
        </Group>
        {lookError ? <InlineError>{lookError}</InlineError> : null}
        {lookDirty ? (
          <Button
            className="mx-4 mt-4"
            title="Save icon"
            busy={savingLook}
            onPress={saveLook}
          />
        ) : null}

        <GroupLabel>This account</GroupLabel>
        <Group>
          <SwitchRow
            first
            title="Hide the balance"
            subtitle="Masks it everywhere, even with Hide amounts off"
            value={account.hideBalance}
            onValueChange={() => toggleFlag('hideBalance')}
          />
          <SwitchRow
            title="Leave out of net worth"
            subtitle="Entries still record; the balance stops counting"
            value={account.excludeFromTotal}
            onValueChange={() => toggleFlag('excludeFromTotal')}
          />
        </Group>
        {flagError ? <InlineError>{flagError}</InlineError> : null}

        <GroupLabel>Manage</GroupLabel>
        <Group>
          <Row
            first
            minHeight={50}
            left={<IconSquare icon={RotateCcw} color="#8E8E93" />}
            title={recomputing ? 'Recalculating…' : 'Recalculate balance'}
            onPress={recomputing ? undefined : recompute}
          />
          <Row
            minHeight={50}
            left={
              <IconSquare
                icon={account.archived ? ArchiveRestore : Archive}
                color="#8E8E93"
              />
            }
            title={account.archived ? 'Unarchive account' : 'Archive account'}
            onPress={toggleArchive}
          />
        </Group>
        <GroupFooter>
          {recomputeMsg ? `${recomputeMsg} ` : ''}Archiving hides it from the
          dashboard and account pickers. Nothing is deleted and the balance is
          untouched.
        </GroupFooter>

        {deletable ? (
          <>
            <Group className="mt-8">
              <Button
                title="Delete account"
                variant="destructive"
                busy={deleting}
                onPress={() => setConfirmDelete(true)}
              />
            </Group>
            {deleteError ? <InlineError>{deleteError}</InlineError> : null}
          </>
        ) : (
          <View className="mt-6">
            <GroupFooter>
              {account.transactionCount} entries point at this account, so it
              can&apos;t be deleted — archive it instead.
            </GroupFooter>
          </View>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete ${account.name}?`}
        message="It has no entries, so nothing else is affected."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        destructive
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
      <Toast toast={toast} onHide={hideToast} />
    </View>
  );
}
