import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  ActivityIndicator,
  SectionList,
  RefreshControl,
  Animated,
  PanResponder,
  ScrollView,
} from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
import { AppText as Text } from '../components/ui/AppText';
import { Search, CircleX, Inbox, CloudOff } from 'lucide-react-native';
import { AnimatedPressable } from '../components/AnimatedPressable';
import {
  HistoryFilter,
  FilterSheet,
  CheckMark,
  type HistoryRange,
} from '../components/HistoryFilter';
import { SkeletonList } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Toast, type ToastState } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  CategoryIcon,
  Chip,
  DoubleRule,
  Group,
  IconSquare,
  LargeTitle,
  Row,
  accountSpec,
  useIsDark,
} from '../components/ui/Kit';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch, ApiError, peekCache } from '../lib/api';
import { PLACEHOLDER, border, tint } from '../lib/colors';
import { rs, rsWhole, useHideAmounts } from '../lib/money';
import { useScrollReset } from '../lib/useScrollReset';

// Keeps typing from spamming /api/transactions on every keystroke.
const SEARCH_DEBOUNCE_MS = 300;

export const DELETE_TITLE = 'Delete this entry?';
export const DELETE_MESSAGE =
  'This also reverses the account balance. The entry stays in the record — it isn’t permanently erased.';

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

// Which way money moved: expenses/outflows read in the normal label color,
// inflows in green with "+", transfers/adjustments in secondary gray.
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

const TONE_TEXT_CLASS: Record<MoneyTone, string> = {
  in: 'text-positive dark:text-positive-dark',
  out: 'text-negative dark:text-negative-dark',
  neutral: 'text-secondary dark:text-secondary-dark',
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

// One filter per user-facing category, each covering the underlying TxnTypes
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

type SortDir = 'desc' | 'asc';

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
  const allSelected = selected.size === ALL_FILTER_KEYS.length;
  return (
    <FilterSheet visible={visible} title="Entry types" onClose={onClose}>
      <Group className="mt-2">
        <Row
          first
          title="All types"
          onPress={onSelectAll}
          right={<CheckMark on={allSelected} />}
        />
        {TYPE_FILTER_GROUPS.map(g => (
          <Row
            key={g.key}
            title={g.label}
            onPress={() => onToggle(g.key)}
            right={<CheckMark on={!allSelected && selected.has(g.key)} />}
          />
        ))}
      </Group>
    </FilterSheet>
  );
}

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
  const allSelected = selected.size === 0;
  return (
    <FilterSheet visible={visible} title="Accounts" onClose={onClose}>
      <ScrollView className="mt-2 max-h-[420px]">
        <Group>
          <Row
            first
            title="All accounts"
            onPress={onSelectAll}
            right={<CheckMark on={allSelected} />}
          />
          {accounts.map(a => {
            const spec = accountSpec(a.type, a.name);
            return (
              <Row
                key={a.id}
                left={
                  <IconSquare icon={spec.icon} color={spec.color} size={28} />
                }
                title={a.name}
                onPress={() => onToggle(a.id)}
                right={<CheckMark on={!allSelected && selected.has(a.id)} />}
              />
            );
          })}
        </Group>
      </ScrollView>
    </FilterSheet>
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
  let meta: string;
  if (row.type === 'transfer' && row.toAccountName) {
    meta = `${row.accountName ?? ''} → ${row.toAccountName}`;
  } else if (row.personName || row.holdingName) {
    meta = [TYPE_LABEL[row.type], row.accountName].filter(Boolean).join(' · ');
  } else {
    meta = [row.item ? row.categoryPath : undefined, row.accountName]
      .filter(Boolean)
      .join(' · ');
  }
  const tags = (row.tagNames ?? []).map(t => `#${t}`);
  return [meta, ...tags].filter(Boolean).join(' · ');
}

// Category name for icon lookup — non-ledger types map to the Kit's
// transfer/loan/invest/income rules instead of whatever category they carry.
function iconName(row: TxnRow): string | undefined {
  switch (row.type) {
    case 'expense':
      return row.categoryPath ?? row.item;
    case 'transfer':
      return 'transfer';
    case 'adjustment':
      return 'adjustment';
    case 'income':
    case 'dividend':
      return 'income';
    case 'investment_buy':
    case 'investment_sell':
      return 'invest';
    default:
      return 'loan';
  }
}

// Width of the revealed delete panel — also the swipe's open offset and the
// distance a fast/committed swipe must cross to snap open on release.
const DELETE_ACTION_WIDTH = 80;

