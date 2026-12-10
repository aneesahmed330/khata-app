"use client";

import Link from "next/link";
import { EyeOff, MinusCircle, ChevronRight } from "lucide-react";
import { IconTile, accountSpec } from "./IconTile";
import clsx from "clsx";
import { formatRsSigned } from "@/lib/format";
import { useHideBalances } from "@/lib/use-hide-balances";

export interface AccountSummary {
  id: string;
  name: string;
  balance: number;
  type?: string;
  /** Per-account mask, independent of the global privacy toggle. */
  hideBalance?: boolean;
  /** Balance doesn't count toward net worth. */
  excludeFromTotal?: boolean;
}

/** Accounts as an inset grouped list — tile, name, balance, chevron. Rendered
 *  inside a parent card; rows carry their own inset hairlines. */
export function AccountGrid({ accounts }: { accounts: AccountSummary[] }) {
  const [globallyHidden] = useHideBalances();
  if (accounts.length === 0) return null;

  return (
    <div>
      {accounts.map((a, i) => {
        const masked = globallyHidden || a.hideBalance;
        // Negative-balance red is itself a signal — suppressed along with the
        // number so hiding balances doesn't leave "this one's overdrawn" visible.
        const negative = !masked && a.balance < 0;
        return (
          <Link
            key={a.id}
            href={`/accounts/${a.id}`}
            className="flex items-stretch gap-3 pl-4 transition-colors hover:bg-surface-sunk/40"
          >
            <span className="flex items-center">
              <IconTile spec={accountSpec(a.type)} />
            </span>
            <span
              className={clsx(
                "flex min-h-[52px] min-w-0 flex-1 items-center gap-2 pr-3",
                i > 0 && "border-t border-rule",
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate text-[16px]">{a.name}</span>
                {a.hideBalance ? (
                  <EyeOff size={13} strokeWidth={2} className="shrink-0 text-fg-faint" aria-label="Balance hidden" />
                ) : null}
                {a.excludeFromTotal ? (
                  <MinusCircle
                    size={13}
                    strokeWidth={2}
                    className="shrink-0 text-fg-faint"
                    aria-label="Not counted in net worth"
                  />
                ) : null}
              </span>
              <span
                className={clsx(
                  "tnum shrink-0 text-[16px]",
                  negative ? "text-out" : a.excludeFromTotal ? "text-fg-muted" : "text-fg",
                )}
              >
                {masked ? "••••••" : formatRsSigned(a.balance)}
              </span>
              <ChevronRight size={16} strokeWidth={2.5} className="shrink-0 text-chevron" aria-hidden />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
