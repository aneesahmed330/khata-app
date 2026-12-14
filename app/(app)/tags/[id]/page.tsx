import Link from "next/link";
import { notFound } from "next/navigation";
import { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import {
  categoryPath,
  dayKey,
  loadLedger,
  monthlySeries,
} from "@/lib/analytics";
import { formatPKRWhole } from "@/lib/format";
import { TopBar } from "@/components/TopBar";
import { Sensitive } from "@/components/Sensitive";
import { SectionHead } from "@/components/SectionHead";
import { LedgerRule } from "@/components/LedgerRule";
import { MonthBars } from "@/components/charts/MonthBars";
import { CategoryTile, txnIconName } from "@/components/IconTile";

export const dynamic = "force-dynamic";

const rs = (v: number) => `Rs ${formatPKRWhole(v)}`;
const fmtDay = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export default async function TagPage({ params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return null;
  if (!ObjectId.isValid(params.id)) notFound();
  const scope = await forUser(session.userId);
  const [ledger, tag] = await Promise.all([
    loadLedger(scope),
    scope.tags.findOne({ _id: new ObjectId(params.id) }),
  ]);
  if (!tag) notFound();

  const list = ledger.expenses.filter((t) =>
    t.tag_ids?.some((x) => x.equals(tag._id)),
  );
  const total = list.reduce((s, t) => s + t.amount, 0);
  const months = monthlySeries(list, ledger.now, 12);
  const thisMonth = months[months.length - 1]?.value ?? 0;
  const activeMonths = new Set(list.map((t) => dayKey(t.date).slice(0, 7)))
    .size;

  const byCategory = new Map<string, number>();
  for (const t of list) {
    const name = categoryPath(ledger, t.category_id) ?? "Uncategorised";
    byCategory.set(name, (byCategory.get(name) ?? 0) + t.amount);
  }
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const catMax = Math.max(...categories.map((c) => c[1]), 1);
  const recent = [...list].reverse().slice(0, 12);

  const stats = [
    { label: "Entries", value: String(list.length), money: false },
    { label: "This month", value: rs(thisMonth), money: true },
    {
      label: "Per active month",
      value: rs(activeMonths ? Math.round(total / activeMonths) : 0),
      money: true,
    },
  ];

  return (
    <main className="pb-6">
      <TopBar
        title={tag.name}
        eyebrow="Tag"
        back={{ href: "/tags", label: "Tags" }}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-chip bg-surface-lift p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="w-fit">
                <div className="text-[13px] text-fg-muted">Spent in total</div>
                <div className="t-balance-compact tnum">
                  <Sensitive>{rs(total)}</Sensitive>
                </div>
                <LedgerRule className="mt-1.5" />
              </div>
              <dl className="flex gap-8 text-[13px]">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt className="text-fg-muted">{s.label}</dt>
                    <dd className="tnum text-[15px]">
                      {s.money ? <Sensitive>{s.value}</Sensitive> : s.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="mt-6">
              <div className="mb-3 text-[13px] text-fg-muted">
                Last 12 months
              </div>
              <MonthBars months={months} />
            </div>
          </section>

          <section className="overflow-hidden rounded-chip bg-surface-lift">
            <SectionHead
              label="Entries"
              href={`/history?q=${encodeURIComponent(tag.name)}`}
              hrefLabel="All in History"
              inset
            />
            {recent.map((t) => {
              const path = categoryPath(ledger, t.category_id) ?? undefined;
              return (
                <Link
                  key={t._id.toHexString()}
                  href={`/txn/${t._id.toHexString()}`}
                  className="flex items-center gap-3 border-t border-rule px-4 py-2.5 transition-colors hover:bg-surface-sunk/40"
                >
                  <CategoryTile
                    name={txnIconName(t.type, path, t.item)}
                    size={28}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">
                      {t.item || path || "Expense"}
                    </span>
                    <span className="block truncate text-[13px] text-fg-muted">
                      {[t.item ? path : undefined, fmtDay(dayKey(t.date))]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="tnum text-[15px]">
                    <Sensitive>{rs(t.amount)}</Sensitive>
                  </span>
                </Link>
              );
            })}
          </section>
        </div>

        <section className="overflow-hidden rounded-chip bg-surface-lift pb-2">
          <SectionHead
            label="By category"
            meta={`${categories.length}`}
            inset
          />
          {categories.map(([name, value]) => (
            <div key={name} className="px-4 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[15px]">{name}</span>
                <span className="tnum text-[15px]">
                  <Sensitive>{rs(value)}</Sensitive>
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-sunk">
                <div
                  className="anim-bar-grow h-full rounded-full bg-fg-muted"
                  style={{
                    ["--bar-w" as string]: `${Math.max((value / catMax) * 100, 1.5)}%`,
                  }}
                />
              </div>
              <div className="tnum mt-1 text-[12px] text-fg-muted">
                {Math.round((value / Math.max(total, 1)) * 100)}% of this tag
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
