import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { normalizeName } from "@/lib/taxonomy";
import { cleanTagName } from "@/lib/tagging";
import { categoryPath, dayKey, loadLedger, monthlySeries } from "@/lib/analytics";

// Mobile tag detail: same numbers as web /tags/[id].
export async function GET(
  _req: Request,
  { params }: { params: { id: string } },
) {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!ObjectId.isValid(params.id))
    return NextResponse.json({ error: "Invalid tag." }, { status: 400 });

  const scope = await forUser(session.userId);
  const [ledger, tag] = await Promise.all([
    loadLedger(scope),
    scope.tags.findOne({ _id: new ObjectId(params.id) }),
  ]);
  if (!tag)
    return NextResponse.json({ error: "Tag not found." }, { status: 404 });

  const list = ledger.expenses.filter((t) => t.tag_ids?.some((x) => x.equals(tag._id)));
  const total = list.reduce((s, t) => s + t.amount, 0);
  const months = monthlySeries(list, ledger.now, 12);
  const activeMonths = new Set(list.map((t) => dayKey(t.date).slice(0, 7))).size;
  const byCategory = new Map<string, number>();
  for (const t of list) {
    const name = categoryPath(ledger, t.category_id) ?? "Uncategorised";
    byCategory.set(name, (byCategory.get(name) ?? 0) + t.amount);
  }

  return NextResponse.json({
    id: tag._id.toHexString(),
    name: tag.name,
    total,
    count: list.length,
    thisMonth: months[months.length - 1]?.value ?? 0,
    perActiveMonth: activeMonths ? Math.round(total / activeMonths) : 0,
    months,
    categories: [...byCategory.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value })),
    recent: [...list].reverse().slice(0, 30).map((t) => ({
      id: t._id.toHexString(),
      item: t.item ?? null,
      amount: t.amount,
      date: dayKey(t.date),
      category: categoryPath(ledger, t.category_id),
    })),
  });
}

// update: rename, or fold into another tag when the new name already exists
// and the caller passed merge. delete: drop the tag from every entry first.
export async function POST(
  req: Request,
  { params }: { params: { id: string } },
) {
  const session = await getSession();
  if (!session)
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!ObjectId.isValid(params.id))
    return NextResponse.json({ error: "Invalid tag." }, { status: 400 });

  const scope = await forUser(session.userId);
  const tag = await scope.tags.findOne({ _id: new ObjectId(params.id) });
  if (!tag)
    return NextResponse.json({ error: "Tag not found." }, { status: 404 });
  const body = await req.json().catch(() => ({}));

  if (body.action === "delete") {
    await scope.transactions.updateMany(
      { tag_ids: tag._id },
      { $pull: { tag_ids: tag._id } },
    );
    await scope.aliases
      .raw()
      .deleteMany({
        user_id: scope.userId,
        "maps_to.kind": "tag",
        "maps_to.id": tag._id,
      });
    await scope.tags.deleteOne({ _id: tag._id });
    return NextResponse.json({ ok: true });
  }

  if (body.action !== "update")
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  const name = cleanTagName(String(body.name ?? ""));
  if (!name) {
    return NextResponse.json(
      { error: "Use 2–30 letters or numbers for a tag." },
      { status: 400 },
    );
  }
  const normalized = normalizeName(name);
  const clash = await scope.tags.findOne({ name_normalized: normalized });

  if (clash && !clash._id.equals(tag._id)) {
    if (!body.merge) {
      return NextResponse.json(
        { error: `"${clash.name}" already exists.`, clash: clash.name },
        { status: 409 },
      );
    }
    await scope.transactions.updateMany(
      { tag_ids: tag._id },
      { $addToSet: { tag_ids: clash._id } },
    );
    await scope.transactions.updateMany(
      { tag_ids: tag._id },
      { $pull: { tag_ids: tag._id } },
    );
    await scope.aliases.updateMany(
      { "maps_to.kind": "tag", "maps_to.id": tag._id },
      { $set: { "maps_to.id": clash._id } },
    );
    const usage = await scope.transactions.countDocuments({
      tag_ids: clash._id,
      deleted_at: { $exists: false },
    });
    await scope.tags.updateOne(
      { _id: clash._id },
      { $set: { usage_count: usage } },
    );
    await scope.tags.deleteOne({ _id: tag._id });
    return NextResponse.json({ ok: true, mergedInto: clash._id.toHexString() });
  }

  await scope.tags.updateOne(
    { _id: tag._id },
    { $set: { name, name_normalized: normalized } },
  );
  return NextResponse.json({ ok: true });
}
