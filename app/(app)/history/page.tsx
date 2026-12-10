import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { HistoryControls } from "@/components/HistoryControls";
import { HistoryList } from "@/components/HistoryList";
import { EmptyNote, EmptyState } from "@/components/EmptyState";
import { Inbox, Search } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { Sensitive } from "@/components/Sensitive";
import { groupTransactionsByDay } from "@/lib/ledger-view";
import { fetchLedgerPage, fetchLedgerTotals } from "@/lib/ledger-query";
import { formatPKRWhole } from "@/lib/format";

export const dynamic = "force-dynamic";

function rangeLabel(from?: string, to?: string): string {
  const fmt = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (from && to) return `${fmt(from)} – ${fmt(to)}`;
  if (from) return `since ${fmt(from)}`;
  if (to) return `up to ${fmt(to)}`;
  return "All time";
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: { from?: string; to?: string; q?: string; types?: string; accounts?: string; sort?: string };
}) {
  const session = await getSession();
  if (!session) return null;

  const from = searchParams.from || undefined;
  const to = searchParams.to || undefined;
  const q = searchParams.q || undefined;
  const types = searchParams.types ? searchParams.types.split(",").filter(Boolean) : undefined;
  const accountIds = searchParams.accounts ? searchParams.accounts.split(",").filter(Boolean) : undefined;
  const sortDir = searchParams.sort === "asc" ? "asc" : "desc";

  const scope = await forUser(session.userId);
  const [accounts, categories, people, holdings, page, totals] = await Promise.all([
    scope.accounts.find({}).toArray(),
    scope.categories.find({}).toArray(),
    scope.people.find({}).toArray(),
    scope.holdings.find({}).toArray(),
    fetchLedgerPage(scope, { from, to, limit: 30, q, types, accountIds, sortDir }),
    fetchLedgerTotals(scope, { from, to }),
  ]);

  const groups = groupTransactionsByDay(page.transactions, accounts, categories, people, holdings);
  const accountOptions = accounts
    .filter((a) => !a.archived)
    .map((a) => ({ id: a._id.toHexString(), name: a.name, type: a.type }));

  return (
    <>
      <TopBar
        className="mx-auto max-w-3xl"
        title="Activity"
        eyebrow={`${totals.count} ${totals.count === 1 ? "entry" : "entries"} · ${rangeLabel(from, to)}`}
      />
      <main className="mx-auto max-w-3xl pb-6">
        <HistoryControls
          range={{ from, to }}
          q={q}
          types={searchParams.types || undefined}
          accountIds={searchParams.accounts || undefined}
          sort={sortDir}
          accounts={accountOptions}
        />

        {groups.length === 0 ? (
          <div className="mt-4">
            {searchParams.types === "__none__" ? (
              <EmptyState
                Icon={Inbox}
                message="No filters selected. Pick at least one type to see entries."
                actionLabel="Show all"
                actionHref="/history"
              />
            ) : q ? (
              <EmptyState
                Icon={Search}
                message={
                  <>
                    No entries match &ldquo;{q}&rdquo;. Try a different word, or clear the search.
                  </>
                }
                actionLabel="Show all"
                actionHref="/history"
              />
            ) : types || accountIds ? (
              <EmptyState
                Icon={Inbox}
                message="Nothing in this range matches the selected filters."
                actionLabel="Show all"
                actionHref="/history"
              />
            ) : from || to ? (
              <EmptyNote>Nothing in this range.</EmptyNote>
            ) : (
              <EmptyState
                Icon={Inbox}
                message="No entries yet. Everything you add shows up here."
                actionLabel="Add an entry"
                actionHref="/add"
              />
            )}
          </div>
        ) : (
          <>
            {/* One quiet summary line rather than a boxed stat — the ledger
                below is the content, and a card here competed with it. */}
            <div className="mt-4 flex items-baseline justify-between rounded-chip bg-surface-lift px-4 py-3">
              <span className="text-[15px] text-fg-muted">Total spent</span>
              <span className={`tnum text-[17px] font-semibold ${totals.outflow > 0 ? "text-out" : "text-fg-muted"}`}>
                <Sensitive>Rs {formatPKRWhole(totals.outflow)}</Sensitive>
              </span>
            </div>

            <HistoryList
              key={`${from ?? ""}_${to ?? ""}_${q ?? ""}_${searchParams.types ?? ""}_${searchParams.accounts ?? ""}_${sortDir}`}
              initialGroups={groups}
              initialNextCursor={page.nextCursor}
              from={from}
              to={to}
              q={q}
              types={searchParams.types || undefined}
              accountIds={searchParams.accounts || undefined}
              sort={sortDir}
            />
          </>
        )}
      </main>
    </>
  );
}
