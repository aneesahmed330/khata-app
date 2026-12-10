import Link from "next/link";
import { Plus, LineChart } from "lucide-react";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { TopBar } from "@/components/TopBar";
import { EmptyState } from "@/components/EmptyState";
import { KpiBand, KpiTile } from "@/components/Kpi";
import { SectionHead } from "@/components/SectionHead";
import { HoldingList, type HoldingSummary } from "@/components/HoldingList";
import { formatPKRWhole } from "@/lib/format";
import type { InvestmentType } from "@/lib/types";

export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<InvestmentType, string> = {
  stock: "Stock",
  mutual_fund: "Mutual fund",
  gold: "Gold",
  crypto: "Crypto",
  real_estate: "Real estate",
  other: "Other",
};

export default async function InvestmentsPage() {
  const session = await getSession();
  if (!session) return null;

  const scope = await forUser(session.userId);
  const holdings = await scope.holdings.find({}).toArray();

  const open = holdings.filter((h) => h.status === "open");
  const closed = holdings.filter((h) => h.status === "closed");

  const toSummary = (h: (typeof holdings)[number]): HoldingSummary => ({
    id: h._id.toHexString(),
    name: h.name,
    typeLabel: TYPE_LABEL[h.type],
    investedTotal: h.invested_total,
    currentValue: h.current_value,
    quantity: h.quantity,
    quantityUnit: h.quantity_unit,
    hideValue: h.hide_value,
    excludeFromTotal: h.exclude_from_total,
  });

  // Same rule as the dashboard's net worth — a holding taken out of the total
  // must not quietly reappear in the portfolio summary on this page.
  const counted = open.filter((h) => !h.exclude_from_total);
  const excludedCount = holdings.length - counted.length - closed.length;
  const totalInvested = counted.reduce((sum, h) => sum + h.invested_total, 0);
  const totalCurrentValue = counted.reduce(
    (sum, h) => sum + (h.current_value ?? h.invested_total),
    0,
  );
  const totalDividends = holdings.reduce((sum, h) => sum + h.dividends_received, 0);
  const gain = totalCurrentValue - totalInvested;
  const hasAnyCurrentValue = counted.some((h) => h.current_value !== undefined);

  return (
    <>
      <TopBar
        className="mx-auto max-w-3xl"
        title="Investments"
        eyebrow={
          `${open.length} holding${open.length === 1 ? "" : "s"}` +
          (excludedCount > 0 ? ` · ${excludedCount} not counted` : "")
        }
      />
      <main className="mx-auto max-w-3xl pb-6">
        {holdings.length === 0 ? (
          <EmptyState
            Icon={LineChart}
            message="No investments yet. Track stocks, gold, or anything else you hold."
            actionLabel="Add an investment"
            actionHref="/investments/new"
          />
        ) : (
          <>
            {counted.length > 0 ? (
              <div className="mb-6">
                <KpiBand>
                  <KpiTile label="Invested" value={`Rs ${formatPKRWhole(totalInvested)}`} />
                  {hasAnyCurrentValue ? (
                    <KpiTile
                      label="Current value"
                      value={`Rs ${formatPKRWhole(totalCurrentValue)}`}
                      footnote={`${gain > 0 ? "+" : gain < 0 ? "−" : ""}Rs ${formatPKRWhole(Math.abs(gain))} overall`}
                      tone={gain > 0 ? "in" : gain < 0 ? "out" : undefined}
                    />
                  ) : null}
                  {totalDividends > 0 ? (
                    <KpiTile
                      label="Dividends received"
                      value={`+Rs ${formatPKRWhole(totalDividends)}`}
                      tone="in"
                      footnote="to date"
                    />
                  ) : null}
                </KpiBand>
                {!hasAnyCurrentValue ? (
                  <p className="t-label mt-2 px-1 text-fg-muted">
                    Update a holding&apos;s current value to see gain or loss.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="t-label mb-3 px-1 text-fg-muted">
                None of your holdings are counted in net worth, so there&apos;s no portfolio total.
              </p>
            )}

            {open.length > 0 ? <HoldingList holdings={open.map(toSummary)} /> : null}

            {closed.length > 0 ? (
              <div className="mt-6">
                <SectionHead label="Closed" meta={`${closed.length}`} />
                <HoldingList holdings={closed.map(toSummary)} />
              </div>
            ) : null}
          </>
        )}

        <Link
          href="/investments/new"
          className="mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-chip bg-surface-lift text-[16px] text-accent-text transition-colors hover:bg-surface-sunk/40"
        >
          <Plus size={15} strokeWidth={2} aria-hidden />
          Add investment
        </Link>
      </main>
    </>
  );
}
