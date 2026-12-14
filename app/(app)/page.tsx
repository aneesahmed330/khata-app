import Link from "next/link";
import clsx from "clsx";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { KpiTile } from "@/components/Kpi";
import { SectionHead } from "@/components/SectionHead";
import { AreaChart } from "@/components/charts/AreaChart";
import { HoldingList, type HoldingSummary } from "@/components/HoldingList";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Sensitive } from "@/components/Sensitive";
import { HomeComposer } from "@/components/HomeComposer";
import { BudgetsCard } from "@/components/BudgetsCard";
import { CategoryTile, txnIconName } from "@/components/IconTile";
import { EmptyLedger } from "@/components/EmptyState";
import { formatPKRWhole, formatRsSigned } from "@/lib/format";
import {
  fetchNetWorth,
  fetchDailySpend,
  fetchPeriodTotals,
} from "@/lib/dashboard";
import { fetchLedgerPage } from "@/lib/ledger-query";
import { buildLedgerRow } from "@/lib/ledger-view";
import { relativeDateLabel } from "@/components/DateRule";
import type { InvestmentType, TxnType } from "@/lib/types";
import { LedgerRule } from "@/components/LedgerRule";
import { cookies } from "next/headers";
import {
  findAnomalies,
  findRecurring,
  forecastMonth,
  loadLedger,
} from "@/lib/analytics";
import { ForecastCard } from "@/components/home/ForecastCard";
import { HeadsUp } from "@/components/home/HeadsUp";
import { RecurringList } from "@/components/RecurringList";
import {
  DashboardBoard,
  EditLayoutButton,
  type BoardCard,
  type BoardLayout,
} from "@/components/home/DashboardBoard";

export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<InvestmentType, string> = {
  stock: "Stock",
  mutual_fund: "Mutual fund",
  gold: "Gold",
  crypto: "Crypto",
  real_estate: "Real estate",
  other: "Other",
};

const IN_TYPES: ReadonlySet<TxnType> = new Set<TxnType>([
  "income",
  "loan_taken",
  "repayment_in",
  "investment_sell",
  "dividend",
]);
const NEUTRAL_TYPES: ReadonlySet<TxnType> = new Set<TxnType>([
  "transfer",
  "adjustment",
]);

const rs = (v: number) => `Rs ${formatPKRWhole(v)}`;

