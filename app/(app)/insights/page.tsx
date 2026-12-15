import { TrendingUp, TrendingDown } from "lucide-react";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { formatPKRWhole } from "@/lib/format";
import { Sensitive } from "@/components/Sensitive";
import { EmptyNote } from "@/components/EmptyState";
import { TopBar } from "@/components/TopBar";
import { SectionHead } from "@/components/SectionHead";
import { KpiTile } from "@/components/Kpi";
import { LedgerRule } from "@/components/LedgerRule";
import { RangeTabs, resolveRange } from "@/components/RangeTabs";
import { AreaChart } from "@/components/charts/AreaChart";
import { RankBars, type RankRow } from "@/components/charts/RankBars";
import { fetchDailySpend, fetchPeriodTotals, deltaPct } from "@/lib/dashboard";
import {
  dailyHeat,
  findRecurring,
  loadLedger,
  monthlySeries,
  weekdaySpend,
} from "@/lib/analytics";
import { MonthBars } from "@/components/charts/MonthBars";
import { Heatmap } from "@/components/charts/Heatmap";
import { RecurringList } from "@/components/RecurringList";

export const dynamic = "force-dynamic";

// Past this many real categories, the rest fold into "Other" — the dataviz
// skill's own ceiling for a part-to-whole donut ("≤ 6 segments"; kept to 4
// here plus Other so every real slice can also carry a searched, non-status
// hue — see globals.css's --color-cat-* note).

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: { range?: string };
}) {
  const session = await getSession();
  if (!session) return null;

  const range = resolveRange(searchParams.range);
  const scope = await forUser(session.userId);

  const now = new Date();
  const { from, to, prevFrom, prevTo } = range.resolve(now);

  const [
    ledger,
    totals,
    prevTotals,
    daily,
    byLeaf,
    byItem,
    prevByRoot,
    categories,
  ] = await Promise.all([
    loadLedger(scope),
    fetchPeriodTotals(scope, from, undefined),
    fetchPeriodTotals(scope, prevFrom, prevTo),
    fetchDailySpend(scope, from, to),
    // Leaf-level (category_id), current period only — one query gives both
    // the root totals AND what's inside each one, instead of a second
    // round-trip per root the moment a user taps to expand it.
    leafSpend(scope, from),
    // One level deeper still: the actual `item` names behind each leaf
    // category (Milk/Onions/Ginger behind "Groceries") — a category total
    // alone can't answer "which items", only a name-level breakdown can.
    itemSpend(scope, from),
    rootSpend(scope, prevFrom, from),
    scope.categories.find({}).toArray(),
  ]);

  const catById = new Map(
    categories.map((c) => [c._id.toHexString(), c] as const),
  );
  const prevByRootMap = new Map(
    prevByRoot.map((r) => [String(r._id), r.total] as const),
  );

  // byItem is already sorted total-desc (its own aggregation's $sort), so
  // bucketing it into per-category lists here preserves that order within
  // each bucket — no need to re-sort per category.
  const itemsByCategory = new Map<string, { name: string; total: number }[]>();
  for (const r of byItem) {
    if (!r._id.category) continue; // uncategorised — same drop behaviour as byLeaf
    const catId = String(r._id.category);
    const list = itemsByCategory.get(catId) ?? [];
    list.push({ name: r._id.item ?? "Other", total: r.total });
    itemsByCategory.set(catId, list);
  }

  // Roll each leaf up to its root, and keep the leaf itself as a "child" only
  // when it actually IS a child (a transaction categorised directly onto a
  // root has no meaningful sub-breakdown to show).
  const rootTotals = new Map<string, number>();
  const rootNames = new Map<string, string>();
  const childrenByRoot = new Map<
    string,
    {
      id: string;
      name: string;
      total: number;
      items?: { name: string; total: number }[];
    }[]
  >();

  for (const r of byLeaf) {
    if (!r._id) continue; // uncategorised — matches the prior behaviour of dropping it here too
    const cat = catById.get(String(r._id));
    if (!cat) continue;
    const rootId = cat.root_id.toHexString();
    const root = catById.get(rootId);

    rootTotals.set(rootId, (rootTotals.get(rootId) ?? 0) + r.total);
    rootNames.set(rootId, root?.name ?? "Uncategorised");

    if (cat.parent_id) {
      const list = childrenByRoot.get(rootId) ?? [];
      list.push({
        id: String(r._id),
        name: cat.name,
        total: r.total,
        items: itemsByCategory.get(String(r._id)),
      });
      childrenByRoot.set(rootId, list);
    }
  }

  const rows: RankRow[] = [...rootTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([rootId, total]) => {
      const children = withDirectSpend(
        childrenByRoot.get(rootId),
        total,
        itemsByCategory.get(rootId),
      );
      return {
        id: rootId,
        name: rootNames.get(rootId) ?? "Uncategorised",
        total,
        deltaPct: deltaPct(total, prevByRootMap.get(rootId) ?? 0),
        children,
        // Only a root with NO category children of its own is itself the
        // leaf — e.g. "Health"/"Home" in the screenshots, vs "Food" whose
        // real leaves are Groceries/Chai-Nashta.
        items: children ? undefined : itemsByCategory.get(rootId),
      };
    });

  const spendTotal = rows.reduce((sum, r) => sum + r.total, 0);
  const net = totals.income - totals.expense;
  const spendDelta = deltaPct(totals.expense, prevTotals.expense);
  const incomeDelta = deltaPct(totals.income, prevTotals.income);

  // One-line takeaway under the KPI tiles — suppressed when there's no prior
  // period to compare against, or the change is small enough to be noise.
  const spendDeltaRounded = spendDelta !== null ? Math.round(spendDelta) : null;
  const insight =
    spendDeltaRounded !== null && Math.abs(spendDeltaRounded) >= 3
      ? { pct: spendDeltaRounded, topCategory: rows[0]?.name }
      : null;

  const daysWithSpend = daily.filter((d) => d.value > 0);
  const dailyAvg = daily.length > 0 ? totals.expense / daily.length : 0;
  const busiest = daily.reduce<(typeof daily)[number] | null>(
    (top, d) => (top === null || d.value > top.value ? d : top),
    null,
  );

  const empty = totals.expense === 0 && totals.income === 0;
  const heat = dailyHeat(ledger);
  const months = monthlySeries(ledger.expenses, ledger.now, 12);
  const loggedMonths = months.filter((m) => m.value > 0);
  const monthAvg = loggedMonths.length
    ? Math.round(
        loggedMonths.reduce((s, m) => s + m.value, 0) / loggedMonths.length,
      )
    : 0;
  const weekdays = weekdaySpend(ledger);
  const weekdayMax = Math.max(...weekdays.map((w) => w.avg), 1);
  const heaviestDay = weekdays.reduce((a, b) => (b.avg > a.avg ? b : a));
  const recurring = findRecurring(ledger);
  const recurringMonthly = recurring.reduce((s, r) => s + r.monthly, 0);

  return (
    <>
      <TopBar
        title="Insights"
        eyebrow={`${range.label} · to ${now.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
      />
      <main className="pb-6">
        <div className="md:max-w-[420px]">
          <RangeTabs active={range.key} basePath="/insights" />
        </div>

        {empty ? (
          <div className="mt-4">
            <EmptyNote>No entries in this range</EmptyNote>
          </div>
        ) : (
          <>
            {/* Spent / Received / Net — the same three figures Home leads
                with, so "how much moved" reads the same way everywhere. The
                old band swapped "Received" for a per-day average, which
                meant this screen could tell you what you spent but not
                whether anything came in at all. Per-day still matters, it
                just moved to the chart's own caption below, next to the
                other day-level facts. */}
            <section className="mt-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*:first-child]:col-span-2">
                <KpiTile
                  label="Spent"
                  value={`Rs ${formatPKRWhole(totals.expense)}`}
                  tone={totals.expense > 0 ? "out" : "neutral"}
                  delta={
                    spendDelta !== null
                      ? {
                          pct: spendDelta,
                          goodWhen: "down",
                          vs: range.comparisonLabel,
                        }
                      : undefined
                  }
                />
                <KpiTile
                  label="Received"
                  value={`${totals.income > 0 ? "+" : ""}Rs ${formatPKRWhole(totals.income)}`}
                  tone={totals.income > 0 ? "in" : "neutral"}
                  delta={
                    incomeDelta !== null
                      ? {
                          pct: incomeDelta,
                          goodWhen: "up",
                          vs: range.comparisonLabel,
                        }
                      : undefined
                  }
                />
                <KpiTile
                  label="Net"
                  value={`${net < 0 ? "−" : net > 0 ? "+" : ""}Rs ${formatPKRWhole(Math.abs(net))}`}
                  tone={net < 0 ? "out" : net > 0 ? "in" : "neutral"}
                />
              </div>
              {insight ? (
                <div className="mt-3 flex items-start gap-2 rounded-chip bg-surface-lift p-4">
                  {insight.pct > 0 ? (
                    <TrendingUp
                      size={15}
                      strokeWidth={2}
                      className="mt-0.5 shrink-0 text-out"
                      aria-hidden
                    />
                  ) : (
                    <TrendingDown
                      size={15}
                      strokeWidth={2}
                      className="mt-0.5 shrink-0 text-in"
                      aria-hidden
                    />
                  )}
                  <p className="t-label text-fg">
                    You spent {Math.abs(insight.pct)}%{" "}
                    {insight.pct > 0 ? "more" : "less"} than{" "}
                    {range.comparisonLabel}
                    {insight.topCategory
                      ? `, mostly on ${insight.topCategory}`
                      : ""}
                  </p>
                </div>
              ) : null}
            </section>

            <div className="mt-6 grid items-start gap-x-4 gap-y-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="flex min-w-0 flex-col gap-6">
                <section>
                  <SectionHead
                    label="Daily spending"
                    meta={
                      busiest && busiest.value > 0
                        ? `peak ${busiest.fullLabel}`
                        : undefined
                    }
                  />
                  <div className="rounded-chip bg-surface-lift p-4 pb-2">
                    {daily.length < 2 || totals.expense === 0 ? (
                      <p className="t-label py-6 text-center text-fg-muted">
                        Needs at least two days of spending to draw a trend
                      </p>
                    ) : (
                      <>
                        <AreaChart
                          points={daily}
                          height={280}
                          ariaLabel={`Daily spending over ${range.label}`}
                        />
                        <p className="t-label mt-2 border-t border-rule pt-2.5 text-fg-muted">
                          Spent on {daysWithSpend.length} of {daily.length}{" "}
                          days, averaging{" "}
                          <span className="tnum font-num text-fg">
                            <Sensitive>{`Rs ${formatPKRWhole(dailyAvg)}`}</Sensitive>
                          </span>
                          /day
                          {busiest && busiest.value > 0 ? (
                            <>
                              {". "}Heaviest was{" "}
                              <span className="text-fg">
                                {busiest.fullLabel}
                              </span>{" "}
                              at{" "}
                              <span className="tnum font-num text-fg">
                                <Sensitive>{`Rs ${formatPKRWhole(busiest.value)}`}</Sensitive>
                              </span>
                            </>
                          ) : null}
                        </p>
                      </>
                    )}
                  </div>
                </section>

                <section>
                  <SectionHead
                    label="Month by month"
                    meta={
                      monthAvg > 0
                        ? `about Rs ${formatPKRWhole(monthAvg)} a logged month`
                        : undefined
                    }
                  />
                  <div className="rounded-chip bg-surface-lift p-4">
                    <MonthBars months={months} height={180} />
                    <p className="t-label mt-3 border-t border-rule pt-2.5 text-fg-muted">
                      Spending in the last 12 months. This month is highlighted,
                      months with no entries stay empty
                    </p>
                  </div>
                </section>

                <section>
                  <SectionHead
                    label="By day of the week"
                    meta={
                      heaviestDay.avg > 0
                        ? `${heaviestDay.label}s cost the most`
                        : undefined
                    }
                  />
                  <div className="rounded-chip bg-surface-lift px-4 py-2">
                    {weekdays.map((w, i) => (
                      <div
                        key={w.label}
                        className={`grid grid-cols-[96px_minmax(0,1fr)_96px] items-center gap-3 py-2 ${i > 0 ? "border-t border-rule" : ""}`}
                      >
                        <span className="text-[14px]">{w.label}</span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-surface-sunk">
                          <span
                            className={`anim-bar-grow block h-full rounded-full ${w === heaviestDay ? "bg-accent" : "bg-fg-muted"}`}
                            style={{
                              ["--bar-w" as string]: `${w.avg > 0 ? Math.max((w.avg / weekdayMax) * 100, 1.5) : 0}%`,
                            }}
                          />
                        </span>
                        <span className="tnum text-right text-[14px]">
                          <Sensitive>
                            {w.avg > 0 ? `Rs ${formatPKRWhole(w.avg)}` : "—"}
                          </Sensitive>
                        </span>
                      </div>
                    ))}
                    <p className="t-label border-t border-rule py-2.5 text-fg-muted">
                      Average on days you spent, last 12 months
                    </p>
                  </div>
                </section>
              </div>
              <div className="flex min-w-0 flex-col gap-6">
                <section>
                  <SectionHead label="Where it went" />
                  <div className="rounded-chip bg-surface-lift px-4 py-1">
                    {rows.length === 0 ? (
                      <p className="t-label py-6 text-center text-fg-muted">
                        No expenses in this range
                      </p>
                    ) : (
                      <>
                        <RankBars rows={rows} total={spendTotal} />
                        <div className="flex items-baseline justify-between border-t border-rule py-3">
                          <span className="text-[15px] font-medium">Total</span>
                          <span className="w-fit">
                            <span className="tnum block text-[15px] font-medium">
                              <Sensitive>{`Rs ${formatPKRWhole(spendTotal)}`}</Sensitive>
                            </span>
                            <LedgerRule className="mt-1" />
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  {rows.length > 0 ? (
                    <p className="t-label mt-2 px-1 text-fg-muted">
                      Share of spend, and the coloured figure is the change vs{" "}
                      {range.comparisonLabel}
                    </p>
                  ) : null}
                </section>
                {recurring.length > 0 ? (
                  <section>
                    <SectionHead
                      label="Recurring"
                      meta={`about Rs ${formatPKRWhole(recurringMonthly)} a month`}
                    />
                    <div className="overflow-hidden rounded-chip bg-surface-lift">
                      <RecurringList items={recurring} />
                    </div>
                    <p className="t-label mt-2 px-1 text-fg-muted">
                      Found from items that repeat at a steady amount across 3
                      or more months
                    </p>
                  </section>
                ) : null}
              </div>
            </div>
          </>
        )}

        <section className="mt-6">
          <SectionHead
            label="Every day this year"
            meta={`${heat.filter((d) => d.count > 0).length} days with spending`}
          />
          <div className="rounded-chip bg-surface-lift p-4">
            <Heatmap days={heat} />
          </div>
        </section>
      </main>
    </>
  );
}

function rootSpend(
  scope: Awaited<ReturnType<typeof forUser>>,
  from: Date,
  to?: Date,
) {
  return scope.transactions
    .aggregate<{ _id: unknown; total: number }>([
      {
        $match: {
          type: "expense",
          date: to ? { $gte: from, $lt: to } : { $gte: from },
          deleted_at: { $exists: false },
        },
      },
      { $group: { _id: "$root_category_id", total: { $sum: "$amount" } } },
      { $sort: { total: -1 } },
    ])
    .toArray();
}

/** Same shape as rootSpend, grouped by the leaf category instead — used only
 *  for the current period, where the page needs the sub-category detail
 *  behind each root, not just the root's own total. */
function leafSpend(
  scope: Awaited<ReturnType<typeof forUser>>,
  from: Date,
  to?: Date,
) {
  return scope.transactions
    .aggregate<{ _id: unknown; total: number }>([
      {
        $match: {
          type: "expense",
          date: to ? { $gte: from, $lt: to } : { $gte: from },
          deleted_at: { $exists: false },
        },
      },
      { $group: { _id: "$category_id", total: { $sum: "$amount" } } },
      { $sort: { total: -1 } },
    ])
    .toArray();
}

/** One level deeper than leafSpend — grouped by {category, item} instead of
 *  category alone, current period only. This is what actually answers "which
 *  items" inside a category ("Groceries" -> Milk 460, Onions 450, ...); a
 *  category-only total can never say that on its own. */
function itemSpend(
  scope: Awaited<ReturnType<typeof forUser>>,
  from: Date,
  to?: Date,
) {
  return scope.transactions
    .aggregate<{
      _id: { category: unknown; item: string | null };
      total: number;
    }>([
      {
        $match: {
          type: "expense",
          date: to ? { $gte: from, $lt: to } : { $gte: from },
          deleted_at: { $exists: false },
        },
      },
      {
        $group: {
          _id: { category: "$category_id", item: "$item" },
          total: { $sum: "$amount" },
        },
      },
      { $sort: { total: -1 } },
    ])
    .toArray();
}

// Entries saved on the root itself (e.g. "Transport" with no subcategory)
// count in the root total, so they need a child row too or the expanded
// list no longer adds up to the parent.
function withDirectSpend<T extends { id: string; name: string; total: number; items?: { name: string; total: number }[] }>(
  children: T[] | undefined,
  rootTotal: number,
  rootItems: { name: string; total: number }[] | undefined,
): T[] | undefined {
  if (!children) return children;
  const direct = rootTotal - children.reduce((s, c) => s + c.total, 0);
  if (direct <= 0.5) return children;
  return [...children, { id: "direct", name: "Other", total: direct, items: rootItems } as T];
}
