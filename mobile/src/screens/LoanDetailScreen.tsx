import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Switch,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Eraser,
  ArrowDownLeft,
  ArrowUpRight,
  CircleCheck,
  Plus,
} from 'lucide-react-native';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { apiFetch, ApiError } from '../lib/api';
import { Card } from '../components/ui/Card';
import { Display, Caption } from '../components/ui/Typography';
import { DangerAction } from '../components/ui/DangerAction';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { useAccent } from '../lib/accent';

interface LoanTxn {
  id: string;
  type: 'loan_given' | 'loan_taken' | 'repayment_in' | 'repayment_out';
  amount: number;
  accountName?: string;
  date: string;
}

interface LoanAccount {
  id: string;
  name: string;
}

interface LoanDetail {
  id: string;
  personName: string;
  direction: 'given' | 'taken';
  principal: number;
  outstanding: number;
  writtenOff?: number;
  status: 'open' | 'settled';
  excludeFromTotal: boolean;
  openedOn: string;
  accounts: LoanAccount[];
  transactions: LoanTxn[];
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

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

const TXN_LABEL: Record<LoanTxn['type'], string> = {
  loan_given: 'Lent',
  loan_taken: 'Borrowed',
  repayment_in: 'They paid back',
  repayment_out: 'You paid back',
};

// Same in/out semantic split as HistoryScreen's TYPE_TONE — money coming
// toward you (borrowed, repaid to you) is "in", money leaving is "out".
const TXN_TONE: Record<LoanTxn['type'], 'in' | 'out'> = {
  loan_given: 'out',
  loan_taken: 'in',
  repayment_in: 'in',
  repayment_out: 'out',
};

const TXN_ICON: Record<LoanTxn['type'], typeof ArrowUpRight> = {
  loan_given: ArrowUpRight,
  loan_taken: ArrowDownLeft,
  repayment_in: ArrowDownLeft,
  repayment_out: ArrowUpRight,
};

function TxnRow({ txn }: { txn: LoanTxn }) {
  const tone = TXN_TONE[txn.type];
  const badgeColor = tone === 'in' ? '#059669' : '#dc2626';
  const Icon = TXN_ICON[txn.type];
  return (
    <View className="flex-row items-center gap-3 border-b border-neutral-100 px-4 py-3 last:border-b-0 dark:border-zinc-800">
      <View
        className="size-8 shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: `${badgeColor}1a` }}
      >
        <Icon size={14} color={badgeColor} strokeWidth={2} />
      </View>
      <View className="min-w-0 flex-1">
        <Text
          className="text-sm text-neutral-900 dark:text-neutral-50"
          numberOfLines={1}
        >
          {TXN_LABEL[txn.type]}
        </Text>
        <Text
          className="text-xs text-neutral-400 dark:text-neutral-500"
          numberOfLines={1}
        >
          {[txn.accountName ?? '—', txn.date].join(' · ')}
        </Text>
      </View>
      <Text
        className={`ml-2 text-sm font-semibold ${
          tone === 'in'
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-red-600 dark:text-red-400'
        }`}
      >
        {formatPKRWhole(txn.amount)}
      </Text>
    </View>
  );
}

type Panel = null | 'repay' | 'add';
type FooterMode = null | 'writeoff' | 'delete';

function ActionButton({
  label,
  icon: Icon,
  active,
  onPress,
}: {
  label: string;
  icon: typeof CircleCheck;
  active: boolean;
  onPress: () => void;
}) {
  const { color } = useAccent();
  return (
    <AnimatedPressable
      onPress={onPress}
      className={`flex-row items-center gap-1.5 rounded-full border px-3.5 py-2 active:opacity-80 ${
        active
          ? ''
          : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
      }`}
      style={
        active ? { borderColor: color, backgroundColor: color } : undefined
      }
    >
      <Icon size={14} strokeWidth={2} color={active ? '#fff' : color} />
      <Text
        className={`text-[13px] font-medium ${
          active ? 'text-white' : 'text-neutral-700 dark:text-neutral-300'
        }`}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function AccountChips({
  accounts,
  selected,
  onSelect,
}: {
  accounts: LoanAccount[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { color } = useAccent();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row gap-1.5">
        <AnimatedPressable
          onPress={() => onSelect(null)}
          className={`rounded-full border px-3 py-1.5 active:opacity-80 ${
            selected === null
              ? ''
              : 'border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-950'
          }`}
          style={
            selected === null
              ? { borderColor: color, backgroundColor: color }
              : undefined
          }
        >
          <Text
            className={`text-xs ${
              selected === null
                ? 'text-white'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            Not sure
          </Text>
        </AnimatedPressable>
        {accounts.map(a => (
          <AnimatedPressable
            key={a.id}
            onPress={() => onSelect(a.id)}
            className={`rounded-full border px-3 py-1.5 active:opacity-80 ${
              selected === a.id
                ? ''
                : 'border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-950'
            }`}
            style={
              selected === a.id
                ? { borderColor: color, backgroundColor: color }
                : undefined
            }
          >
            <Text
              className={`text-xs ${
                selected === a.id
                  ? 'text-white'
                  : 'text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {a.name}
            </Text>
          </AnimatedPressable>
        ))}
      </View>
    </ScrollView>
  );
}

function MoneyPanel({
  prompt,
  submitLabel,
  defaultAmount,
  accounts,
  busy,
  error,
  onSubmit,
}: {
  prompt: string;
  submitLabel: string;
  defaultAmount?: string;
  accounts: LoanAccount[];
  busy: boolean;
  error: string | null;
  onSubmit: (amount: string, accountId: string | null, date: Date) => void;
}) {
  const [amount, setAmount] = useState(defaultAmount ?? '');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const { color } = useAccent();

  return (
    <Card className="mt-3 gap-3 p-4">
      <Text className="text-xs text-neutral-500 dark:text-neutral-400">
        {prompt}
      </Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        className="rounded-lg border border-neutral-200 bg-white px-3.5 py-3 text-base text-neutral-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-neutral-50"
      />
      <AccountChips
        accounts={accounts}
        selected={accountId}
        onSelect={setAccountId}
      />
      <AnimatedPressable
        onPress={() => setShowPicker(true)}
        className="self-start rounded-lg border border-neutral-200 bg-white px-3 py-2 active:opacity-80 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <Text className="text-xs text-neutral-700 dark:text-neutral-300">
          {isoDay(date)}
        </Text>
      </AnimatedPressable>
      {showPicker ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="default"
          maximumDate={new Date()}
          onChange={(_, d) => {
            setShowPicker(false);
            if (d) setDate(d);
          }}
        />
      ) : null}
      {error ? (
        <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text>
      ) : null}
      <AnimatedPressable
        onPress={() => onSubmit(amount, accountId, date)}
        disabled={busy || !amount}
        className="items-center rounded-lg py-3 active:opacity-80 disabled:opacity-40"
        style={{ backgroundColor: color }}
      >
        {busy ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text className="text-sm font-semibold text-white">
            {submitLabel}
          </Text>
        )}
      </AnimatedPressable>
    </Card>
  );
}

export function LoanDetailScreen({ navigation, route }: any) {
  const id: string = route.params.id;
  const { color } = useAccent();
  const [loan, setLoan] = useState<LoanDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [flagError, setFlagError] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [panelBusy, setPanelBusy] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [footerMode, setFooterMode] = useState<FooterMode>(null);
  const [footerBusy, setFooterBusy] = useState(false);
  const [footerError, setFooterError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<LoanDetail>(`/api/loans/${id}`);
      setLoan(result);
      navigation.setOptions?.({ title: result.personName });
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

  async function toggleExclude() {
    if (!loan) return;
    const next = !loan.excludeFromTotal;
    setLoan({ ...loan, excludeFromTotal: next });
    setFlagError(false);
    try {
      await apiFetch<{ ok: true }>(`/api/loans/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'toggleFlag',
          field: 'excludeFromTotal',
          value: next,
        }),
      });
    } catch {
      setLoan(prev => (prev ? { ...prev, excludeFromTotal: !next } : prev));
      setFlagError(true);
    }
  }

  async function submitMoney(
    action: 'repay' | 'add',
    amount: string,
    accountId: string | null,
    date: Date,
  ) {
    setPanelBusy(true);
    setPanelError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/loans/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          amount,
          accountId: accountId ?? undefined,
          date: isoDay(date),
        }),
      });
      setPanel(null);
      await load();
    } catch (err) {
      setPanelError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setPanelBusy(false);
    }
  }

  async function submitWriteOff() {
    setFooterBusy(true);
    setFooterError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/loans/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'writeoff' }),
      });
      setFooterMode(null);
      await load();
    } catch (err) {
      setFooterError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setFooterBusy(false);
    }
  }

  async function submitDelete() {
    setFooterBusy(true);
    setFooterError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/loans/${id}`, { method: 'DELETE' });
      navigation.goBack();
    } catch (err) {
      setFooterError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
      setFooterBusy(false);
    }
  }

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-white dark:bg-zinc-950"
        contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
      >
        <SkeletonCard height={140} />
        <View className="mt-6">
          <SkeletonList rows={4} />
        </View>
      </ScrollView>
    );
  }

