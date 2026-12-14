import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { fetchLedgerPage } from "@/lib/ledger-query";

// Everything the command palette can jump to: accounts and tags (sent once,
// filtered on the client) and, when there is a query, the matching entries.
// Names and ids only — balances never leave the server for this.
export async function GET(req: Request) {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const q = new URL(req.url).searchParams.get("q")?.trim();

  if (q) {
    const [page, categories] = await Promise.all([
      fetchLedgerPage(scope, { q, limit: 8 }),
      scope.categories.find({}).toArray(),
    ]);
    const catName = new Map(
      categories.map((c) => [c._id.toHexString(), c.name] as const),
    );
    return NextResponse.json({
      matches: page.transactions.map((t) => ({
        id: t._id.toHexString(),
        title:
          t.item ||
          (t.category_id ? catName.get(t.category_id.toHexString()) : null) ||
          t.type,
        category: t.category_id
          ? (catName.get(t.category_id.toHexString()) ?? null)
          : null,
        amount: t.amount,
        type: t.type,
        date: t.date.toISOString(),
      })),
    });
  }

  const [accounts, tags] = await Promise.all([
    scope.accounts
      .find({ archived: { $ne: true } }, { projection: { name: 1 } })
      .toArray(),
    scope.tags
      .find({}, { projection: { name: 1, usage_count: 1 } })
      .sort({ usage_count: -1 })
      .toArray(),
  ]);
  return NextResponse.json({
    accounts: accounts.map((a) => ({ id: a._id.toHexString(), name: a.name })),
    tags: tags.map((t) => ({ id: t._id.toHexString(), name: t.name })),
  });
}