export default async function HomePage() {
  const session = await getSession();
  if (!session) return null; // middleware already redirects; defense in depth

  const scope = await forUser(session.userId);
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfLastMonth = new Date(startOfMonth.getTime() - 1);

  // Same reads as /api/home (the mobile Home), rendered server-side.
  const [
    netWorth,
    accounts,
    openHoldings,
    thisMonth,
    lastMonth,
    monthDaily,
    lastMonthDaily,
    recent,
    categories,
    people,
    allHoldings,
    ledger,
  ] = await Promise.all([
    fetchNetWorth(scope),
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
    scope.holdings.find({ status: "open" }).toArray(),
    fetchPeriodTotals(scope, startOfMonth),
    fetchPeriodTotals(scope, startOfLastMonth, startOfMonth),
    fetchDailySpend(scope, startOfMonth, now),
    fetchDailySpend(scope, startOfLastMonth, endOfLastMonth),
    fetchLedgerPage(scope, { limit: 6 }),
    scope.categories.find({}).toArray(),
    scope.people.find({}).toArray(),
    scope.holdings.find({}).toArray(),
    loadLedger(scope),
  ]);
  const recurring = findRecurring(ledger);
  const forecast = forecastMonth(ledger, recurring);
  const anomalies = findAnomalies(ledger);
  const comingUp = recurring
    .filter((r) => !r.paidThisMonth)
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))
    .slice(0, 5);
  let savedLayout: BoardLayout | null = null;
  try {
    const raw = cookies().get("khata-board")?.value;
    if (raw) savedLayout = JSON.parse(raw) as BoardLayout;
  } catch {
    savedLayout = null;
  }

  const holdings: HoldingSummary[] = openHoldings.map((h) => ({
    id: h._id.toHexString(),
    name: h.name,
    typeLabel: TYPE_LABEL[h.type],
    investedTotal: h.invested_total,
    currentValue: h.current_value,
    quantity: h.quantity,
    quantityUnit: h.quantity_unit,
    hideValue: h.hide_value,
    excludeFromTotal: h.exclude_from_total,
  }));

  // Cumulative pace, this month vs last — same maths as /api/home.
  const cumulative = <T extends { value: number }>(days: T[]): T[] => {
    let run = 0;
    return days.map((d) => ({ ...d, value: (run += d.value) }));
  };
  const daysInLastMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    0,
  ).getDate();
  const paceNow = cumulative(monthDaily);
  const paceLast = cumulative(lastMonthDaily)
    .slice(0, daysInLastMonth)
    .map((d) => d.value);
  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
  ).getDate();
  const lastToDate =
    paceLast[Math.min(paceNow.length, paceLast.length) - 1] ?? 0;
  const paceDiff = thisMonth.expense - lastToDate;

  const accountsById = new Map(
    accounts.map((a) => [a._id.toHexString(), a] as const),
  );
  const recentRows = recent.transactions.map((t) => ({
    row: buildLedgerRow(
      t,
      accountsById,
      new Map(categories.map((c) => [c._id.toHexString(), c] as const)),
      new Map(people.map((p) => [p._id.toHexString(), p] as const)),
      new Map(allHoldings.map((h) => [h._id.toHexString(), h] as const)),
    ),
    date: relativeDateLabel(t.date, now),
  }));

  const net = thisMonth.income - thisMonth.expense;
  const savedPct =
    thisMonth.income > 0 ? Math.round((net / thisMonth.income) * 100) : null;
  const monthName = now.toLocaleDateString("en-GB", { month: "long" });
  const lastMonthShort = startOfLastMonth.toLocaleDateString("en-GB", {
    month: "short",
  });
  const counted = accounts.filter((a) => !a.exclude_from_total).length;

  return (
    <main className="pb-6">
      <header className="flex items-end justify-between gap-3 pb-4 pt-[calc(env(safe-area-inset-top)+16px)] md:pt-8">
        <div className="min-w-0">
          <div className="text-[13px] text-fg-muted">
            {now.toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </div>
          <h1 className="t-large-title">Home</h1>
        </div>
        <div className="flex items-center gap-1">
          <EditLayoutButton />
          <ThemeToggle />
        </div>
      </header>

      <HomeComposer />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
        <Link
          href="/net-worth"
          className="col-span-2 flex min-w-0 flex-col justify-between gap-3 rounded-chip bg-surface-lift p-5 transition-colors hover:bg-surface-sunk/40"
        >
          <span className="flex items-baseline justify-between text-[13px] text-fg-muted">
            Net worth
            <span className="text-accent-text">Timeline</span>
          </span>
          <div className="w-fit max-w-full">
            <div className="t-balance-compact tnum truncate">
              <Sensitive>
                {`${netWorth.total < 0 ? "−" : ""}${rs(Math.abs(netWorth.total))}`}
              </Sensitive>
            </div>
            <LedgerRule className="mt-1.5" />
          </div>
          <span className="text-[13px] text-fg-muted">
            {`${counted} account${counted === 1 ? "" : "s"}${
              holdings.length > 0
                ? ` · ${holdings.length} holding${holdings.length === 1 ? "" : "s"}`
                : ""
            }`}
          </span>
        </Link>
        <KpiTile
          label="Spent this month"
          value={rs(thisMonth.expense)}
          tone={thisMonth.expense > 0 ? "out" : "neutral"}
          footnote={
            lastToDate > 0 || lastMonth.expense > 0 ? (
              paceDiff === 0 ? (
                `Same as ${lastMonthShort} so far`
              ) : (
                <>
                  <span className={paceDiff < 0 ? "text-in" : "text-out"}>
                    <Sensitive>{rs(Math.abs(paceDiff))}</Sensitive>{" "}
                    {paceDiff < 0 ? "less" : "more"}
                  </span>{" "}
                  than {lastMonthShort}
                </>
              )
            ) : undefined
          }
        />
        <KpiTile
          label="Income"
          value={`${thisMonth.income > 0 ? "+" : ""}${rs(thisMonth.income)}`}
          tone={thisMonth.income > 0 ? "in" : "neutral"}
          footnote={`${monthName} so far`}
        />
        {savedPct !== null ? (
          <KpiTile
            label="Saved"
            value={`${savedPct}%`}
            tone={savedPct > 0 ? "in" : savedPct < 0 ? "out" : "neutral"}
            footnote={
              <Sensitive>
                {net < 0 ? "−" : ""}
                {rs(Math.abs(net))}
              </Sensitive>
            }
          />
        ) : (
          <KpiTile
            label="Net this month"
            value={`${net < 0 ? "−" : ""}${rs(Math.abs(net))}`}
            tone={net < 0 ? "out" : net > 0 ? "in" : "neutral"}
            footnote="No income yet"
          />
        )}
      </div>

      <DashboardBoard
        saved={savedLayout}
        cards={
          [
            {
              id: "pace",
              label: "Spent day by day",
              column: "main",
              node: (
                <section className="rounded-chip bg-surface-lift pb-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pb-2 pt-4">
                    <h2 className="text-[17px] font-semibold">
                      Spent in {monthName}, day by day
                    </h2>
                    <span className="flex items-center gap-3 text-[13px] text-fg-muted">
                      <span className="flex items-center gap-1.5">
                        <span
                          aria-hidden
                          className="h-[3px] w-3.5 rounded-full bg-chart-mag"
                        />
                        {now.toLocaleDateString("en-GB", { month: "short" })}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span
                          aria-hidden
                          className="h-0 w-3.5 border-t-2 border-dashed border-chevron"
                        />
                        {lastMonthShort}
                      </span>
                    </span>
                  </div>
                  <div className="px-4">
                    {thisMonth.expense > 0 || lastMonth.expense > 0 ? (
                      <AreaChart
                        points={paceNow}
                        compare={paceLast}
                        compareLabel={lastMonthShort}
                        xCount={daysInMonth}
                        height={260}
                        ariaLabel={`Cumulative spending, ${monthName} vs last month`}
                      />
                    ) : (
                      <p className="py-10 text-center text-[15px] text-fg-muted">
                        No spending yet this month
                      </p>
                    )}
                    <div className="mt-1 flex justify-between pl-10 text-[11px] text-fg-muted">
                      <span>
                        1 {now.toLocaleDateString("en-GB", { month: "short" })}
                      </span>
                      <span>
                        {daysInMonth}{" "}
                        {now.toLocaleDateString("en-GB", { month: "short" })}
                      </span>
                    </div>
                  </div>
                </section>
              ),
            },
            {
              id: "recent",
              label: "Recent activity",
              column: "main",
              node: (
                <section className="overflow-hidden rounded-chip bg-surface-lift">
                  <SectionHead label="Recent activity" href="/history" inset />
                  {recentRows.length === 0 ? (
                    <div className="px-4 pb-4">
                      <EmptyLedger />
                    </div>
                  ) : (
                    <table className="w-full border-collapse">
                      <thead className="hidden md:table-header-group">
                        <tr className="text-left text-[12px] font-semibold text-fg-muted">
                          <th className="px-4 pb-2 font-semibold">Entry</th>
                          <th className="px-4 pb-2 font-semibold">Category</th>
                          <th className="px-4 pb-2 font-semibold">Account</th>
                          <th className="px-4 pb-2 font-semibold">Date</th>
                          <th className="px-4 pb-2 text-right font-semibold">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentRows.map(({ row, date }, i) => {
                          const tone = IN_TYPES.has(row.type)
                            ? "in"
                            : NEUTRAL_TYPES.has(row.type)
                              ? "neutral"
                              : "out";
                          const title =
                            row.personName ||
                            row.holdingName ||
                            row.item ||
                            row.categoryPath ||
                            (row.type === "adjustment"
                              ? "Balance adjustment"
                              : typeLabel(row.type));
                          const account =
                            row.type === "transfer" && row.toAccountName
                              ? `${row.accountName ?? "—"} → ${row.toAccountName}`
                              : (row.accountName ?? "—");
                          const category =
                            row.categoryPath ??
                            (row.type === "adjustment"
                              ? "—"
                              : row.type === "expense"
                                ? "Uncategorised"
                                : typeLabel(row.type));
                          const cell = clsx(
                            "px-4 py-2.5 text-[14px]",
                            i > 0 && "border-t border-rule",
                          );
                          return (
                            <tr
                              key={row.id}
                              className="transition-colors hover:bg-surface-sunk/40"
                            >
                              <td
                                className={clsx(
                                  cell,
                                  "max-w-0 w-full md:w-auto md:max-w-[260px]",
                                )}
                              >
                                <Link
                                  href={`/txn/${row.id}`}
                                  className="flex min-w-0 items-center gap-3"
                                >
                                  <CategoryTile
                                    name={txnIconName(
                                      row.type,
                                      row.categoryPath,
                                      row.item,
                                    )}
                                    size={28}
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[15px]">
                                      {title}
                                    </span>
                                    <span className="block truncate text-[13px] text-fg-muted md:hidden">
                                      {[
                                        category !== "—" ? category : undefined,
                                        account !== "—" ? account : undefined,
                                        date,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  </span>
                                </Link>
                              </td>
                              <td
                                className={clsx(
                                  cell,
                                  "hidden max-w-[180px] truncate text-fg-muted md:table-cell",
                                )}
                              >
                                {category}
                              </td>
                              <td
                                className={clsx(
                                  cell,
                                  "hidden max-w-[160px] truncate text-fg-muted md:table-cell",
                                )}
                              >
                                {account}
                              </td>
                              <td
                                className={clsx(
                                  cell,
                                  "hidden whitespace-nowrap text-fg-muted md:table-cell",
                                )}
                              >
                                {date}
                              </td>
                              <td
                                className={clsx(
                                  cell,
                                  "tnum whitespace-nowrap text-right text-[15px]",
                                  tone === "in" && "text-in",
                                  tone === "neutral" && "text-fg-muted",
                                )}
                              >
                                <Sensitive>
                                  {formatRsSigned(row.amount, tone === "in")}
                                </Sensitive>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </section>
              ),
            },
            {
              id: "investments",
              label: "Investments",
              column: "main",
              node:
                holdings.length > 0 ? (
                  <InvestmentSection holdings={holdings} />
                ) : (
                  <Link
                    href="/investments/new"
                    className="flex min-h-[52px] items-center justify-center rounded-chip bg-surface-lift text-[15px] text-accent-text transition-colors hover:bg-surface-sunk/40"
                  >
                    Start tracking your investments
                  </Link>
                ),
            },
            {
              id: "forecast",
              label: "Month end",
              column: "side",
              node: (
                <ForecastCard
                  f={forecast}
                  monthEnd={new Date(
                    now.getFullYear(),
                    now.getMonth() + 1,
                    0,
                  ).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  })}
                />
              ),
            },
            anomalies.length > 0
              ? {
                  id: "heads-up",
                  label: "Heads up",
                  column: "side",
                  node: <HeadsUp items={anomalies} />,
                }
              : null,
            {
              id: "budgets",
              label: "Budgets",
              column: "side",
              node: <BudgetsCard />,
            },
            comingUp.length > 0
              ? {
                  id: "coming-up",
                  label: "Coming up",
                  column: "side",
                  node: (
                    <section className="overflow-hidden rounded-chip bg-surface-lift">
                      <SectionHead
                        label="Coming up"
                        meta="Recurring, not paid yet"
                        inset
                      />
                      <div className="border-t border-rule">
                        <RecurringList items={comingUp} />
                      </div>
                    </section>
                  ),
                }
              : null,
          ].filter(Boolean) as BoardCard[]
        }
      />
    </main>
  );
}

function typeLabel(type: TxnType): string {
  switch (type) {
    case "income":
      return "Income";
    case "transfer":
      return "Transfer";
    case "adjustment":
      return "Adjustment";
    case "investment_buy":
    case "investment_sell":
    case "dividend":
      return "Investment";
    default:
      return "Loan";
  }
}

function InvestmentSection({ holdings }: { holdings: HoldingSummary[] }) {
  // The list shows every holding; the unrealised figure only counts the ones
  // that are part of net worth, matching /investments and the net worth total.
  const counted = holdings.filter((h) => !h.excludeFromTotal);
  const invested = counted.reduce((sum, h) => sum + h.investedTotal, 0);
  const valued = counted.reduce(
    (sum, h) => sum + (h.currentValue ?? h.investedTotal),
    0,
  );
  const gain = valued - invested;
  const priced = counted.some((h) => h.currentValue !== undefined);
  const gainPct = invested > 0 ? (gain / invested) * 100 : 0;

  return (
    <section className="overflow-hidden rounded-chip bg-surface-lift">
      <SectionHead label="Investments" href="/investments" inset />
      {priced ? (
        <div className="flex items-baseline justify-between px-4 pb-3">
          <span className="text-[13px] text-fg-muted">Unrealised</span>
          <span
            className={clsx(
              "tnum text-[15px]",
              gain > 0 ? "text-in" : gain < 0 ? "text-out" : "text-fg-muted",
            )}
          >
            <Sensitive>
              {gain > 0 ? "+" : gain < 0 ? "−" : ""}
              {rs(Math.abs(gain))}
            </Sensitive>
            <span className="ml-1.5 text-[13px]">
              {gain > 0 ? "+" : gain < 0 ? "−" : ""}
              {Math.abs(gainPct).toFixed(1)}%
            </span>
          </span>
        </div>
      ) : null}
      <div className="border-t border-rule">
        <HoldingList holdings={holdings} bare />
      </div>
    </section>
  );
}
