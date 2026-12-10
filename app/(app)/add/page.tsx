import Link from "next/link";
import { X, CircleAlert } from "lucide-react";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { AddForm } from "@/components/AddForm";
import { TopBar } from "@/components/TopBar";
import type { AccountDoc, CategoryDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

// DESIGN.md §5 wants this as a bottom sheet reachable from anywhere. It's still
// a full page (vaul is installed but not wired) — tracked in README's deferred
// table. The close affordance is a dismiss back to Home so it already behaves
// like a sheet from the user's side.
export default async function AddPage({
  searchParams,
}: {
  searchParams: { text?: string; voice?: string };
}) {
  const session = await getSession();
  if (!session) return null;

  const scope = await forUser(session.userId);
  let accounts: AccountDoc[] = [];
  let categories: CategoryDoc[] = [];
  let loadError = false;
  try {
    [accounts, categories] = await Promise.all([
      scope.accounts.find({ archived: { $ne: true } }).toArray(),
      scope.categories.find({}).toArray(),
    ]);
  } catch {
    loadError = true;
  }
  const categoryById = new Map(categories.map((c) => [c._id.toHexString(), c] as const));

  return (
    <main className="mx-auto max-w-2xl pb-6">
      <TopBar
        title="New entry"
        eyebrow="What happened?"
        right={
          <Link
            href="/"
            aria-label="Close"
            className="flex size-10 items-center justify-center rounded-full bg-surface-sunk text-fg-muted transition-colors hover:text-fg"
          >
            <X size={18} strokeWidth={2.2} aria-hidden />
          </Link>
        }
      />

      {loadError ? (
        <div className="mb-4 flex items-start gap-2">
          <CircleAlert size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-out" aria-hidden />
          <p className="t-label text-out">
            Couldn&apos;t load your accounts/categories — you can still add entries, picking them
            will be unavailable for now.
          </p>
        </div>
      ) : null}

      <AddForm
        initialText={searchParams.text}
        autoVoice={searchParams.voice === "1"}
        accounts={accounts.map((a) => ({ id: a._id.toHexString(), name: a.name }))}
        categories={categories.map((c) => ({
          id: c._id.toHexString(),
          name: c.name,
          type: c.type,
          parentName: c.parent_id ? categoryById.get(c.parent_id.toHexString())?.name : undefined,
          usageCount: c.usage_count,
        }))}
      />

      <div className="mt-6 text-center">
        <Link
          href="/add/manual"
          className="inline-flex min-h-10 items-center text-[15px] text-accent-text hover:opacity-80"
        >
          Fill in manually instead
        </Link>
      </div>
    </main>
  );
}
