import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  TextInput,
  ActivityIndicator,
  SectionList,
  Modal,
  RefreshControl,
  Animated,
  PanResponder,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import {
  Search,
  X,
  Check,
  SlidersHorizontal,
  WalletCards,
  Landmark,
  Wallet,
  Smartphone,
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  HandCoins,
  TrendingUp,
  TrendingDown,
  Coins,
  Scale,
  Inbox,
  Trash2,
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  type LucideIcon,
} from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { HistoryFilter, type HistoryRange } from '../components/HistoryFilter';
import { SkeletonList } from '../components/ui/Skeleton';
import { PageTitle, SectionLabel } from '../components/ui/Typography';
import { EmptyState } from '../components/ui/EmptyState';
import { Toast, type ToastState } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch, ApiError } from '../lib/api';
import { iconMuted, placeholder } from '../lib/colors';
import { useAccent } from '../lib/accent';

// Keeps typing from spamming /api/transactions on every keystroke.
const SEARCH_DEBOUNCE_MS = 300;

// Ported from lib/format.ts (web app) — same as HomeScreen.tsx's copy.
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

type TxnType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'loan_given'
  | 'loan_taken'
  | 'repayment_in'
  | 'repayment_out'
  | 'adjustment'
  | 'investment_buy'
  | 'investment_sell'
  | 'dividend';

// One icon per type, replacing the old monochrome-glyph vocabulary — a
// colored badge reads faster in a dense list than a small text character.
const TYPE_ICON: Record<TxnType, LucideIcon> = {
  expense: ArrowDownRight,
  income: ArrowUpRight,
  loan_given: HandCoins,
  loan_taken: HandCoins,
  repayment_in: HandCoins,
  repayment_out: HandCoins,
  transfer: ArrowLeftRight,
  adjustment: Scale,
  investment_buy: TrendingUp,
  investment_sell: TrendingDown,
  dividend: Coins,
};

// Which way money moved, for the badge tint and the amount text color — a
// transfer/adjustment is neither a gain nor a loss, so it stays neutral
// (accent-tinted) rather than being colored red or green like the rest.
type MoneyTone = 'in' | 'out' | 'neutral';
const TYPE_TONE: Record<TxnType, MoneyTone> = {
  expense: 'out',
  income: 'in',
  loan_given: 'out',
  loan_taken: 'in',
  repayment_in: 'in',
  repayment_out: 'out',
  transfer: 'neutral',
  adjustment: 'neutral',
  investment_buy: 'out',
  investment_sell: 'in',
  dividend: 'in',
};

const TYPE_LABEL: Record<TxnType, string> = {
  expense: 'Expense',
  income: 'Income',
  loan_given: 'Loan given',
  loan_taken: 'Loan taken',
  repayment_in: 'Repayment received',
  repayment_out: 'Repayment made',
  transfer: 'Transfer',
  adjustment: 'Balance adjustment',
  investment_buy: 'Invested',
  investment_sell: 'Sold',
  dividend: 'Dividend',
};

interface TxnRow {
  id: string;
  type: TxnType;
  item?: string;
  amount: number;
  categoryPath?: string;
  accountName?: string;
  toAccountName?: string;
  personName?: string;
  holdingName?: string;
  note?: string;
  tagNames?: string[];
}

// One chip per user-facing category, each covering the underlying TxnTypes
// it groups — "Loans" is one filter even though it spans four raw types
// (given/taken/repayment in/out), same grouping the web app's filters use.
interface TypeFilterGroup {
  key: string;
  label: string;
  types: TxnType[];
}
const TYPE_FILTER_GROUPS: TypeFilterGroup[] = [
  { key: 'expense', label: 'Expense', types: ['expense'] },
  { key: 'income', label: 'Income', types: ['income'] },
  { key: 'transfer', label: 'Transfer', types: ['transfer'] },
  {
    key: 'loans',
    label: 'Loans',
    types: ['loan_given', 'loan_taken', 'repayment_in', 'repayment_out'],
  },
  {
    key: 'investments',
    label: 'Investments',
    types: ['investment_buy', 'investment_sell', 'dividend'],
  },
  { key: 'adjustment', label: 'Adjustments', types: ['adjustment'] },
];
const ALL_FILTER_KEYS = TYPE_FILTER_GROUPS.map(g => g.key);

