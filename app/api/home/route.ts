import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { fetchNetWorth, fetchDailySpend, fetchPeriodTotals, deltaPct } from "@/lib/dashboard";
import type { InvestmentType } from "@/lib/types";
import type { ObjectId } from "mongodb";

// Mobile equivalent of app/(app)/page.tsx (Home) — same lib/dashboard.ts calls
// and the same three scope.*.find() reads, returned as one JSON payload
// instead of rendered server-side.
const TYPE_LABEL: Record<InvestmentType, string> = {
  stock: "Stock",
  mutual_fund: "Mutual fund",
  gold: "Gold",
  crypto: "Crypto",
  real_estate: "Real estate",
  other: "Other",
};

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);

  const endOfLastMonth = new Date(startOfMonth.getTime() - 1);
  // Same elapsed slice of last month, so "vs last month" compares like with like
  // instead of a half month against a whole one.
  const sameDayLastMonth = new Date(
    Math.min(startOfLastMonth.getTime() + (now.getTime() - startOfMonth.getTime()), startOfMonth.getTime()),
  );

  const rootSpend = (from: Date, to: Date) =>
    scope.transactions
      .aggregate<{ _id: ObjectId | null; total: number }>([
        { $match: { type: "expense", date: { $gte: from, $lt: to }, deleted_at: { $exists: false } } },
        { $group: { _id: "$root_category_id", total: { $sum: "$amount" } } },
      ])
      .toArray();

  const [
    netWorth,
    accounts,
    openHoldings,
    thisMonth,
    lastMonth,
    daily,
    monthDaily,
    lastMonthDaily,
    rootsNow,
    rootsBefore,
    biggest,
    categories,
  ] = await Promise.all([
    fetchNetWorth(scope),
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
    scope.holdings.find({ status: "open" }).toArray(),
    fetchPeriodTotals(scope, startOfMonth),
    fetchPeriodTotals(scope, startOfLastMonth, startOfMonth),
    fetchDailySpend(scope, thirtyDaysAgo, now),
    fetchDailySpend(scope, startOfMonth, now),
    fetchDailySpend(scope, startOfLastMonth, endOfLastMonth),
    rootSpend(startOfMonth, now),
    rootSpend(startOfLastMonth, sameDayLastMonth),
    scope.transactions
      .find({ type: "expense", date: { $gte: startOfMonth }, deleted_at: { $exists: false } })
      .sort({ amount: -1 })
      .limit(1)
      .toArray(),
    scope.categories.find({}).toArray(),
  ]);

  const cumulative = (days: { value: number }[]) => {
    let run = 0;
    return days.map((d) => (run += d.value));
  };
  const paceNow = cumulative(monthDaily);
  // Server months are UTC; the day keys are Karachi time, so the window can spill one key into this month.
  const paceLast = cumulative(lastMonthDaily).slice(0, new Date(now.getFullYear(), now.getMonth(), 0).getDate());
  const dayOfMonth = paceNow.length;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const lastToDate = paceLast[Math.min(dayOfMonth, paceLast.length) - 1] ?? 0;

  const catName = new Map(categories.map((c) => [c._id.toHexString(), c] as const));
  const before = new Map(rootsBefore.map((r) => [r._id?.toHexString() ?? "none", r.total] as const));
  const topCategories = rootsNow
    .map((r) => {
      const key = r._id?.toHexString() ?? "none";
      const cat = r._id ? catName.get(key) : undefined;
      return { id: key, name: cat?.name ?? "Uncategorised", total: r.total, previous: before.get(key) ?? 0 };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
  const big = biggest[0];

  const net = thisMonth.income - thisMonth.expense;

  return NextResponse.json({
    netWorth,
    thisMonth: {
      spent: thisMonth.expense,
      received: thisMonth.income,
      net,
      spendDeltaPct: deltaPct(thisMonth.expense, lastMonth.expense),
      incomeDeltaPct: deltaPct(thisMonth.income, lastMonth.income),
    },
    daily,
    pace: {
      thisMonth: paceNow,
      lastMonth: paceLast,
      dayOfMonth,
      daysInMonth,
      lastMonthToDate: lastToDate,
      lastMonthTotal: lastMonth.expense,
      projected: dayOfMonth > 0 ? Math.round((thisMonth.expense / dayOfMonth) * daysInMonth) : 0,
    },
    topCategories,
    biggest: big
      ? {
          id: big._id.toHexString(),
          item: big.item ?? (big.category_id ? catName.get(big.category_id.toHexString())?.name : undefined) ?? "Expense",
          amount: big.amount,
          date: big.date,
          category: big.category_id ? catName.get(big.category_id.toHexString())?.name ?? null : null,
        }
      : null,
    accounts: accounts.map((a) => ({
      id: a._id.toHexString(),
      name: a.name,
      balance: a.balance,
      type: a.type,
      hideBalance: a.hide_balance,
      excludeFromTotal: a.exclude_from_total,
      icon: a.icon ?? null,
      color: a.color ?? null,
    })),
    holdings: openHoldings.map((h) => ({
      id: h._id.toHexString(),
      name: h.name,
      typeLabel: TYPE_LABEL[h.type],
      investedTotal: h.invested_total,
      currentValue: h.current_value,
      quantity: h.quantity,
      quantityUnit: h.quantity_unit,
      hideValue: h.hide_value,
      excludeFromTotal: h.exclude_from_total,
    })),
  });
}
