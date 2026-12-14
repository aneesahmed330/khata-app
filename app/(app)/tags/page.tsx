import Link from "next/link";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { loadLedger, tagTotals } from "@/lib/analytics";
import { TopBar } from "@/components/TopBar";
import { TagManager } from "@/components/TagManager";

export const dynamic = "force-dynamic";

export default async function TagsPage() {
  const session = await getSession();
  if (!session) return null;
  const scope = await forUser(session.userId);
  const [ledger, tags] = await Promise.all([
    loadLedger(scope),
    scope.tags.find({}).toArray(),
  ]);
  const withSpend = tagTotals(ledger, tags);
  const seen = new Set(withSpend.map((r) => r.id));
  const rows = [
    ...withSpend,
    ...tags
      .filter((t) => !seen.has(t._id.toHexString()))
      .map((t) => ({
        id: t._id.toHexString(),
        name: t.name,
        total: 0,
        count: 0,
        thisMonth: 0,
        last: null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ];

  return (
    <main className="pb-6">
      <TopBar
        title="Tags"
        eyebrow="Spending grouped across categories"
        right={
          <Link
            href="/categories"
            className="flex h-9 items-center rounded-row px-3 text-[14px] text-fg-muted transition-colors hover:bg-surface-lift hover:text-fg"
          >
            Categories
          </Link>
        }
      />
      <TagManager rows={rows} />
    </main>
  );
}
