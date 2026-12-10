import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, type TextInputProps } from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { AppText as Text } from '../components/ui/AppText';
import { apiFetch, ApiError } from '../lib/api';
import { friendlyDate, rsWhole, useHideAmounts } from '../lib/money';
import { PLACEHOLDER, negative, positive, secondary } from '../lib/colors';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';
import { AnimatedListItem } from '../components/AnimatedListItem';
import {
  Button,
  Chip,
  Group,
  GroupFooter,
  GroupLabel,
  IconSquare,
  ProgressBar,
  Row,
  SwitchRow,
  useIsDark,
} from '../components/ui/Kit';
import { Initials } from './LoansScreen';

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

// Money coming toward you (borrowed, repaid to you) is "in".
const TXN_IN: Record<LoanTxn['type'], boolean> = {
  loan_given: false,
  loan_taken: true,
  repayment_in: true,
  repayment_out: false,
};

/** Label on the left, right-aligned input — an iOS form row. */
export function FieldRow({
  label,
  first,
  ...input
}: TextInputProps & { label: string; first?: boolean }) {
  return (
    <Row
      first={first}
      minHeight={50}
      title={label}
      right={
        <TextInput
          placeholderTextColor={PLACEHOLDER}
          className="min-w-[140px] flex-1 py-2 text-right text-[17px] text-label dark:text-label-dark"
          {...input}
        />
      }
    />
  );
}