interface AccountOption {
  id: string;
  name: string;
  type?: string;
}

// Same type→icon vocabulary as HomeScreen's account rows, so a bank/cash/
// wallet account reads the same way whichever screen it shows up on.
const ACCOUNT_ICONS: Record<string, LucideIcon> = {
  bank: Landmark,
  cash: Wallet,
  wallet: Smartphone,
};

type SortDir = 'desc' | 'asc';

// Both bar buttons share one exact size/shape (square, same radius/border as
// the search box) so the whole row reads as one toolbar instead of a search
// box next to two mismatched, differently-sized controls.
const BAR_BUTTON_CLASS =
  'size-[46px] items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 active:opacity-80 dark:border-zinc-800 dark:bg-zinc-900';

function SortButton({
  sort,
  onChange,
}: {
  sort: SortDir;
  onChange: (next: SortDir) => void;
}) {
  const { color } = useAccent();
  const isDesc = sort === 'desc';
  const Icon = isDesc ? ArrowDownNarrowWide : ArrowUpNarrowWide;
  return (
    <AnimatedPressable
      onPress={() => onChange(isDesc ? 'asc' : 'desc')}
      accessibilityLabel={
        isDesc
          ? 'Sorted newest first — tap for oldest first'
          : 'Sorted oldest first — tap for newest first'
      }
      className={BAR_BUTTON_CLASS}
      style={!isDesc ? { borderColor: color } : undefined}
    >
      <Icon size={18} strokeWidth={2} color={isDesc ? '#a3a3a3' : color} />
    </AnimatedPressable>
  );
}

function FilterButton({
  active,
  onPress,
}: {
  active: boolean;
  onPress: () => void;
}) {
  const { color } = useAccent();
  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityLabel="Filter by type"
      className={BAR_BUTTON_CLASS}
      style={active ? { borderColor: color } : undefined}
    >
      <SlidersHorizontal
        size={17}
        strokeWidth={2}
        color={active ? color : '#a3a3a3'}
      />
      {active ? (
        <View
          className="absolute right-2 top-2 size-1.5 rounded-full"
          style={{ backgroundColor: color }}
        />
      ) : null}
    </AnimatedPressable>
  );
}

function AccountFilterButton({
  active,
  onPress,
}: {
  active: boolean;
  onPress: () => void;
}) {
  const { color } = useAccent();
  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityLabel="Filter by account"
      className={BAR_BUTTON_CLASS}
      style={active ? { borderColor: color } : undefined}
    >
      <WalletCards
        size={17}
        strokeWidth={2}
        color={active ? color : '#a3a3a3'}
      />
      {active ? (
        <View
          className="absolute right-2 top-2 size-1.5 rounded-full"
          style={{ backgroundColor: color }}
        />
      ) : null}
    </AnimatedPressable>
  );
}