function TxnListRow({
  row,
  first,
  last,
  onPress,
  onRequestDelete,
}: {
  row: TxnRow;
  first: boolean;
  last: boolean;
  onPress: () => void;
  onRequestDelete: (id: string) => void;
}) {
  const { show } = useHideAmounts();
  const meta = rowMeta(row);
  const tone = TYPE_TONE[row.type];

  // Custom swipe-to-reveal (PanResponder + Animated.Value, RN built-in — no
  // new native dependency) rather than react-native-gesture-handler, whose
  // Swipeable now requires react-native-reanimated as well.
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

  const amountText =
    tone === 'in' ? rs(row.amount, { sign: true }) : rs(row.amount);

  return (
    <View
      className={`mx-4 overflow-hidden bg-surface dark:bg-surface-dark ${
        first ? 'rounded-t-xl' : ''
      } ${last ? 'rounded-b-xl' : ''}`}
    >
      {/* Hidden at rest: Android antialiasing leaks the red through the rounded corners. */}
      <Animated.View
        className="absolute inset-y-0 right-0 bg-delete"
        style={{
          width: DELETE_ACTION_WIDTH,
          opacity: translateX.interpolate({
            inputRange: [-1, 0],
            outputRange: [1, 0],
            extrapolate: 'clamp',
          }),
        }}
      >
        <AnimatedPressable
          onPress={requestDelete}
          accessibilityLabel="Delete entry"
          className="h-full w-full items-center justify-center"
        >
          <Text className="text-[15px] font-semibold text-white">Delete</Text>
        </AnimatedPressable>
      </Animated.View>

      <Animated.View
        className="bg-surface dark:bg-surface-dark"
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        <Row
          first={first}
          left={<CategoryIcon name={iconName(row)} />}
          title={rowLabel(row)}
          subtitle={
            meta || row.note ? (
              <View>
                {meta ? (
                  <Text
                    className="mt-0.5 text-[13px] text-secondary dark:text-secondary-dark"
                    numberOfLines={1}
                  >
                    {meta}
                  </Text>
                ) : null}
                {row.note ? (
                  <Text
                    className="text-[13px] text-secondary dark:text-secondary-dark"
                    numberOfLines={1}
                  >
                    {row.note}
                  </Text>
                ) : null}
              </View>
            ) : undefined
          }
          value={show(amountText)}
          valueClassName={TONE_TEXT_CLASS[tone]}
          onPress={onPress}
        />
      </Animated.View>
    </View>
  );
}

interface Section {
  title: string;
  outflow: number;
  data: TxnRow[];
}

function typeChipLabel(selected: Set<string>): string {
  if (selected.size === ALL_FILTER_KEYS.length) return 'Type';
  if (selected.size === 1) {
    const key = Array.from(selected)[0];
    return TYPE_FILTER_GROUPS.find(g => g.key === key)?.label ?? 'Type';
  }
  return `${selected.size} types`;
}

function accountChipLabel(
  selected: Set<string>,
  accounts: AccountOption[],
): string {
  if (selected.size === 0) return 'Account';
  if (selected.size === 1) {
    const id = Array.from(selected)[0];
    return accounts.find(a => a.id === id)?.name ?? 'Account';
  }
  return `${selected.size} accounts`;
}

