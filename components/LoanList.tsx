import Link from "next/link";
import clsx from "clsx";
import { ArrowUpRight, ArrowDownLeft, ChevronRight, MinusCircle } from "lucide-react";
import { IconTile } from "@/components/IconTile";
import { formatPKRWhole } from "@/lib/format";
import { Sensitive } from "@/components/Sensitive";

export interface LoanSummary {
  id: string;
  personName: string;
  direction: "given" | "taken";
  principal: number;
  outstanding: number;
  status: "open" | "settled";
  excludeFromTotal?: boolean;
}

/** Same glyph vocabulary as the ledger's loan rows: → money out to them,
 *  ← money in from them.
 *
 *  The bar is repayment progress, which the old flat list left invisible — a
 *  30,000 loan with 20,000 already back looked identical to one where nothing
 *  had been paid. Progress is the single most useful thing to know about a
 *  loan, so it gets the mark and the outstanding figure gets the emphasis. */
export function LoanList({ loans }: { loans: LoanSummary[] }) {
  if (loans.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-chip bg-surface-lift">
      {loans.map((loan, i) => {
        const Icon = loan.direction === "given" ? ArrowUpRight : ArrowDownLeft;
        const repaid = Math.max(loan.principal - loan.outstanding, 0);
        const repaidPct = loan.principal > 0 ? (repaid / loan.principal) * 100 : 0;
        const settled = loan.status === "settled";

        return (
          <Link
            key={loan.id}
            href={`/loans/${loan.id}`}
            style={{ "--i": i } as React.CSSProperties}
            className="anim-stagger flex items-stretch gap-3 pl-4 transition-colors hover:bg-surface-sunk/40"
          >
            <span className="flex items-center">
              <IconTile spec={{ icon: Icon, color: loan.direction === "given" ? "#AF52DE" : "#FF9500" }} />
            </span>
            <div className={clsx("min-w-0 flex-1 py-3 pr-3", i > 0 && "border-t border-rule")}>
            <div className="flex items-center gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate text-[16px]">
                  <span className="truncate">{loan.personName}</span>
                  {loan.excludeFromTotal ? (
                    <MinusCircle
                      size={11}
                      strokeWidth={2}
                      className="shrink-0 text-fg-faint"
                      aria-label="Not counted in net worth"
                    />
                  ) : null}
                </div>
                <div className="t-label truncate text-fg-muted">
                  {loan.direction === "given" ? "You lent" : "You borrowed"}
                  {settled ? " · settled" : ""}
                </div>
              </div>
              {/* A settled loan's outstanding is 0 by definition, so showing it
                  would put a meaningless "0" on every closed row. What's worth
                  seeing there is what the loan WAS. */}
              <div className="shrink-0 text-right">
                <div className={clsx("tnum text-[16px]", settled && "text-fg-muted")}>
                  <Sensitive>
                    Rs {formatPKRWhole(settled ? loan.principal : loan.outstanding)}
                  </Sensitive>
                </div>
                {!settled && repaid > 0 ? (
                  <div className="tnum text-[13px] text-fg-muted">
                    of <Sensitive>{formatPKRWhole(loan.principal)}</Sensitive>
                  </div>
                ) : null}
              </div>
              <ChevronRight size={16} strokeWidth={2.5} className="shrink-0 text-chevron" aria-hidden />
            </div>

            {!settled && loan.principal > 0 ? (
              <div className="mt-2 flex items-center gap-2 pr-6">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunk">
                  {repaid > 0 ? (
                    <div
                      className="anim-bar-grow h-full rounded-full bg-accent"
                      style={{ "--bar-w": `${Math.min(repaidPct, 100)}%` } as React.CSSProperties}
                    />
                  ) : null}
                </div>
                <span className="w-[68px] shrink-0 text-right text-[13px] tabular-nums text-fg-muted">
                  {Math.round(repaidPct)}% back
                </span>
              </div>
            ) : null}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
