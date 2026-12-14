import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { loadLedger, netWorthHistory } from "@/lib/analytics";

// Mobile equivalent of app/(app)/net-worth/page.tsx.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const [ledger, accounts] = await Promise.all([
    loadLedger(scope),
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
  ]);
  const counted = new Set(
    accounts.filter((a) => !a.exclude_from_total).map((a) => a._id.toHexString()),
  );

  return NextResponse.json({
    netWorth: ledger.netWorth,
    points: netWorthHistory(ledger, counted),
    accountsCounted: counted.size,
    accountsTotal: accounts.length,
  });
}
