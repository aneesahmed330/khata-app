// Derived views over the ledger: recurring payments, the month-end forecast,
// unusual spending, the daily heatmap and the net worth timeline. Everything is
// computed from one read of the user's live transactions, so the numbers on
// Home, Insights and Net worth always agree with each other.
import type { ObjectId } from "mongodb";
import type { UserScope } from "./scope";
import type { CategoryDoc, TransactionDoc } from "./types";
import { ACCOUNT_SIGN } from "./ledger";
import { fetchNetWorth, type NetWorth } from "./dashboard";

const TZ = "Asia/Karachi";
const DAY = 86_400_000;

/** Calendar day "YYYY-MM-DD" as seen in Pakistan. */
export function dayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
const monthKey = (date: Date) => dayKey(date).slice(0, 7);
const dayOfMonth = (date: Date) => Number(dayKey(date).slice(8, 10));

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
}

export interface Ledger {
  txns: TransactionDoc[];
  expenses: TransactionDoc[];
  categories: Map<string, CategoryDoc>;
  netWorth: NetWorth;
  now: Date;
}

export async function loadLedger(scope: UserScope): Promise<Ledger> {
  const [txns, categories, netWorth] = await Promise.all([
    scope.transactions
      .find({ deleted_at: { $exists: false } })
      .sort({ date: 1 })
      .toArray(),
    scope.categories.find({}).toArray(),
    fetchNetWorth(scope),
  ]);
  return {
    txns,
    expenses: txns.filter((t) => t.type === "expense"),
    categories: new Map(
      categories.map((c) => [c._id.toHexString(), c] as const),
    ),
    netWorth,
    now: new Date(),
  };
}

export function categoryPath(ledger: Ledger, id?: ObjectId): string | null {
  if (!id) return null;
  const c = ledger.categories.get(id.toHexString());
  if (!c) return null;
  const parent = c.parent_id
    ? ledger.categories.get(c.parent_id.toHexString())
    : null;
  return parent ? `${parent.name} › ${c.name}` : c.name;
}

// ── Recurring payments ────────────────────────────────────────────────────

export interface Recurring {
  key: string;
  name: string;
  category: string | null;
  /** Typical amount of one payment. */
  amount: number;
  /** Typical spend per month (amount × payments per month). */
  monthly: number;
  months: number;
  lastDate: string;
  /** Day of month it usually lands on. */
  usualDay: number;
  nextDue: string;
  paidThisMonth: boolean;
}

const normItem = (s?: string) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A payment counts as recurring when the same item (in the same category) shows
 *  up in at least 3 different months of the last year, at most twice a month,
 *  for a steady amount. Months may be missing (logging gaps), so it keys on
 *  "which months" rather than the gap between payments. */