// A proper sheet instead of a second permanent chip row — stacking it right
// under the date-range chips made two visually identical pill rows sit on
// top of each other, impossible to tell apart at a glance.
function TypeFilterSheet({
  visible,
  selected,
  onToggle,
  onSelectAll,
  onClose,
}: {
  visible: boolean;
  selected: Set<string>;
  onToggle: (key: string) => void;
  onSelectAll: () => void;
  onClose: () => void;
}) {
  const { color } = useAccent();
  const allSelected = selected.size === ALL_FILTER_KEYS.length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <AnimatedPressable
        onPress={onClose}
        className="flex-1 justify-end bg-black/40"
      >
        <AnimatedPressable onPress={() => {}}>
          <View className="rounded-t-2xl bg-white pb-6 pt-2 dark:bg-zinc-900">
            <View className="mx-auto mb-1 h-1 w-10 rounded-full bg-neutral-200 dark:bg-zinc-700" />
            <Text className="px-6 py-3 text-xs font-semibold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Show entry types
            </Text>

            <AnimatedPressable
              onPress={onSelectAll}
              className="flex-row items-center justify-between px-6 py-3.5 active:bg-neutral-50 dark:active:bg-zinc-800"
            >
              <Text className="text-[16px] text-neutral-900 dark:text-neutral-50">
                All types
              </Text>
              {allSelected ? (
                <Check size={18} color={color} strokeWidth={2.5} />
              ) : null}
            </AnimatedPressable>

            {TYPE_FILTER_GROUPS.map(g => {
              const isChecked = !allSelected && selected.has(g.key);
              return (
                <AnimatedPressable
                  key={g.key}
                  onPress={() => onToggle(g.key)}
                  className="flex-row items-center justify-between px-6 py-3.5 active:bg-neutral-50 dark:active:bg-zinc-800"
                >
                  <Text className="text-[16px] text-neutral-900 dark:text-neutral-50">
                    {g.label}
                  </Text>
                  {isChecked ? (
                    <Check size={18} color={color} strokeWidth={2.5} />
                  ) : null}
                </AnimatedPressable>
              );
            })}

            <View className="px-6 pt-3">
              <AnimatedPressable
                onPress={onClose}
                className="items-center rounded-xl py-3.5 active:opacity-80"
                style={{ backgroundColor: color }}
              >
                <Text className="text-[15px] font-semibold text-white">
                  Done
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        </AnimatedPressable>
      </AnimatedPressable>
    </Modal>
  );
}

// Mirrors TypeFilterSheet's shape exactly — same "All X" row + toggleable
// list + Done button — so the two sheets read as one filtering system
// instead of two differently-designed pickers.
function AccountFilterSheet({
  visible,
  accounts,
  selected,
  onToggle,
  onSelectAll,
  onClose,
}: {
  visible: boolean;
  accounts: AccountOption[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClose: () => void;
}) {
  const { color } = useAccent();
  const allSelected = selected.size === 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <AnimatedPressable
        onPress={onClose}
        className="flex-1 justify-end bg-black/40"
      >
        <AnimatedPressable onPress={() => {}}>
          <View className="rounded-t-2xl bg-white pb-6 pt-2 dark:bg-zinc-900">
            <View className="mx-auto mb-1 h-1 w-10 rounded-full bg-neutral-200 dark:bg-zinc-700" />
            <Text className="px-6 py-3 text-xs font-semibold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Filter by account
            </Text>

            <AnimatedPressable
              onPress={onSelectAll}
              className="flex-row items-center justify-between px-6 py-3.5 active:bg-neutral-50 dark:active:bg-zinc-800"
            >
              <Text className="text-[16px] text-neutral-900 dark:text-neutral-50">
                All accounts
              </Text>
              {allSelected ? (
                <Check size={18} color={color} strokeWidth={2.5} />
              ) : null}
            </AnimatedPressable>

            {accounts.map(a => {
              const isChecked = !allSelected && selected.has(a.id);
              const Icon = ACCOUNT_ICONS[a.type ?? ''] ?? Wallet;
              return (
                <AnimatedPressable
                  key={a.id}
                  onPress={() => onToggle(a.id)}
                  className="flex-row items-center justify-between px-6 py-3.5 active:bg-neutral-50 dark:active:bg-zinc-800"
                >
                  <View className="flex-row items-center gap-3">
                    <Icon
                      size={16}
                      strokeWidth={2}
                      color={isChecked ? color : '#a3a3a3'}
                    />
                    <Text className="text-[16px] text-neutral-900 dark:text-neutral-50">
                      {a.name}
                    </Text>
                  </View>
                  {isChecked ? (
                    <Check size={18} color={color} strokeWidth={2.5} />
                  ) : null}
                </AnimatedPressable>
              );
            })}

            <View className="px-6 pt-3">
              <AnimatedPressable
                onPress={onClose}
                className="items-center rounded-xl py-3.5 active:opacity-80"
                style={{ backgroundColor: color }}
              >
                <Text className="text-[15px] font-semibold text-white">
                  Done
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        </AnimatedPressable>
      </AnimatedPressable>
    </Modal>
  );
}