  if (error || !loan) {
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

  const theyOweYou = loan.direction === 'given';
  const settled = loan.status === 'settled';
  const badgeColor = settled ? '#a3a3a3' : theyOweYou ? '#059669' : '#dc2626';
  const HeroIcon = theyOweYou ? ArrowDownLeft : ArrowUpRight;
  const repaidPct =
    loan.principal > 0
      ? Math.min(
          Math.max(
            ((loan.principal - loan.outstanding) / loan.principal) * 100,
            0,
          ),
          100,
        )
      : 0;

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
    >
      {/* Hero — same accent-tinted-card language as Home's net worth hero,
          here tinted by the loan's own direction (receivable/payable/settled)
          rather than the brand accent, since that direction is the one fact
          this screen is organized around. */}
      <View
        className="rounded-3xl border p-4"
        style={{
          backgroundColor: `${badgeColor}14`,
          borderColor: `${badgeColor}33`,
        }}
      >
        <View className="flex-row items-center gap-3">
          <View
            className="size-11 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: `${badgeColor}26` }}
          >
            <HeroIcon size={20} color={badgeColor} strokeWidth={2} />
          </View>
          <View className="min-w-0 flex-1">
            <Text
              className="text-lg font-semibold text-neutral-900 dark:text-neutral-50"
              numberOfLines={1}
            >
              {loan.personName}
            </Text>
            <Caption>
              {theyOweYou ? 'Owes you' : 'You owe them'}
              {settled ? ' · settled' : ''} · opened {loan.openedOn}
            </Caption>
          </View>
        </View>

        <View className="mt-4 flex-row items-end gap-6">
          <View>
            <Caption>Outstanding</Caption>
            <Display
              toneClassName={
                settled
                  ? 'text-neutral-400 dark:text-neutral-500'
                  : theyOweYou
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }
            >
              {formatPKRWhole(loan.outstanding)}
            </Display>
          </View>
          <View>
            <Caption>Original</Caption>
            <Text className="text-lg font-medium text-neutral-500 dark:text-neutral-400">
              {formatPKRWhole(loan.principal)}
            </Text>
          </View>
        </View>

        {!settled && loan.principal > 0 ? (
          <View className="mt-3 h-1.5 w-full rounded-full bg-black/5 dark:bg-white/10">
            <View
              style={{ width: `${repaidPct}%`, backgroundColor: badgeColor }}
              className="h-1.5 rounded-full"
            />
          </View>
        ) : null}

        {loan.writtenOff && loan.writtenOff > 0 ? (
          <Text className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
            {formatPKRWhole(loan.writtenOff)} written off
          </Text>
        ) : null}

        {loan.excludeFromTotal ? (
          <View className="mt-3 self-start rounded-full bg-black/10 px-2 py-1 dark:bg-white/10">
            <Text className="text-[12px] text-neutral-500 dark:text-neutral-400">
              Not in net worth
            </Text>
          </View>
        ) : null}
      </View>

      {!settled ? (
        <View className="mt-4 flex-row flex-wrap gap-2">
          <ActionButton
            label={theyOweYou ? 'They paid back' : 'You paid back'}
            icon={CircleCheck}
            active={panel === 'repay'}
            onPress={() => {
              setPanelError(null);
              setPanel(panel === 'repay' ? null : 'repay');
            }}
          />
          <ActionButton
            label={theyOweYou ? 'Lend more' : 'Borrow more'}
            icon={Plus}
            active={panel === 'add'}
            onPress={() => {
              setPanelError(null);
              setPanel(panel === 'add' ? null : 'add');
            }}
          />
        </View>
      ) : null}

      {panel === 'repay' ? (
        <MoneyPanel
          prompt={`How much came back? ${formatPKRWhole(
            loan.outstanding,
          )} outstanding.`}
          submitLabel="Record repayment"
          defaultAmount={String(Math.round(loan.outstanding))}
          accounts={loan.accounts}
          busy={panelBusy}
          error={panelError}
          onSubmit={(amount, accountId, date) =>
            submitMoney('repay', amount, accountId, date)
          }
        />
      ) : null}
      {panel === 'add' ? (
        <MoneyPanel
          prompt={
            theyOweYou
              ? 'How much more did you lend?'
              : 'How much more did you borrow?'
          }
          submitLabel={
            theyOweYou ? 'Add to what they owe' : 'Add to what you owe'
          }
          accounts={loan.accounts}
          busy={panelBusy}
          error={panelError}
          onSubmit={(amount, accountId, date) =>
            submitMoney('add', amount, accountId, date)
          }
        />
      ) : null}

      <Card className="mt-6">
        <View className="flex-row items-start justify-between gap-3 px-4 py-3.5">
          <View className="min-w-0 flex-1">
            <Text className="text-sm text-neutral-900 dark:text-neutral-50">
              Leave out of net worth
            </Text>
            <Text className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
              Repayments and additions still record here, but the outstanding
              amount stops counting toward your total assets.
            </Text>
            {flagError ? (
              <Text className="mt-1 text-xs text-red-600 dark:text-red-400">
                Couldn&apos;t save that.
              </Text>
            ) : null}
          </View>
          <Switch
            value={loan.excludeFromTotal}
            onValueChange={() => void toggleExclude()}
            trackColor={{ true: color }}
          />
        </View>
      </Card>

      {loan.transactions.length > 0 ? (
        <View className="mt-6">
          <Text className="mb-2 text-xs uppercase text-neutral-400 dark:text-neutral-500">
            History
          </Text>
          <Card className="overflow-hidden">
            {loan.transactions.map((txn, i) => (
              <AnimatedListItem key={txn.id} index={i}>
                <TxnRow txn={txn} />
              </AnimatedListItem>
            ))}
          </Card>
        </View>
      ) : null}

      <View className="mt-6 items-center gap-4">
        {footerMode === 'writeoff' ? (
          <View className="w-full gap-3">
            <Text className="text-center text-xs text-neutral-400 dark:text-neutral-500">
              Closes the loan at zero without moving any money — for a remainder
              that was forgiven or settled outside the app. No account balance
              changes.
            </Text>
            {footerError ? (
              <Text className="text-center text-xs text-red-600 dark:text-red-400">
                {footerError}
              </Text>
            ) : null}
            <View className="flex-row gap-2">
              <AnimatedPressable
                onPress={submitWriteOff}
                disabled={footerBusy}
                className="flex-1 items-center rounded-lg py-3 active:opacity-80 disabled:opacity-40"
                style={{ backgroundColor: color }}
              >
                {footerBusy ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text className="text-sm font-semibold text-white">
                    Write it off
                  </Text>
                )}
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => setFooterMode(null)}
                className="items-center rounded-lg border border-neutral-200 px-4 py-3 active:opacity-80 dark:border-zinc-800"
              >
                <Text className="text-sm text-neutral-500 dark:text-neutral-400">
                  Cancel
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        ) : footerMode === 'delete' ? (
          <View className="w-full gap-3">
            <Text className="text-center text-xs text-neutral-400 dark:text-neutral-500">
              This undoes every entry on this loan — whichever accounts they
              moved get their balances back — and removes {loan.personName}
              &apos;s loan entirely. Use &ldquo;write off&rdquo; instead if the
              money really moved and just won&apos;t come back.
            </Text>
            {footerError ? (
              <Text className="text-center text-xs text-red-600 dark:text-red-400">
                {footerError}
              </Text>
            ) : null}
            <View className="flex-row gap-2">
              <AnimatedPressable
                onPress={submitDelete}
                disabled={footerBusy}
                className="flex-1 items-center rounded-lg border border-red-600 bg-red-600/10 py-3 active:opacity-80 disabled:opacity-40"
              >
                {footerBusy ? (
                  <ActivityIndicator color="#dc2626" size="small" />
                ) : (
                  <Text className="text-sm font-semibold text-red-600">
                    Yes, delete it
                  </Text>
                )}
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => setFooterMode(null)}
                className="items-center rounded-lg border border-neutral-200 px-4 py-3 active:opacity-80 dark:border-zinc-800"
              >
                <Text className="text-sm text-neutral-500 dark:text-neutral-400">
                  Keep it
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        ) : (
          <View className="flex-row gap-5">
            {!settled ? (
              <DangerAction
                label="Write off the rest"
                icon={Eraser}
                onPress={() => setFooterMode('writeoff')}
              />
            ) : null}
            <DangerAction
              label="Delete this loan"
              onPress={() => setFooterMode('delete')}
            />
          </View>
        )}
      </View>
    </ScrollView>
  );
}