export function findRecurring(ledger: Ledger): Recurring[] {
  const since = new Date(ledger.now.getTime() - 365 * DAY);
  const groups = new Map<string, TransactionDoc[]>();
  for (const t of ledger.expenses) {
    if (t.date < since) continue;
    const item = normItem(t.item);
    if (!item || item.includes("unknown")) continue;
    const key = `${item}|${t.category_id?.toHexString() ?? ""}`;
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  const thisMonth = monthKey(ledger.now);
  const out: Recurring[] = [];
  for (const [key, list] of groups) {
    const perMonth = new Map<string, number>();
    for (const t of list)
      perMonth.set(monthKey(t.date), (perMonth.get(monthKey(t.date)) ?? 0) + 1);
    if (perMonth.size < 3) continue;
    if (Math.max(...perMonth.values()) > 2) continue;

    const amounts = list.map((t) => t.amount);
    const typical = median(amounts);
    // Steady amount: most payments within ±40% of the typical one.
    const steady =
      amounts.filter((a) => Math.abs(a - typical) <= typical * 0.4).length /
      amounts.length;
    if (steady < 0.6) continue;

    const last = list[list.length - 1]!;
    const usualDay = Math.round(median(list.map((t) => dayOfMonth(t.date))));
    const paidThisMonth = perMonth.has(thisMonth);
    const [y, m] = thisMonth.split("-").map(Number);
    const due = paidThisMonth
      ? new Date(Date.UTC(y!, m!, usualDay))
      : new Date(Date.UTC(y!, m! - 1, usualDay));
    const perMonthCount = median([...perMonth.values()]);

    out.push({
      key,
      name: last.item!,
      category: categoryPath(ledger, last.category_id),
      amount: Math.round(typical),
      monthly: Math.round(typical * perMonthCount),
      months: perMonth.size,
      lastDate: dayKey(last.date),
      usualDay,
      nextDue: due.toISOString().slice(0, 10),
      paidThisMonth,
    });
  }
  return out.sort((a, b) => b.monthly - a.monthly);
}

// ── Month-end forecast ────────────────────────────────────────────────────

export interface Forecast {
  spentSoFar: number;
  projected: number;
  /** Everyday spending expected for the rest of the month. */
  everydayRemaining: number;
  /** Recurring payments not yet made this month. */
  recurringRemaining: number;
  lastMonthTotal: number;
  daysLeft: number;
  daysInMonth: number;
  /** Cumulative actual spend by day, then the projected path to month end. */
  actual: number[];
  path: number[];
}

/** Spent so far + a typical day's everyday spending for each day left + the
 *  recurring payments still due. "Typical day" is the last 90 days of logged
 *  spending without recurring payments and without the top 5% one-off
 *  purchases, so a single big buy does not inflate every future day. */
export function forecastMonth(
  ledger: Ledger,
  recurring: Recurring[],
): Forecast {
  const now = ledger.now;
  const thisMonth = monthKey(now);
  const [y, m] = thisMonth.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const today = dayOfMonth(now);
  const daysLeft = daysInMonth - today;

  const recurringKeys = new Set(recurring.map((r) => r.key));
  const isRecurring = (t: TransactionDoc) =>
    recurringKeys.has(
      `${normItem(t.item)}|${t.category_id?.toHexString() ?? ""}`,
    );

  // A typical day = the average of the last 90 logged days with the busiest 25%
  // of days left out, so one wedding or one renovation does not inflate
  // every future day. Days with no entries at all are skipped, so a gap in
  // the diary does not read as days of zero spending.
  const since = new Date(now.getTime() - 90 * DAY);
  const loggedDays = new Set(ledger.txns.filter((t) => t.date >= since).map((t) => dayKey(t.date)));
  const dayTotals = new Map<string, number>([...loggedDays].map((k) => [k, 0]));
  for (const t of ledger.expenses) {
    if (t.date < since || isRecurring(t)) continue;
    const k = dayKey(t.date);
    dayTotals.set(k, (dayTotals.get(k) ?? 0) + t.amount);
  }
  const days = [...dayTotals.values()].sort((a, b) => a - b);
  const kept = days.slice(0, Math.max(1, Math.ceil(days.length * 0.75)));
  const daily = days.length ? kept.reduce((s, v) => s + v, 0) / kept.length : 0;

  const monthExpenses = ledger.expenses.filter(
    (t) => monthKey(t.date) === thisMonth,
  );
  const spentSoFar = monthExpenses.reduce((s, t) => s + t.amount, 0);
  const recurringRemaining = recurring
    .filter((r) => !r.paidThisMonth)
    .reduce((s, r) => s + r.amount, 0);
  const everydayRemaining = Math.round(daily * daysLeft);

  const lastMonthKey = monthKey(new Date(Date.UTC(y!, m! - 2, 15)));
  const lastMonthTotal = ledger.expenses
    .filter((t) => monthKey(t.date) === lastMonthKey)
    .reduce((s, t) => s + t.amount, 0);

  const byDay = new Array<number>(daysInMonth).fill(0);
  for (const t of monthExpenses) byDay[dayOfMonth(t.date) - 1]! += t.amount;
  const actual: number[] = [];
  let run = 0;
  for (let d = 0; d < today; d++) actual.push((run += byDay[d]!));
  const path: number[] = [];
  const projected = spentSoFar + everydayRemaining + recurringRemaining;
  for (let d = today; d < daysInMonth; d++) {
    const frac = (d - today + 1) / Math.max(daysLeft, 1);
    path.push(spentSoFar + (everydayRemaining + recurringRemaining) * frac);
  }

  return {
    spentSoFar,
    projected: Math.round(projected),
    everydayRemaining,
    recurringRemaining,
    lastMonthTotal,
    daysLeft,
    daysInMonth,
    actual,
    path,
  };
}

// ── Unusual spending ──────────────────────────────────────────────────────

export interface Anomaly {
  kind: "category-month" | "category-week" | "big-purchase";
  title: string;
  detail: string;
  amount: number;
  baseline: number;
  href: string;
}

/** Three checks, strongest first:
 *  - a root category this month vs the same days of the previous 3 months
 *  - a leaf category this week vs its weekly average over the 12 weeks before
 *  - one purchase in the last 14 days at least 3× that category's usual entry */
export function findAnomalies(ledger: Ledger): Anomaly[] {
  const now = ledger.now;
  const out: Anomaly[] = [];
  const today = dayOfMonth(now);
  const thisMonth = monthKey(now);
  const [y, m] = thisMonth.split("-").map(Number);

  const rootOf = (t: TransactionDoc) =>
    t.root_category_id?.toHexString() ?? null;
  const nameOf = (id: string) =>
    ledger.categories.get(id)?.name ?? "Uncategorised";

  // Root category, month to date vs the same days of earlier months.
  const mtd = new Map<string, number>();
  const prev = new Map<string, number[]>();
  for (let back = 1; back <= 3; back++) {
    const key = monthKey(new Date(Date.UTC(y!, m! - 1 - back, 15)));
    const sums = new Map<string, number>();
    let logged = false;
    for (const t of ledger.expenses) {
      if (monthKey(t.date) !== key) continue;
      logged = true;
      if (dayOfMonth(t.date) > today) continue;
      const r = rootOf(t);
      if (r) sums.set(r, (sums.get(r) ?? 0) + t.amount);
    }
    if (!logged) continue;
    for (const id of ledger.categories.keys()) {
      const list = prev.get(id) ?? [];
      list.push(sums.get(id) ?? 0);
      prev.set(id, list);
    }
  }
  for (const t of ledger.expenses) {
    if (monthKey(t.date) !== thisMonth) continue;
    const r = rootOf(t);
    if (r) mtd.set(r, (mtd.get(r) ?? 0) + t.amount);
  }
  const flaggedRoots = new Set<string>();
  for (const [id, spent] of mtd) {
    const hist = prev.get(id);
    if (!hist || hist.length < 2) continue;
    const avg = hist.reduce((s, v) => s + v, 0) / hist.length;
    if (avg <= 0 || spent < avg * 1.5 || spent - avg < 1500) continue;
    flaggedRoots.add(id);
    out.push({
      kind: "category-month",
      title: `${nameOf(id)} is running high`,
      detail: `${(spent / avg).toFixed(1)}× the usual for the first ${today} days of a month`,
      amount: spent,
      baseline: avg,
      href: `/history?q=${encodeURIComponent(nameOf(id))}`,
    });
  }

  // Leaf category, last 7 days vs weekly average of the 12 weeks before.
  const weekStart = new Date(now.getTime() - 7 * DAY);
  const baseStart = new Date(now.getTime() - 91 * DAY);
  const week = new Map<string, number>();
  const base = new Map<string, number>();
  for (const t of ledger.expenses) {
    const id = t.category_id?.toHexString();
    if (!id) continue;
    if (t.date >= weekStart) week.set(id, (week.get(id) ?? 0) + t.amount);
    else if (t.date >= baseStart) base.set(id, (base.get(id) ?? 0) + t.amount);
  }
  for (const [id, spent] of week) {
    const avg = (base.get(id) ?? 0) / 12;
    if (avg <= 0 || spent < avg * 2 || spent - avg < 800) continue;
    if (
      out.some(
        (a) =>
          a.kind === "category-month" &&
          a.title.startsWith(
            nameOf(ledger.categories.get(id)?.root_id.toHexString() ?? id),
          ),
      )
    )
      continue;
    out.push({
      kind: "category-week",
      title: `${nameOf(id)} this week`,
      detail: `${(spent / avg).toFixed(1)}× your weekly average`,
      amount: spent,
      baseline: avg,
      href: `/history?q=${encodeURIComponent(nameOf(id))}`,
    });
  }

  // One unusually large purchase.
  const recent = new Date(now.getTime() - 14 * DAY);
  const byCat = new Map<string, number[]>();
  for (const t of ledger.expenses) {
    const id = t.category_id?.toHexString();
    if (!id || t.date >= recent) continue;
    const list = byCat.get(id) ?? [];
    list.push(t.amount);
    byCat.set(id, list);
  }
  for (const t of ledger.expenses) {
    if (t.date < recent) continue;
    const id = t.category_id?.toHexString();
    const hist = id ? byCat.get(id) : undefined;
    if (!hist || hist.length < 4) continue;
    const usual = median(hist);
    if (t.amount < usual * 3 || t.amount < 2000) continue;
    out.push({
      kind: "big-purchase",
      title: `${t.item ?? nameOf(id!)} was a big one`,
      detail: `${(t.amount / usual).toFixed(1)}× a usual ${nameOf(id!)} entry`,
      amount: t.amount,
      baseline: usual,
      href: `/txn/${t._id.toHexString()}`,
    });
  }

  return out
    .sort((a, b) => b.amount - b.baseline - (a.amount - a.baseline))
    .slice(0, 4);
}

// ── Heatmap ───────────────────────────────────────────────────────────────

export interface HeatDay {
  key: string;
  value: number;
  count: number;
}

/** Daily spending for the last 53 weeks, oldest first, starting on a Monday. */
export function dailyHeat(ledger: Ledger): HeatDay[] {
  const totals = new Map<string, { value: number; count: number }>();
  for (const t of ledger.expenses) {
    const k = dayKey(t.date);
    const cur = totals.get(k) ?? { value: 0, count: 0 };
    cur.value += t.amount;
    cur.count += 1;
    totals.set(k, cur);
  }
  const [y, m, d] = dayKey(ledger.now).split("-").map(Number);
  const end = new Date(Date.UTC(y!, m! - 1, d!));
  const start = new Date(end.getTime() - 52 * 7 * DAY);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const out: HeatDay[] = [];
  for (let c = start; c <= end; c = new Date(c.getTime() + DAY)) {
    const k = c.toISOString().slice(0, 10);
    out.push({
      key: k,
      value: totals.get(k)?.value ?? 0,
      count: totals.get(k)?.count ?? 0,
    });
  }
  return out;
}

// ── Net worth over time ───────────────────────────────────────────────────

export interface WorthPoint {
  key: string;
  total: number;
  liquid: number;
  invested: number;
  loans: number;
}

/** Walks back from today's net worth, undoing each transaction, and samples the
 *  end of every week. Investments are tracked at cost on the way back (only the
 *  latest market value is known), and accounts or loans kept out of net worth
 *  are left out of the history too. */
export function netWorthHistory(ledger: Ledger, accountsCounted: Set<string>): WorthPoint[] {
  const nw = ledger.netWorth;
  const counted = (id?: ObjectId) => !!id && accountsCounted.has(id.toHexString());
  const txns = [...ledger.txns].sort((a, b) => b.date.getTime() - a.date.getTime());
  if (txns.length === 0) return [];

  // Accounts and loans: walk back from today, undoing each transaction.
  let liquid = nw.liquid;
  let loans = nw.loansCounted ? nw.receivable - nw.owed : 0;
  // Investments: only today's value is known, so history uses money put in
  // (buys minus sells), scaled so the last point meets today's value.
  const showInvested = nw.investmentsCounted && nw.invested > 0;
  let netCost = 0;
  for (const t of txns) {
    if (t.type === "investment_buy") netCost += t.amount;
    if (t.type === "investment_sell") netCost -= t.amount;
  }
  const scale = showInvested && netCost > 0 ? nw.invested / netCost : 0;

  const [y, m, d] = dayKey(ledger.now).split("-").map(Number);
  const endOfToday = new Date(Date.UTC(y!, m! - 1, d!, 23, 59, 59) - 5 * 3_600_000);
  const points: WorthPoint[] = [];
  const push = (key: string) => {
    const invested = showInvested ? Math.max(0, netCost * scale) : 0;
    points.push({ key, total: Math.round(liquid + invested + loans), liquid: Math.round(liquid), invested: Math.round(invested), loans: Math.round(loans) });
  };
  push(dayKey(ledger.now));

  // History starts once every counted account has its opening entry, so the
  // chart does not begin with a fake climb from zero while accounts were
  // still being added.
  const firstPerAccount = new Map<string, Date>();
  for (const t of txns) if (t.account_id && counted(t.account_id)) firstPerAccount.set(t.account_id.toHexString(), t.date);
  const start = firstPerAccount.size ? new Date(Math.max(...[...firstPerAccount.values()].map((x) => x.getTime()))) : txns[txns.length - 1]!.date;

  let i = 0;
  for (let cursor = new Date(endOfToday.getTime() - 7 * DAY); cursor >= start; cursor = new Date(cursor.getTime() - 7 * DAY)) {
    while (i < txns.length && txns[i]!.date > cursor) {
      const t = txns[i++]!;
      if (t.type === "transfer") {
        if (counted(t.account_id)) liquid += t.amount;
        if (counted(t.to_account_id)) liquid -= t.amount;
      } else if (counted(t.account_id)) {
        liquid -= ACCOUNT_SIGN[t.type] * t.amount;
      }
      if (t.type === "investment_buy") netCost -= t.amount;
      if (t.type === "investment_sell") netCost += t.amount;
      if (nw.loansCounted) {
        if (t.type === "loan_given") loans -= t.amount;
        if (t.type === "repayment_in") loans += t.amount;
        if (t.type === "loan_taken") loans += t.amount;
        if (t.type === "repayment_out") loans -= t.amount;
      }
    }
    push(dayKey(cursor));
  }
  return points.reverse();
}

// ── Tags ──────────────────────────────────────────────────────────────────

export interface TagTotal {
  id: string;
  name: string;
  total: number;
  count: number;
  thisMonth: number;
  last: string | null;
}

export function tagTotals(
  ledger: Ledger,
  tags: { _id: ObjectId; name: string }[],
): TagTotal[] {
  const thisMonth = monthKey(ledger.now);
  const out = tags.map((tag) => {
    const id = tag._id.toHexString();
    const list = ledger.expenses.filter((t) =>
      t.tag_ids?.some((x) => x.toHexString() === id),
    );
    return {
      id,
      name: tag.name,
      total: list.reduce((s, t) => s + t.amount, 0),
      count: list.length,
      thisMonth: list
        .filter((t) => monthKey(t.date) === thisMonth)
        .reduce((s, t) => s + t.amount, 0),
      last: list.length ? dayKey(list[list.length - 1]!.date) : null,
    };
  });
  return out.filter((t) => t.count > 0).sort((a, b) => b.total - a.total);
}

export function monthlySeries(
  txns: TransactionDoc[],
  now: Date,
  months = 12,
): { key: string; label: string; value: number }[] {
  const [y, m] = monthKey(now).split("-").map(Number);
  const out: { key: string; label: string; value: number }[] = [];
  for (let back = months - 1; back >= 0; back--) {
    const date = new Date(Date.UTC(y!, m! - 1 - back, 15));
    const key = date.toISOString().slice(0, 7);
    out.push({
      key,
      label: date.toLocaleDateString("en-GB", {
        month: "short",
        timeZone: "UTC",
      }),
      value: txns
        .filter((t) => monthKey(t.date) === key)
        .reduce((s, t) => s + t.amount, 0),
    });
  }
  return out;
}

// ── Day of week ───────────────────────────────────────────────────────────

export interface WeekdaySpend {
  label: string;
  total: number;
  /** Days of this weekday that had any spending. */
  days: number;
  /** Average spend on those days. */
  avg: number;
}

/** Spending by weekday over the last 365 days, Monday first. The average is
 *  per day that had spending, so weeks with no entries do not pull it down. */
export function weekdaySpend(ledger: Ledger): WeekdaySpend[] {
  const since = new Date(ledger.now.getTime() - 365 * DAY);
  const totals = new Array<number>(7).fill(0);
  const days = Array.from({ length: 7 }, () => new Set<string>());
  for (const t of ledger.expenses) {
    if (t.date < since) continue;
    const key = dayKey(t.date);
    const idx = (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;
    totals[idx]! += t.amount;
    days[idx]!.add(key);
  }
  return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
    (label, i) => ({
      label,
      total: Math.round(totals[i]!),
      days: days[i]!.size,
      avg: days[i]!.size ? Math.round(totals[i]! / days[i]!.size) : 0,
    }),
  );
}
