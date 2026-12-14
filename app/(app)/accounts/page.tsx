import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { fetchNetWorth } from "@/lib/dashboard";
import { formatPKRWhole } from "@/lib/format";
import { TopBar } from "@/components/TopBar";
import { Sensitive } from "@/components/Sensitive";
import { LedgerRule } from "@/components/LedgerRule";
import { SectionHead } from "@/components/SectionHead";
import { AccountGrid } from "@/components/AccountGrid";
import { LiquidityBar } from "@/components/charts/LiquidityBar";
import type { AccountType } from "@/lib/types";

export const dynamic = "force-dynamic";

const rs = (v: number) =>
  `${v < 0 ? "−" : ""}Rs ${formatPKRWhole(Math.abs(v))}`;
const TYPE_LABEL: Record<AccountType, string> = {
  bank: "Banks",
  wallet: "Wallets",
  cash: "Cash",
};

export default async function AccountsPage() {
  const session = await getSession();
  if (!session) return null;
  const scope = await forUser(session.userId);

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [accounts, netWorth, flows] = await Promise.all([
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
    fetchNetWorth(scope),
    scope.transactions
      .find({ date: { $gte: monthStart }, deleted_at: { $exists: false } })
      .toArray(),
  ]);

  const counted = accounts.filter((a) => !a.exclude_from_total);
  const inAccounts = counted.reduce((s, a) => s + a.balance, 0);

  // Money that moved through each account this month, in and out.
  const flow = new Map<string, { in: number; out: number }>();
  const bump = (id: string | undefined, key: "in" | "out", v: number) => {
    if (!id) return;
    const f = flow.get(id) ?? { in: 0, out: 0 };
    f[key] += v;
    flow.set(id, f);
  };
  const IN = new Set([
    "income",
    "loan_taken",
    "repayment_in",
    "investment_sell",
    "dividend",
  ]);
  for (const t of flows) {
    if (t.type === "adjustment") continue;
    if (t.type === "transfer") {
      bump(t.account_id?.toHexString(), "out", t.amount);
      bump(t.to_account_id?.toHexString(), "in", t.amount);
    } else {
      bump(
        t.account_id?.toHexString(),
        IN.has(t.type) ? "in" : "out",
        t.amount,
      );
    }
  }

  const byType = (["bank", "wallet", "cash"] as const)
    .map((type) => ({
      type,
      list: counted.filter((a) => a.type === type),
    }))
    .filter((g) => g.list.length > 0)
    .map((g) => ({
      label: TYPE_LABEL[g.type],
      count: g.list.length,
      total: g.list.reduce((s, a) => s + a.balance, 0),
    }));
  const typeMax = Math.max(...byType.map((g) => Math.abs(g.total)), 1);

  const active = accounts
    .map((a) => ({ a, f: flow.get(a._id.toHexString()) }))
    .filter((x) => x.f && (x.f.in > 0 || x.f.out > 0))
    .sort((x, y) => y.f!.in + y.f!.out - (x.f!.in + x.f!.out));

  return (
    <main className="pb-6">
      <TopBar title="Accounts" eyebrow="Banks, wallets and cash" />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-chip bg-surface-lift p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="w-fit">
                <div className="text-[13px] text-fg-muted">In accounts</div>
                <div className="t-balance-compact tnum">
                  <Sensitive>{rs(inAccounts)}</Sensitive>
                </div>
                <LedgerRule className="mt-1.5" />
              </div>
              <dl className="flex gap-8 text-[13px]">
                <div>
                  <dt className="text-fg-muted">Counted</dt>
                  <dd className="tnum text-[15px]">{counted.length}</dd>
                </div>
                <div>
                  <dt className="text-fg-muted">Not counted</dt>
                  <dd className="tnum text-[15px]">
                    {accounts.length - counted.length}
                  </dd>
                </div>
              </dl>
            </div>
            {netWorth.liquid + netWorth.invested + netWorth.receivable > 0 ? (
              <div className="mt-5">
                <LiquidityBar
                  segments={[
                    {
                      key: "liquid",
                      label: "In accounts",
                      value: netWorth.liquid,
                    },
                    {
                      key: "invested",
                      label: "Invested",
                      value: netWorth.invested,
                    },
                    {
                      key: "receivable",
                      label: "Owed to you",
                      value: netWorth.receivable,
                    },
                  ]}
                  owed={netWorth.owed}
                />
              </div>
            ) : null}
          </section>

          <section className="overflow-hidden rounded-chip bg-surface-lift">
            <SectionHead
              label="All accounts"
              meta={String(accounts.length)}
              inset
            />
            <div className="border-t border-rule">
              <AccountGrid
                accounts={accounts.map((a) => ({
                  id: a._id.toHexString(),
                  name: a.name,
                  balance: a.balance,
                  type: a.type,
                  hideBalance: a.hide_balance,
                  excludeFromTotal: a.exclude_from_total,
                }))}
              />
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className="overflow-hidden rounded-chip bg-surface-lift pb-2">
            <SectionHead label="By type" meta="Counted only" inset />
            {byType.map((g) => (
              <div key={g.label} className="px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px]">
                    {g.label}
                    <span className="ml-2 text-[13px] text-fg-muted">
                      {g.count}
                    </span>
                  </span>
                  <span className="tnum text-[15px]">
                    <Sensitive>{rs(g.total)}</Sensitive>
                  </span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-sunk">
                  <div
                    className="anim-bar-grow h-full rounded-full bg-fg-muted"
                    style={{
                      ["--bar-w" as string]: `${Math.max((Math.abs(g.total) / typeMax) * 100, 1.5)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </section>

          {active.length > 0 ? (
            <section className="overflow-hidden rounded-chip bg-surface-lift">
              <SectionHead label="Moved this month" inset />
              <div className="grid grid-cols-[minmax(0,1fr)_96px_96px] gap-3 px-4 pb-2 text-[12px] font-semibold text-fg-muted">
                <span>Account</span>
                <span className="text-right">In</span>
                <span className="text-right">Out</span>
              </div>
              {active.map(({ a, f }) => (
                <div
                  key={a._id.toHexString()}
                  className="grid grid-cols-[minmax(0,1fr)_96px_96px] gap-3 border-t border-rule px-4 py-2.5 text-[14px]"
                >
                  <span className="truncate">{a.name}</span>
                  <span className="tnum text-right text-in">
                    {f!.in > 0 ? (
                      <Sensitive>{`+${formatPKRWhole(f!.in)}`}</Sensitive>
                    ) : (
                      <span className="text-fg-faint">—</span>
                    )}
                  </span>
                  <span className="tnum text-right">
                    {f!.out > 0 ? (
                      <Sensitive>{formatPKRWhole(f!.out)}</Sensitive>
                    ) : (
                      <span className="text-fg-faint">—</span>
                    )}
                  </span>
                </div>
              ))}
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
