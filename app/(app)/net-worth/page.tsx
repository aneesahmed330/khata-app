import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { loadLedger, netWorthHistory } from "@/lib/analytics";
import { formatPKRWhole } from "@/lib/format";
import { TopBar } from "@/components/TopBar";
import { Sensitive } from "@/components/Sensitive";
import { LedgerRule } from "@/components/LedgerRule";
import { AreaChart } from "@/components/charts/AreaChart";
import { SectionHead } from "@/components/SectionHead";

export const dynamic = "force-dynamic";

const rs = (v: number) =>
  `${v < 0 ? "−" : ""}Rs ${formatPKRWhole(Math.abs(v))}`;
const fmtDay = (key: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", {
    ...opts,
    timeZone: "UTC",
  });

export default async function NetWorthPage() {
  const session = await getSession();
  if (!session) return null;
  const scope = await forUser(session.userId);

  const [ledger, accounts] = await Promise.all([
    loadLedger(scope),
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
  ]);
  const counted = new Set(
    accounts
      .filter((a) => !a.exclude_from_total)
      .map((a) => a._id.toHexString()),
  );
  const points = netWorthHistory(ledger, counted);
  const nw = ledger.netWorth;

  const now = points[points.length - 1];
  const monthAgo = points[Math.max(0, points.length - 5)];
  const first = points[0];
  const change = now && monthAgo ? now.total - monthAgo.total : 0;
  const sinceStart = now && first ? now.total - first.total : 0;

  const parts = [
    {
      label: "In accounts",
      value: nw.liquid,
      note: `${counted.size} of ${accounts.length} accounts counted`,
    },
    {
      label: "Invested",
      value: nw.investmentsCounted ? nw.invested : 0,
      note: nw.investmentsCounted
        ? "Latest value you recorded"
        : "Not counted, see Settings",
    },
    {
      label: "Owed to you",
      value: nw.loansCounted ? nw.receivable : 0,
      note: nw.loansCounted
        ? "Open loans you gave"
        : "Not counted, see Settings",
    },
    {
      label: "You owe",
      value: nw.loansCounted ? -nw.owed : 0,
      note: "Open loans you took",
    },
  ];
  const max = Math.max(...parts.map((p) => Math.abs(p.value)), 1);

  return (
    <main className="pb-6">
      <TopBar
        title="Net worth"
        eyebrow="Accounts, investments and loans together"
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <section className="rounded-chip bg-surface-lift p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-fit">
              <div className="text-[13px] text-fg-muted">Today</div>
              <div className="t-balance-compact tnum">
                <Sensitive>{rs(nw.total)}</Sensitive>
              </div>
              <LedgerRule className="mt-1.5" />
            </div>
            <dl className="flex gap-8 text-[13px]">
              <div>
                <dt className="text-fg-muted">Last 4 weeks</dt>
                <dd
                  className={`tnum text-[15px] ${change > 0 ? "text-in" : change < 0 ? "text-out" : ""}`}
                >
                  <Sensitive>{`${change > 0 ? "+" : ""}${rs(change)}`}</Sensitive>
                </dd>
              </div>
              {first ? (
                <div>
                  <dt className="text-fg-muted">
                    Since{" "}
                    {fmtDay(first.key, { day: "numeric", month: "short" })}
                  </dt>
                  <dd
                    className={`tnum text-[15px] ${sinceStart > 0 ? "text-in" : sinceStart < 0 ? "text-out" : ""}`}
                  >
                    <Sensitive>{`${sinceStart > 0 ? "+" : ""}${rs(sinceStart)}`}</Sensitive>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="mt-5">
            {points.length > 1 ? (
              <>
                <AreaChart
                  points={points.map((p) => ({
                    label: fmtDay(p.key, { day: "numeric", month: "short" }),
                    fullLabel: fmtDay(p.key, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }),
                    value: p.total,
                  }))}
                  height={300}
                  ariaLabel="Net worth, week by week"
                />
              </>
            ) : (
              <p className="py-12 text-center text-[15px] text-fg-muted">
                A timeline appears after your first week of entries
              </p>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-chip bg-surface-lift pb-2">
          <SectionHead label="What it is made of" inset />
          {parts.map((p) => (
            <div key={p.label} className="px-4 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[15px]">{p.label}</span>
                <span
                  className={`tnum text-[15px] ${p.value < 0 ? "text-out" : ""}`}
                >
                  <Sensitive>{rs(p.value)}</Sensitive>
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-sunk">
                <div
                  className={`anim-bar-grow h-full rounded-full ${p.value < 0 ? "bg-out" : "bg-fg-muted"}`}
                  style={{
                    ["--bar-w" as string]: `${(Math.abs(p.value) / max) * 100}%`,
                  }}
                />
              </div>
              <div className="mt-1 text-[12px] text-fg-muted">{p.note}</div>
            </div>
          ))}
          <p className="border-t border-rule px-4 pt-3 text-[12px] text-fg-muted">
            Earlier weeks are rebuilt from your entries. Investments count at
            what you put in until today, where they use their latest value
          </p>
        </section>
      </div>
    </main>
  );
}
