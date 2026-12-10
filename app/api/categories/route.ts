import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { normalizeName } from "@/lib/taxonomy";
import { parseAppearance } from "@/lib/appearance";
import type { CategoryType } from "@/lib/types";

// Category management for the mobile app: list (with entry counts) and create.
// Hierarchy is two levels max — a child's parent must be a root of the same type.

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const [categories, counts] = await Promise.all([
    scope.categories.find({}).toArray(),
    scope.transactions
      .raw()
      .aggregate<{ _id: ObjectId; n: number }>([
        { $match: { user_id: scope.userId, category_id: { $exists: true }, deleted_at: { $exists: false } } },
        { $group: { _id: "$category_id", n: { $sum: 1 } } },
      ])
      .toArray(),
  ]);
  const countById = new Map(counts.map((c) => [c._id.toHexString(), c.n] as const));

  return NextResponse.json({
    categories: categories
      .map((c) => ({
        id: c._id.toHexString(),
        name: c.name,
        type: c.type,
        parentId: c.parent_id ? c.parent_id.toHexString() : null,
        icon: c.icon ?? null,
        color: c.color ?? null,
        entries: countById.get(c._id.toHexString()) ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name || name.length > 30) {
    return NextResponse.json({ error: "Name must be 1–30 characters." }, { status: 400 });
  }
  const type = body.type as CategoryType;
  if (type !== "expense" && type !== "income") {
    return NextResponse.json({ error: "Pick expense or income." }, { status: 400 });
  }
  const appearance = parseAppearance(body);
  if (!appearance) return NextResponse.json({ error: "Pick a valid icon and color." }, { status: 400 });

  const scope = await forUser(session.userId);
  let parentId: ObjectId | null = null;
  if (body.parentId) {
    if (!ObjectId.isValid(body.parentId)) return NextResponse.json({ error: "Invalid parent." }, { status: 400 });
    const parent = await scope.categories.findOne({ _id: new ObjectId(body.parentId) });
    if (!parent || parent.parent_id !== null || parent.type !== type) {
      return NextResponse.json({ error: "Parent must be a top-level category of the same type." }, { status: 400 });
    }
    parentId = parent._id;
  }

  const normalized = normalizeName(name);
  if (await scope.categories.findOne({ parent_id: parentId, name_normalized: normalized })) {
    return NextResponse.json({ error: `"${name}" already exists there.` }, { status: 400 });
  }

  const id = new ObjectId();
  await scope.categories.insertOne({
    _id: id,
    name,
    name_normalized: normalized,
    type,
    parent_id: parentId,
    root_id: parentId ?? id,
    ...appearance,
    from_seed: false,
    auto_created: false,
    created_at: new Date(),
    usage_count: 0,
  });
  return NextResponse.json({ ok: true, id: id.toHexString() });
}