interface DayGroup {
  label: string;
  rows: TxnRow[];
  outflow: number;
}

interface HistoryPage {
  groups: DayGroup[];
  nextCursor: string | null;
}

// A page boundary can split one calendar day across two fetches — the
// backend groups each page independently, so the group at the seam has to be
// merged back into one on the client (matches app/api/transactions/route.ts's
// own comment about this).
function mergeGroups(existing: DayGroup[], incoming: DayGroup[]): DayGroup[] {
  if (incoming.length === 0) return existing;
  const last = existing[existing.length - 1];
  const first = incoming[0];
  if (last && first && last.label === first.label) {
    const merged: DayGroup = {
      label: last.label,
      rows: [...last.rows, ...first.rows],
      outflow: last.outflow + first.outflow,
    };
    return [...existing.slice(0, -1), merged, ...incoming.slice(1)];
  }
  return [...existing, ...incoming];
}

function rowLabel(row: TxnRow): string {
  const subject = row.personName || row.holdingName;
  return subject || row.item || row.categoryPath || TYPE_LABEL[row.type];
}

function rowMeta(row: TxnRow): string {
  if (row.type === 'transfer' && row.toAccountName) {
    return `${row.accountName ?? ''} → ${row.toAccountName}`;
  }
  const subject = row.personName || row.holdingName;
  if (subject) {
    return [TYPE_LABEL[row.type], row.accountName].filter(Boolean).join(' · ');
  }
  return [row.item ? row.categoryPath : undefined, row.accountName]
    .filter(Boolean)
    .join(' · ');
}

const TONE_TEXT_CLASS: Record<MoneyTone, string> = {
  in: 'text-emerald-600 dark:text-emerald-400',
  out: 'text-red-600 dark:text-red-400',
  neutral: 'text-neutral-900 dark:text-neutral-50',
};

// Width of the revealed delete panel — also the swipe's open offset and the
// distance a fast/committed swipe must cross to snap open on release.
const DELETE_ACTION_WIDTH = 80;