/** "Not sure" stays the default so money never silently hits the first account. */
export function AccountChips({
  accounts,
  selected,
  onSelect,
}: {
  accounts: LoanAccount[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
    >
      <Chip
        label="Not sure"
        selected={selected === null}
        onPress={() => onSelect(null)}
      />
      {accounts.map(a => (
        <Chip
          key={a.id}
          label={a.name}
          selected={selected === a.id}
          onPress={() => onSelect(a.id)}
        />
      ))}
    </ScrollView>
  );
}

export function InlineError({ children }: { children: React.ReactNode }) {
  return (
    <Text className="px-5 pt-2 text-[13px] text-negative dark:text-negative-dark">
      {children}
    </Text>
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

  return (
    <View>
      <GroupLabel>{prompt}</GroupLabel>
      <Group>
        <FieldRow
          first
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0"
        />
        <Row
          minHeight={50}
          title="Date"
          value={friendlyDate(date)}
          valueClassName="text-secondary dark:text-secondary-dark"
          chevron
          onPress={() => setShowPicker(true)}
        />
      </Group>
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
      <GroupLabel>Account</GroupLabel>
      <AccountChips
        accounts={accounts}
        selected={accountId}
        onSelect={setAccountId}
      />
      {error ? <InlineError>{error}</InlineError> : null}
      <Button
        className="mx-4 mt-4"
        title={submitLabel}
        busy={busy}
        disabled={!amount}
        onPress={() => onSubmit(amount, accountId, date)}
      />
    </View>
  );
}

type Panel = null | 'repay' | 'add';
type Confirm = null | 'writeoff' | 'delete';

export function LoanDetailScreen({ navigation, route }: any) {
  const id: string = route.params.id;
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [loan, setLoan] = useState<LoanDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [flagError, setFlagError] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [panelBusy, setPanelBusy] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [footerBusy, setFooterBusy] = useState<Confirm>(null);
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
    setConfirm(null);
    setFooterBusy('writeoff');
    setFooterError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/loans/${id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'writeoff' }),
      });
      await load();
    } catch (err) {
      setFooterError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
    } finally {
      setFooterBusy(null);
    }
  }

  async function submitDelete() {
    setConfirm(null);
    setFooterBusy('delete');
    setFooterError(null);
    try {
      await apiFetch<{ ok: true }>(`/api/loans/${id}`, { method: 'DELETE' });
      navigation.goBack();
    } catch (err) {
      setFooterError(
        err instanceof ApiError ? err.message : "Couldn't reach the server.",
      );
      setFooterBusy(null);
    }
  }

  function togglePanel(next: Panel) {
    setPanelError(null);
    setPanel(panel === next ? null : next);
  }

  if (loading) {
    return (
      <ScrollView
        className="flex-1 bg-grouped dark:bg-grouped-dark"
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      >
        <SkeletonCard height={140} />
        <View className="mt-6 overflow-hidden rounded-xl bg-surface dark:bg-surface-dark">
          <SkeletonList rows={4} />
        </View>
      </ScrollView>
    );
  }

  if (error || !loan) {
    return (
      <View className="flex-1 items-center justify-center bg-grouped px-8 dark:bg-grouped-dark">
        <Text className="mb-4 text-center text-[15px] text-secondary dark:text-secondary-dark">
          {error ?? "Couldn't reach the server."}
        </Text>
        <Button title="Retry" onPress={() => load()} className="w-40" />
      </View>
    );
  }

  const theyOweYou = loan.direction === 'given';
  const settled = loan.status === 'settled';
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
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="items-center px-6 pb-2 pt-6">
          <Initials name={loan.personName} size={56} />
          <Text className="mt-3 text-[13px] text-secondary dark:text-secondary-dark">
            {settled ? 'Settled' : theyOweYou ? 'Owes you' : 'You owe them'}
          </Text>
          <Text
            className={`text-[34px] font-bold tabular-nums ${amountClass}`}
            style={{ letterSpacing: -0.6 }}
          >
            {show(rsWhole(loan.outstanding))}
          </Text>
          <Text className="mt-0.5 text-[15px] text-secondary dark:text-secondary-dark">
            of {show(rsWhole(loan.principal))} · since{' '}
            {friendlyDate(loan.openedOn)}
          </Text>
          {!settled && loan.principal > 0 ? (
            <View className="mt-4 w-full max-w-[280px]">
              <ProgressBar pct={repaidPct} color={barColor} />
            </View>
          ) : null}
          {loan.writtenOff && loan.writtenOff > 0 ? (
            <Text className="mt-2 text-[13px] text-secondary dark:text-secondary-dark">
              {show(rsWhole(loan.writtenOff))} written off
            </Text>
          ) : null}
          {loan.excludeFromTotal ? (
            <Text className="mt-1 text-[13px] text-secondary dark:text-secondary-dark">
              Not in net worth
            </Text>
          ) : null}
        </View>

        {!settled ? (
          <View className="flex-row flex-wrap justify-center gap-2 px-4 pt-3">
            <Chip
              label={theyOweYou ? 'They paid back' : 'You paid back'}
              selected={panel === 'repay'}
              onPress={() => togglePanel('repay')}
            />
            <Chip
              label={theyOweYou ? 'Lend more' : 'Borrow more'}
              selected={panel === 'add'}
              onPress={() => togglePanel('add')}
            />
          </View>
        ) : null}

        {panel === 'repay' ? (
          <MoneyPanel
            prompt={`${show(rsWhole(loan.outstanding))} outstanding`}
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
            prompt={theyOweYou ? 'Lend more' : 'Borrow more'}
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

        <Group className="mt-8">
          <SwitchRow
            first
            title="Leave out of net worth"
            value={loan.excludeFromTotal}
            onValueChange={toggleExclude}
          />
        </Group>
        {flagError ? (
          <InlineError>Couldn&apos;t save that.</InlineError>
        ) : (
          <GroupFooter>
            Repayments and additions still record here, but the outstanding
            amount stops counting toward your total assets.
          </GroupFooter>
        )}

        {loan.transactions.length > 0 ? (
          <>
            <GroupLabel>History</GroupLabel>
            <Group>
              {loan.transactions.map((txn, i) => {
                const isIn = TXN_IN[txn.type];
                return (
                  <AnimatedListItem key={txn.id} index={i}>
                    <Row
                      first={i === 0}
                      left={
                        <IconSquare
                          icon={isIn ? ArrowDownLeft : ArrowUpRight}
                          color={isIn ? '#34C759' : '#FF3B30'}
                        />
                      }
                      title={TXN_LABEL[txn.type]}
                      subtitle={`${
                        txn.accountName ?? 'No account'
                      } · ${friendlyDate(txn.date)}`}
                      value={show(rsWhole(txn.amount))}
                      valueClassName={
                        isIn
                          ? 'text-positive dark:text-positive-dark'
                          : 'text-negative dark:text-negative-dark'
                      }
                    />
                  </AnimatedListItem>
                );
              })}
            </Group>
          </>
        ) : null}

        <Group className="mt-8">
          {!settled ? (
            <>
              <Button
                title="Write off the rest"
                variant="destructive"
                busy={footerBusy === 'writeoff'}
                disabled={footerBusy !== null}
                onPress={() => setConfirm('writeoff')}
              />
              <View
                className="ml-4 bg-separator dark:bg-separator-dark"
                style={{ height: 0.5 }}
              />
            </>
          ) : null}
          <Button
            title="Delete this loan"
            variant="destructive"
            busy={footerBusy === 'delete'}
            disabled={footerBusy !== null}
            onPress={() => setConfirm('delete')}
          />
        </Group>
        {footerError ? <InlineError>{footerError}</InlineError> : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirm === 'writeoff'}
        title="Write off the rest?"
        message="Closes the loan at zero without moving any money — for a remainder that was forgiven or settled outside the app. No account balance changes."
        confirmLabel="Write off"
        destructive
        onConfirm={submitWriteOff}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        visible={confirm === 'delete'}
        title="Delete this loan?"
        message={`This undoes every entry on this loan — whichever accounts they moved get their balances back — and removes ${loan.personName}'s loan entirely. Use "write off" instead if the money really moved and just won't come back.`}
        confirmLabel="Delete"
        cancelLabel="Keep it"
        destructive
        onConfirm={submitDelete}
        onCancel={() => setConfirm(null)}
      />
    </View>
  );
}
