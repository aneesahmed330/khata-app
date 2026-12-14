import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { normalizeName } from "@/lib/taxonomy";
import { parseAppearance } from "@/lib/appearance";

// update: rename / move under another root (or to top level) / icon+color.
// delete: only when nothing references it — no entries, children or budget.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!ObjectId.isValid(params.id)) return NextResponse.json({ error: "Invalid category." }, { status: 400 });

  const scope = await forUser(session.userId);
  const category = await scope.categories.findOne({ _id: new ObjectId(params.id) });
  if (!category) return NextResponse.json({ error: "Category not found." }, { status: 404 });
  const body = await req.json().catch(() => ({}));

  if (body.action === "delete") {
    const [entries, children, budgets] = await Promise.all([
      scope.transactions.countDocuments({ category_id: category._id }),
      scope.categories.countDocuments({ parent_id: category._id }),
      scope.budgets.countDocuments({ category_id: category._id }),
    ]);
    // Entries can move to another category of the same type first, so a
    // category in use can still be removed without losing what was logged.
    if (entries && !children && body.moveTo) {
      if (!ObjectId.isValid(body.moveTo)) return NextResponse.json({ error: "Invalid target." }, { status: 400 });
      const target = await scope.categories.findOne({ _id: new ObjectId(body.moveTo) });
      if (!target || target._id.equals(category._id) || target.type !== category.type) {
        return NextResponse.json({ error: "Pick a different category of the same type." }, { status: 400 });
      }
      await scope.transactions.updateMany(
        { category_id: category._id },
        { $set: { category_id: target._id, root_category_id: target.root_id } },
      );
      await scope.aliases.updateMany(
        { "maps_to.kind": "category", "maps_to.id": category._id },
        { $set: { "maps_to.id": target._id } },
      );
      if (budgets) {
        const targetBudget = await scope.budgets.findOne({ category_id: target._id });
        if (targetBudget) await scope.budgets.raw().deleteMany({ user_id: scope.userId, category_id: category._id });
        else await scope.budgets.updateMany({ category_id: category._id }, { $set: { category_id: target._id } });
      }
      await scope.categories.updateOne(
        { _id: target._id },
        { $inc: { usage_count: category.usage_count ?? 0 } },
      );
      await scope.categories.deleteOne({ _id: category._id });
      return NextResponse.json({ ok: true, moved: entries });
    }
    if (entries || children || budgets) {
      const why = [
        entries ? `${entries} entr${entries === 1 ? "y" : "ies"}` : "",
        children ? `${children} subcategor${children === 1 ? "y" : "ies"}` : "",
        budgets ? "a budget" : "",
      ].filter(Boolean).join(", ");
      return NextResponse.json({ error: `Can't delete — it still has ${why}.` }, { status: 400 });
    }
    await scope.categories.deleteOne({ _id: category._id });
    return NextResponse.json({ ok: true });
  }

  if (body.action !== "update") return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  const name = String(body.name ?? "").trim();
  if (!name || name.length > 30) {
    return NextResponse.json({ error: "Name must be 1–30 characters." }, { status: 400 });
  }
  const appearance = parseAppearance(body);
  if (!appearance) return NextResponse.json({ error: "Pick a valid icon and color." }, { status: 400 });

  let parentId: ObjectId | null = null;
  if (body.parentId) {
    if (!ObjectId.isValid(body.parentId)) return NextResponse.json({ error: "Invalid parent." }, { status: 400 });
    const parent = await scope.categories.findOne({ _id: new ObjectId(body.parentId) });
    if (!parent || parent.parent_id !== null || parent.type !== category.type || parent._id.equals(category._id)) {
      return NextResponse.json({ error: "Parent must be a different top-level category of the same type." }, { status: 400 });
    }
    if (await scope.categories.countDocuments({ parent_id: category._id })) {
      return NextResponse.json({ error: "A category with subcategories can't go under another one." }, { status: 400 });
    }
    parentId = parent._id;
  }

  const normalized = normalizeName(name);
  const clash = await scope.categories.findOne({ parent_id: parentId, name_normalized: normalized });
  if (clash && !clash._id.equals(category._id)) {
    return NextResponse.json({ error: `"${name}" already exists there.` }, { status: 400 });
  }

  const rootId = parentId ?? category._id;
  await scope.categories.updateOne(
    { _id: category._id },
    { $set: { name, name_normalized: normalized, parent_id: parentId, root_id: rootId, ...appearance } },
  );
  if (!rootId.equals(category.root_id)) {
    // Entries carry their root for roll-ups (insights, budgets) — keep it in step.
    await scope.transactions.updateMany({ category_id: category._id }, { $set: { root_category_id: rootId } });
  }
  return NextResponse.json({ ok: true });
}
