import Link from "next/link";
import { EyeOff, MinusCircle } from "lucide-react";
import clsx from "clsx";
import { formatPKR, formatRsSigned } from "@/lib/format";
import { Sensitive } from "@/components/Sensitive";
import { IconTile, categorySpec } from "@/components/IconTile";

export interface HoldingSummary {
  id: string;
  name: string;
  typeLabel: string;
  investedTotal: number;
  currentValue?: number;
  quantity: number;
  quantityUnit?: string;
  hideValue?: boolean;
  excludeFromTotal?: boolean;
}

export function HoldingList({ holdings, bare }: { holdings: HoldingSummary[]; bare?: boolean }) {
  if (holdings.length === 0) return null;

  return (
    <div className={bare ? undefined : "overflow-hidden rounded-chip bg-surface-lift"}>
      {holdings.map((h, i) => {
        const gain = h.currentValue !== undefined ? h.currentValue - h.investedTotal : null;
        return (
          <Link
            key={h.id}
            href={`/investments/${h.id}`}
            style={{ "--i": i } as React.CSSProperties}
            className="anim-stagger flex items-stretch gap-3 pl-4 transition-colors hover:bg-surface-sunk/40"
          >
            <span className="flex items-center">
              <IconTile spec={categorySpec("invest")} />
            </span>
            <div
              className={clsx(
                "flex min-h-[60px] min-w-0 flex-1 items-center gap-2 py-2 pr-4",
                i > 0 && "border-t border-rule",
              )}
            >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 truncate text-[16px]">
                <span className="truncate">{h.name}</span>
                {h.hideValue ? (
                  <EyeOff size={11} strokeWidth={2} className="shrink-0 text-fg-faint" aria-label="Value hidden" />
                ) : null}
                {h.excludeFromTotal ? (
                  <MinusCircle
                    size={11}
                    strokeWidth={2}
                    className="shrink-0 text-fg-faint"
                    aria-label="Not counted in net worth"
                  />
                ) : null}
              </div>
              <div className="t-label truncate text-fg-muted">
                {h.typeLabel}
                {h.quantity > 0 ? ` · ${h.quantity}${h.quantityUnit ? ` ${h.quantityUnit}` : ""}` : ""}
              </div>
            </div>
            {/* hide_value has to be honoured here too. <Sensitive> only knows
                about the global privacy toggle, so a per-holding mask that
                stopped at the icon would print the very figure it promises to
                hide. The gain line goes with it — its red/green would still
                say "this one is down" with the number blanked. */}
            <div className="shrink-0 text-right">
              <div className="tnum text-[16px]">
                {h.hideValue ? (
                  "••••••"
                ) : (
                  <Sensitive>{formatRsSigned(h.currentValue ?? h.investedTotal)}</Sensitive>
                )}
              </div>
              {gain !== null && !h.hideValue ? (
                <div
                  className={clsx(
                    "tnum text-[13px]",
                    gain > 0 ? "text-in" : gain < 0 ? "text-out" : "text-fg-muted",
                  )}
                >
                  <Sensitive>
                    {gain > 0 ? "+" : ""}
                    {formatPKR(gain)}
                  </Sensitive>
                </div>
              ) : null}
            </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
