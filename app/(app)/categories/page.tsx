import Link from "next/link";
import type { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { TopBar } from "@/components/TopBar";
import { CategoryManager } from "@/components/CategoryManager";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const session = await getSession();
  if (!session) return null;
  const scope = await forUser(session.userId);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [categories, counts, month] = await Promise.all([
    scope.categories.find({}).toArray(),
    scope.transactions
      .aggregate<{ _id: ObjectId; n: number }>([
        {
          $match: {
            category_id: { $exists: true },
            deleted_at: { $exists: false },
          },
        },
        { $group: { _id: "$category_id", n: { $sum: 1 } } },
      ])
      .toArray(),
    scope.transactions
      .aggregate<{ _id: ObjectId; total: number }>([
        {
          $match: {
            type: { $in: ["expense", "income"] },
            category_id: { $exists: true },
            deleted_at: { $exists: false },
            date: { $gte: monthStart },
          },
        },
        { $group: { _id: "$category_id", total: { $sum: "$amount" } } },
      ])
      .toArray(),
  ]);

  const countBy = new Map(counts.map((c) => [c._id.toHexString(), c.n]));
  const monthBy = new Map(month.map((c) => [c._id.toHexString(), c.total]));

  return (
    <main className="pb-6">
      <TopBar
        title="Categories"
        eyebrow="Where entries are filed"
        right={
          <Link
            href="/tags"
            className="flex h-9 items-center rounded-row px-3 text-[14px] text-fg-muted transition-colors hover:bg-surface-lift hover:text-fg"
          >
            Tags
          </Link>
        }
      />
      <CategoryManager
        categories={categories.map((c) => ({
          id: c._id.toHexString(),
          name: c.name,
          type: c.type,
          parentId: c.parent_id ? c.parent_id.toHexString() : null,
          icon: c.icon ?? null,
          color: c.color ?? null,
          entries: countBy.get(c._id.toHexString()) ?? 0,
          thisMonth: Math.round(monthBy.get(c._id.toHexString()) ?? 0),
        }))}
      />
    </main>
  );
}
