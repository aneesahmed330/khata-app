import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import {
  dailyHeat,
  findAnomalies,
  findRecurring,
  forecastMonth,
  loadLedger,
  monthlySeries,
  weekdaySpend,
} from "@/lib/analytics";

// Mobile: the same lib/analytics.ts results the web Home and Insights pages
// render server-side, in one payload.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const ledger = await loadLedger(await forUser(session.userId));
  const recurring = findRecurring(ledger);
  const comingUp = recurring
    .filter((r) => !r.paidThisMonth)
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))
    .slice(0, 5);

  return NextResponse.json({
    forecast: forecastMonth(ledger, recurring),
    anomalies: findAnomalies(ledger),
    comingUp,
    recurring,
    heat: dailyHeat(ledger),
    months: monthlySeries(ledger.expenses, ledger.now, 12),
    weekdays: weekdaySpend(ledger),
  });
}
