import { Children } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Sensitive } from "@/components/Sensitive";

/** Stat cards in a grid that never leaves a hole: two per row on phones (an
 *  odd last card spans the row), all in one row from `sm` up. */
export function KpiBand({ children }: { children: React.ReactNode }) {
  const n = Children.toArray(children).filter(Boolean).length;
  return (
    <div
      className={clsx(
        "grid gap-3",
        n === 1 ? "grid-cols-1" : "grid-cols-2 [&>*:last-child:nth-child(odd)]:col-span-2",
        n === 3 && "sm:grid-cols-3 sm:[&>*:last-child:nth-child(odd)]:col-span-1",
        n >= 4 && "lg:grid-cols-4 lg:[&>*:last-child:nth-child(odd)]:col-span-1",
      )}
    >
      {children}
    </div>
  );
}

export interface DeltaInfo {
  /** Signed percent vs the comparison period. */
  pct: number;
  /** Which direction is the good one — spending down is good, income up is good. */
  goodWhen: "down" | "up";
  /** What the change compares to, e.g. "previous 30 days". */
  vs?: string;
}

export function KpiTile({
  label,
  value,
  tone,
  delta,
  chart,
  footnote,
}: {
  label: string;
  value: string;
  /** Polarity only — reserved in/out steps, never used for identity. */
  tone?: "in" | "out" | "neutral";
  delta?: DeltaInfo;
  chart?: React.ReactNode;
  footnote?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-chip bg-surface-lift p-4 md:p-5">
      <span className="truncate text-[13px] text-fg-muted">{label}</span>

      <span
        className={clsx(
          "t-kpi tnum truncate text-[22px] md:text-[28px]",
          tone === "in" && "text-in",
          tone === "out" && "text-out",
          tone === "neutral" && "text-fg-muted",
        )}
      >
        <Sensitive>{value}</Sensitive>
      </span>

      {delta ? <DeltaChip {...delta} /> : null}
      {footnote ? <span className="text-[13px] leading-snug text-fg-muted">{footnote}</span> : null}
      {chart ? <div className="mt-1">{chart}</div> : null}
    </div>
  );
}

/** Colour is allowed here: a delta is summary/state, and it always ships the
 *  arrow glyph alongside, so the judgement is never colour-alone. */
function DeltaChip({ pct, goodWhen, vs }: DeltaInfo) {
  const rounded = Math.round(pct);
  if (rounded === 0) {
    return <span className="text-[13px] text-fg-muted">flat{vs ? ` vs ${vs}` : ""}</span>;
  }
  const rising = rounded > 0;
  const good = goodWhen === "up" ? rising : !rising;
  const Icon = rising ? ArrowUp : ArrowDown;

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-0.5 text-[13px] font-medium",
        good ? "text-in" : "text-out",
      )}
    >
      <Icon size={12} strokeWidth={2.5} aria-hidden />
      <span className="tnum">{Math.abs(rounded)}%</span>
      {vs ? <span className="ml-1 font-normal text-fg-muted">vs {vs}</span> : null}
    </span>
  );
}
