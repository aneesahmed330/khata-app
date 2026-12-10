import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { getDb } from "@/lib/db";
import type { UserDoc } from "@/lib/types";

// Mobile equivalent of app/(app)/settings/page.tsx's overview counts + the
// two global net-worth switches (actions/settings.ts's setNetWorthPrefAction).
// "Hide balances" is intentionally absent — lib/use-hide-balances.ts stores it
// client-side only (localStorage), so it has no server-side field to mirror.

const NET_WORTH_FIELDS = {
  loans: "count_loans_in_net_worth",
  investments: "count_investments_in_net_worth",
} as const;

type NetWorthCategory = keyof typeof NET_WORTH_FIELDS;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const db = await getDb();
  const [accountsCount, categoriesCount, peopleCount, user] = await Promise.all([
    scope.accounts.countDocuments({ archived: { $ne: true } }),
    scope.categories.countDocuments({}),
    scope.people.countDocuments({}),
    db.collection<UserDoc>("users").findOne({ _id: scope.userId }),
  ]);

  return NextResponse.json({
    accountsCount,
    categoriesCount,
    peopleCount,
    countLoansInNetWorth: user?.count_loans_in_net_worth ?? true,
    countInvestmentsInNetWorth: user?.count_investments_in_net_worth ?? true,
    name: user?.name ?? "",
    email: user?.email ?? "",
    avatar: user?.avatar ?? null,
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (body?.field === "profile") return updateProfile(session.userId, body);
  const field = body?.field as NetWorthCategory | undefined;
  if (field !== "loans" && field !== "investments") {
    return NextResponse.json({ error: "Unknown setting." }, { status: 400 });
  }
  const value = Boolean(body.value);

  const scope = await forUser(session.userId);
  const db = await getDb();
  await db
    .collection<UserDoc>("users")
    .updateOne({ _id: scope.userId }, { $set: { [NET_WORTH_FIELDS[field]]: value } });

  return NextResponse.json({ ok: true });
}

const MAX_AVATAR_CHARS = 200_000;

async function updateProfile(userId: string, body: { name?: unknown; avatar?: unknown }) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 40) {
    return NextResponse.json({ error: "Name must be 1–40 characters." }, { status: 400 });
  }
  const avatar = body.avatar;
  if (
    avatar !== null &&
    (typeof avatar !== "string" ||
      !/^data:image\/(jpeg|png);base64,/.test(avatar) ||
      avatar.length > MAX_AVATAR_CHARS)
  ) {
    return NextResponse.json({ error: "Photo is invalid or too large." }, { status: 400 });
  }

  const scope = await forUser(userId);
  const db = await getDb();
  await db
    .collection<UserDoc>("users")
    .updateOne({ _id: scope.userId }, { $set: { name, avatar: avatar as string | null } });

  return NextResponse.json({ ok: true, name, avatar });
}
