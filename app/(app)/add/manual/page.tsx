import { getSession } from "@/lib/auth";
import { TopBar } from "@/components/TopBar";
import { forUser } from "@/lib/scope";
import { ManualEntryForm } from "@/components/ManualEntryForm";

export const dynamic = "force-dynamic";

// The fallback path when NL parsing can't handle an entry (plan.md's own
// deferred-features list flagged this gap: "Manual entry form (NL fail ho to
// fallback) — Nahi bana"). Reachable both from AddForm's error state and as a
// standing link on /add — this always works, no parsing involved at all.
export default async function ManualEntryPage() {
  const session = await getSession();
  if (!session) return null;

  const scope = await forUser(session.userId);
  const [accounts, categories, people] = await Promise.all([
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
    scope.categories.find({}).toArray(),
    scope.people.find({}).toArray(),
  ]);

  const roots = categories.filter((c) => c.parent_id === null);
  const categoryOptions = roots.flatMap((root) => [
    { id: root._id.toHexString(), label: root.name, depth: 0, type: root.type },
    ...categories
      .filter((c) => c.parent_id?.equals(root._id))
      .map((child) => ({
        id: child._id.toHexString(),
        label: child.name,
        depth: 1,
        type: child.type,
      })),
  ]);

  return (
    <main className="mx-auto max-w-2xl pb-6">
      <TopBar
        title="Manual entry"
        back={{ href: "/add", label: "New entry" }}
      />

      <ManualEntryForm
        accounts={accounts.map((a) => ({ id: a._id.toHexString(), name: a.name }))}
        categories={categoryOptions}
        peopleNames={[...new Set(people.map((p) => p.name))]}
      />
    </main>
  );
}