export function HistoryScreen({ navigation }: any) {
  const scrollRef = useScrollReset<SectionList<any, any>>();
  const insets = useSafeAreaInsets();
  const isDark = useIsDark();
  const accent = tint(isDark);
  const { show } = useHideAmounts();
  const cachedFirst = peekCache<HistoryPage>('/api/transactions');
  const [groups, setGroups] = useState<DayGroup[] | null>(cachedFirst?.groups ?? null);
  const [nextCursor, setNextCursor] = useState<string | null>(cachedFirst?.nextCursor ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!cachedFirst);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<HistoryRange>({});
  const [searchInput, setSearchInput] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(
    () => new Set(ALL_FILTER_KEYS),
  );
  const [sort, setSort] = useState<SortDir>('desc');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [accounts, setAccounts] = useState<AccountOption[]>(
    () => peekCache<{ accounts: AccountOption[] }>('/api/nl/context')?.accounts ?? [],
  );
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
  // Omitted entirely when everything's selected — same as not filtering, so
  // the request stays identical to an unfiltered one.
  const typesParam = allFiltersSelected
    ? undefined
    : TYPE_FILTER_GROUPS.filter(g => selectedFilters.has(g.key))
        .flatMap(g => g.types)
        .join(',');
  const accountsParam = selectedAccountIds.size
    ? Array.from(selectedAccountIds).join(',')
    : undefined;

  function toggleFilter(key: string) {
    setSelectedFilters(prev => {
      // Starting from "All" and tapping one type means "just this one", not
      // "everything except this one".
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
    async (isRefresh = false, silent = false) => {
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
      const qs = rangeQuery(range, query, typesParam, accountsParam, sort);
      const path = `/api/transactions${qs ? `?${qs}` : ''}`;
      const cached = peekCache<HistoryPage>(path);
      if (cached && !isRefresh) {
        setGroups(cached.groups);
        setNextCursor(cached.nextCursor);
        silent = true;
      }
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      setError(null);
      try {
        const page = await apiFetch<HistoryPage>(path);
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

  // Coming back to the tab (e.g. right after saving an entry) refetches
  // quietly, so the new row is there without a skeleton flash.
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let first = true;
    return navigation.addListener('focus', () => {
      if (first) {
        first = false;
        return;
      }
      loadRef.current(false, true);
    });
  }, [navigation]);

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
      // Silent — the user can just scroll and try again.
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, loadingMore, range, query, typesParam, accountsParam, sort]);

  // Row stays put until the delete actually succeeds — simpler than an
  // optimistic-remove-then-revert dance.
  const handleDelete = useCallback(async (id: string) => {
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      setGroups(prev =>
        (prev ?? [])
          .map(g => ({ ...g, rows: g.rows.filter(r => r.id !== id) }))
          .filter(g => g.rows.length > 0),
      );
      setToast({ message: 'Entry deleted' });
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
    <View className="flex-1 bg-grouped dark:bg-grouped-dark">
      <LargeTitle title="Activity" top={insets.top} />
      <View className="mx-4 mt-2 h-9 flex-row items-center gap-2 rounded-[10px] bg-field px-2 dark:bg-field-dark">
        <Search size={16} strokeWidth={1.75} color={PLACEHOLDER} />
        <TextInput
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Search"
          placeholderTextColor={PLACEHOLDER}
          returnKeyType="search"
          className="min-w-0 flex-1 py-0 text-[17px] text-label dark:text-label-dark"
        />
        {searchInput ? (
          <AnimatedPressable
            onPress={() => setSearchInput('')}
            accessibilityLabel="Clear search"
            hitSlop={10}
          >
            <CircleX size={16} strokeWidth={1.75} color={PLACEHOLDER} />
          </AnimatedPressable>
        ) : null}
      </View>
      <View
        className="z-10 h-[58px] bg-grouped dark:bg-grouped-dark"
        style={
          scrolled
            ? { borderBottomWidth: 0.5, borderBottomColor: border(isDark) }
            : undefined
        }
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            gap: 8,
            paddingHorizontal: 16,
            alignItems: 'center',
            height: 58,
          }}
        >
          <HistoryFilter range={range} onChange={setRange} />
          <Chip
            label={typeChipLabel(selectedFilters)}
            selected={!allFiltersSelected}
            dropdown
            onPress={() => setFilterSheetOpen(true)}
          />
          <Chip
            label={accountChipLabel(selectedAccountIds, accounts)}
            selected={selectedAccountIds.size > 0}
            dropdown
            onPress={() => setAccountSheetOpen(true)}
          />
          <Chip
            label={sort === 'desc' ? 'Newest first' : 'Oldest first'}
            selected={sort === 'asc'}
            onPress={() => setSort(sort === 'desc' ? 'asc' : 'desc')}
          />
        </ScrollView>
      </View>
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
        <Group className="mt-4">
          <SkeletonList />
        </Group>
      ) : error || !groups ? (
        <EmptyState
          icon={CloudOff}
          title="Couldn't load activity"
          message={error ?? "Couldn't reach the server."}
          actionLabel="Retry"
          onAction={() => load()}
        />
      ) : (
        <SectionList
          ref={scrollRef}
          sections={sections}
          keyExtractor={item => item.id}
          stickySectionHeadersEnabled={false}
          onScroll={e => setScrolled(e.nativeEvent.contentOffset.y > 2)}
          scrollEventThrottle={32}
          keyboardDismissMode="on-drag"
          renderItem={({ item, index, section }) => (
            <TxnListRow
              row={item}
              first={index === 0}
              last={index === section.data.length - 1}
              onPress={() => navigation.navigate('TxnDetail', { id: item.id })}
              onRequestDelete={setPendingDeleteId}
            />
          )}
          renderSectionHeader={({ section }) => (
            <View className="flex-row items-baseline justify-between px-5 pb-2 pt-6">
              <Text className="text-[13px] font-medium text-secondary dark:text-secondary-dark">
                {section.title}
              </Text>
              {section.outflow > 0 ? (
                <View>
                  <Text className="text-[13px] tabular-nums text-secondary dark:text-secondary-dark">
                    {show(rsWhole(section.outflow))}
                  </Text>
                  <DoubleRule className="mt-0.5" />
                </View>
              ) : null}
            </View>
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={accent}
              colors={[accent]}
            />
          }
          ListEmptyComponent={
            noFiltersSelected ? (
              <EmptyState
                icon={Inbox}
                title="No types selected"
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
                <ActivityIndicator color={accent} />
              </View>
            ) : null
          }
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        />
      )}
      <Toast toast={toast} onHide={() => setToast(null)} />
      <ConfirmDialog
        visible={pendingDeleteId !== null}
        title={DELETE_TITLE}
        message={DELETE_MESSAGE}
        confirmLabel="Delete"
        cancelLabel="Keep it"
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