function TxnListRow({
  row,
  onPress,
  onRequestDelete,
}: {
  row: TxnRow;
  onPress: () => void;
  onRequestDelete: (id: string) => void;
}) {
  const { color } = useAccent();
  const meta = rowMeta(row);
  const Icon = TYPE_ICON[row.type];
  const tone = TYPE_TONE[row.type];
  const badgeColor =
    tone === 'in' ? '#059669' : tone === 'out' ? '#dc2626' : color;

  // Custom swipe-to-reveal, built the same way as HomeScreen/InsightsCharts'
  // touch-scrub charts (PanResponder + Animated.Value, RN built-in — no new
  // native dependency) rather than pulling in react-native-gesture-handler,
  // whose Swipeable now requires react-native-reanimated as well.
  const translateX = useRef(new Animated.Value(0)).current;
  const openOffset = useRef(0);

  const closeRow = useCallback(() => {
    openOffset.current = 0;
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 0,
    }).start();
  }, [translateX]);

  // Snaps the row closed right away and hands off to the screen-level
  // ConfirmDialog — one dialog instance shared by the whole list rather
  // than each row owning its own modal.
  const requestDelete = useCallback(() => {
    closeRow();
    onRequestDelete(row.id);
  }, [closeRow, onRequestDelete, row.id]);

  const panResponder = useRef(
    PanResponder.create({
      // Only claims the gesture once movement is clearly horizontal —
      // otherwise a vertical scroll on the SectionList would get hijacked.
      onMoveShouldSetPanResponder: (_evt, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_evt, g) => {
        const next = Math.min(
          0,
          Math.max(-DELETE_ACTION_WIDTH, openOffset.current + g.dx),
        );
        translateX.setValue(next);
      },
      onPanResponderRelease: (_evt, g) => {
        const shouldOpen =
          openOffset.current + g.dx < -DELETE_ACTION_WIDTH / 2 || g.vx < -0.5;
        openOffset.current = shouldOpen ? -DELETE_ACTION_WIDTH : 0;
        Animated.spring(translateX, {
          toValue: openOffset.current,
          useNativeDriver: true,
          bounciness: 0,
        }).start();
      },
    }),
  ).current;

  return (
    <View className="overflow-hidden">
      <View
        className="absolute inset-y-0 right-0 items-center justify-center bg-red-600"
        style={{ width: DELETE_ACTION_WIDTH }}
      >
        <AnimatedPressable
          onPress={requestDelete}
          accessibilityLabel="Delete entry"
          className="h-full w-full items-center justify-center"
        >
          <Trash2 size={20} color="#fff" strokeWidth={2} />
        </AnimatedPressable>
      </View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        <AnimatedPressable
          onPress={onPress}
          className="flex-row items-center gap-3 border-b border-neutral-100 bg-white px-6 py-3 active:bg-neutral-50 active:opacity-70 dark:border-zinc-800 dark:bg-zinc-950 dark:active:bg-zinc-900"
        >
          <View
            className="size-9 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: `${badgeColor}1a` }}
          >
            <Icon size={16} strokeWidth={2} color={badgeColor} />
          </View>
          <View className="min-w-0 flex-1">
            <Text
              className="text-[17px] text-neutral-900 dark:text-neutral-50"
              numberOfLines={1}
            >
              {rowLabel(row)}
            </Text>
            {meta ? (
              <Text
                className="text-xs text-neutral-400 dark:text-neutral-500"
                numberOfLines={1}
              >
                {meta}
              </Text>
            ) : null}
            {row.note ? (
              <Text
                className="text-xs italic text-neutral-400 dark:text-neutral-500"
                numberOfLines={1}
              >
                {row.note}
              </Text>
            ) : null}
            {row.tagNames && row.tagNames.length > 0 ? (
              <View className="mt-1 flex-row flex-wrap gap-1">
                {row.tagNames.map(name => (
                  <View
                    key={name}
                    className="rounded-full bg-neutral-100 px-2 py-0.5 dark:bg-zinc-800"
                  >
                    <Text className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      #{name}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
          <Text
            className={`shrink-0 text-right text-[17px] font-semibold ${TONE_TEXT_CLASS[tone]}`}
          >
            {formatPKR(row.amount)}
          </Text>
        </AnimatedPressable>
      </Animated.View>
    </View>
  );
}

interface Section {
  title: string;
  outflow: number;
  data: TxnRow[];
}

export function HistoryScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { color } = useAccent();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [groups, setGroups] = useState<DayGroup[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<HistoryRange>({});
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(
    () => new Set(ALL_FILTER_KEYS),
  );
  const [sort, setSort] = useState<SortDir>('desc');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  // Empty set = "all accounts" — mirrors selectedFilters' "everything
  // selected" state without needing every account id known upfront.
  const [selectedAccountIds, setSelectedAccountIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    apiFetch<{ accounts: AccountOption[] }>('/api/nl/context')
      .then(res => setAccounts(res.accounts))
      .catch(() => {
        // Silent — the account filter just stays empty; every other part of
        // the screen still works off /api/transactions on its own.
      });
  }, []);

  const allFiltersSelected = selectedFilters.size === ALL_FILTER_KEYS.length;
  const noFiltersSelected = selectedFilters.size === 0;
  // Omitted entirely when everything's selected — that's the same as not
  // filtering at all, so the request stays identical to before this feature
  // existed rather than sending a "types=every,known,type" list every time.
  const typesParam = allFiltersSelected
    ? undefined
    : TYPE_FILTER_GROUPS.filter(g => selectedFilters.has(g.key))
        .flatMap(g => g.types)
        .join(',');
  // Empty selection means "all accounts" — omitted the same way an
  // all-types selection is, so the request is unchanged when unused.
  const accountsParam = selectedAccountIds.size
    ? Array.from(selectedAccountIds).join(',')
    : undefined;

  function toggleFilter(key: string) {
    setSelectedFilters(prev => {
      // Starting from "All" and tapping one chip means "just this one", not
      // "everything except this one" — matches how the chip row reads.
      const base = allFiltersSelected ? new Set<string>() : new Set(prev);
      if (base.has(key)) base.delete(key);
      else base.add(key);
      return base;
    });
  }

  function toggleAccount(id: string) {
    setSelectedAccountIds(prev => {
      const base = new Set(prev);
      if (base.has(id)) base.delete(id);
      else base.add(id);
      return base;
    });
  }

  function rangeQuery(
    r: HistoryRange,
    q: string,
    types: string | undefined,
    accountIds: string | undefined,
    sortDir: SortDir,
  ): string {
    const params = new URLSearchParams();
    if (r.from) params.set('from', r.from);
    if (r.to) params.set('to', r.to);
    if (q) params.set('q', q);
    if (types) params.set('types', types);
    if (accountIds) params.set('accounts', accountIds);
    if (sortDir === 'asc') params.set('sort', 'asc');
    return params.toString();
  }

  const load = useCallback(
    async (isRefresh = false) => {
      // Nothing selected means "show nothing" — resolved locally instead of
      // asking the backend for a filter that can never match anything.
      if (noFiltersSelected) {
        setGroups([]);
        setNextCursor(null);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const qs = rangeQuery(range, query, typesParam, accountsParam, sort);
        const page = await apiFetch<HistoryPage>(
          `/api/transactions${qs ? `?${qs}` : ''}`,
        );
        setGroups(page.groups);
        setNextCursor(page.nextCursor);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Couldn't reach the server.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range, query, typesParam, accountsParam, sort, noFiltersSelected],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Debounce the free-text search so keystrokes don't each trigger a fetch —
  // the effect timer restarts on every input change and only fires once
  // typing pauses.
  useEffect(() => {
    searchDebounce.current = setTimeout(() => {
      setQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (searchDebounce.current) clearTimeout(searchDebounce.current);
    };
  }, [searchInput]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const qs = rangeQuery(range, query, typesParam, accountsParam, sort);
      const params = new URLSearchParams(qs);
      params.set('cursor', nextCursor);
      const page = await apiFetch<HistoryPage>(
        `/api/transactions?${params.toString()}`,
      );
      setGroups(prev => mergeGroups(prev ?? [], page.groups));
      setNextCursor(page.nextCursor);
    } catch {
      // Silent — the user can just scroll up and try again; a toast/banner
      // for pagination failures is more machinery than this needs.
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, loadingMore, range, query, typesParam, accountsParam, sort]);

  // Row stays put until the delete actually succeeds — simpler than an
  // optimistic-remove-then-revert dance, and a DELETE call is fast enough
  // that the row disappearing a beat later than the tap doesn't read as lag.
  const handleDelete = useCallback(async (id: string) => {
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      setGroups(prev =>
        (prev ?? [])
          .map(g => ({ ...g, rows: g.rows.filter(r => r.id !== id) }))
          .filter(g => g.rows.length > 0),
      );
      setToast({ message: 'Entry deleted.' });
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError ? err.message : "Couldn't delete that.",
        tone: 'error',
      });
    }
  }, []);

  const sections: Section[] = (groups ?? []).map(g => ({
    title: g.label,
    outflow: g.outflow,
    data: g.rows,
  }));

  return (
    <View
      className="flex-1 bg-white dark:bg-zinc-950"
      style={{ paddingTop: insets.top }}
    >
      <View className="px-6 pb-2 pt-4">
        <PageTitle>History</PageTitle>
      </View>
      <View className="flex-row items-center gap-2 px-6 mb-3">
        <View className="h-[46px] min-w-0 flex-1 flex-row items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 dark:border-zinc-800 dark:bg-zinc-900">
          <Search size={16} strokeWidth={1.75} color={iconMuted(isDark)} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search entries…"
            placeholderTextColor={placeholder(isDark)}
            className="min-w-0 flex-1 text-neutral-900 dark:text-neutral-50"
          />
          {searchInput ? (
            <AnimatedPressable
              onPress={() => setSearchInput('')}
              accessibilityLabel="Clear search"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              className="items-center justify-center p-2"
            >
              <X size={14} strokeWidth={2} color={iconMuted(isDark)} />
            </AnimatedPressable>
          ) : null}
        </View>
        <SortButton sort={sort} onChange={setSort} />
        <FilterButton
          active={!allFiltersSelected}
          onPress={() => setFilterSheetOpen(true)}
        />
        <AccountFilterButton
          active={selectedAccountIds.size > 0}
          onPress={() => setAccountSheetOpen(true)}
        />
      </View>
      <HistoryFilter range={range} onChange={setRange} />
      <TypeFilterSheet
        visible={filterSheetOpen}
        selected={selectedFilters}
        onToggle={toggleFilter}
        onSelectAll={() => setSelectedFilters(new Set(ALL_FILTER_KEYS))}
        onClose={() => setFilterSheetOpen(false)}
      />
      <AccountFilterSheet
        visible={accountSheetOpen}
        accounts={accounts}
        selected={selectedAccountIds}
        onToggle={toggleAccount}
        onSelectAll={() => setSelectedAccountIds(new Set())}
        onClose={() => setAccountSheetOpen(false)}
      />
      {loading ? (
        <SkeletonList />
      ) : error || !groups ? (
        <View className="flex-1 items-center justify-center px-6">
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
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          renderItem={({ item, index }) => (
            <AnimatedListItem index={index}>
              <TxnListRow
                row={item}
                onPress={() =>
                  navigation.navigate('TxnDetail', { id: item.id })
                }
                onRequestDelete={setPendingDeleteId}
              />
            </AnimatedListItem>
          )}
          renderSectionHeader={({ section }) => (
            <View className="bg-white px-6 pb-2 pt-4 dark:bg-zinc-950">
              <SectionLabel
                meta={
                  section.outflow > 0 ? formatPKR(section.outflow) : undefined
                }
              >
                {section.title}
              </SectionLabel>
            </View>
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
            />
          }
          ListEmptyComponent={
            noFiltersSelected ? (
              <EmptyState
                icon={Inbox}
                title="No filters selected"
                message="Pick at least one type to see entries."
                actionLabel="Show all"
                onAction={() => setSelectedFilters(new Set(ALL_FILTER_KEYS))}
              />
            ) : query ? (
              <EmptyState
                icon={Search}
                title={`No entries match "${query}"`}
                message="Try a different word, or clear the search."
              />
            ) : !allFiltersSelected ? (
              <EmptyState
                icon={Inbox}
                title="No matching entries"
                message="Nothing in this range matches the selected filters."
                actionLabel="Show all"
                onAction={() => setSelectedFilters(new Set(ALL_FILTER_KEYS))}
              />
            ) : (
              <EmptyState
                icon={Inbox}
                title="No entries yet"
                message="Everything you add shows up here."
                actionLabel="Add an entry"
                onAction={() => navigation.navigate('AddTab')}
              />
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <View className="py-4">
                <ActivityIndicator color={color} />
              </View>
            ) : null
          }
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        />
      )}
      <Toast toast={toast} onHide={() => setToast(null)} />
      <ConfirmDialog
        visible={pendingDeleteId !== null}
        title="Delete this entry?"
        message="This can’t be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          const id = pendingDeleteId;
          setPendingDeleteId(null);
          if (id) handleDelete(id);
        }}
      />
    </View>
  );
}
