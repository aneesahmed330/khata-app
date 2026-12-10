"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { CategoryTile } from "./IconTile";
import { SectionHead } from "./SectionHead";
import { Sensitive } from "./Sensitive";
import { formatPKRWhole } from "@/lib/format";

interface BudgetRow {
  id: string;
  categoryName: string;
  amount: number;
  spent: number;
  remaining: number;
  percentUsed: number;
}

/** This month's budgets from the existing GET /api/budgets. Budgets are created
 *  in the mobile app; with none set, the card doesn't render at all. */
export function BudgetsCard() {
  const [rows, setRows] = useState<BudgetRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/budgets")
      .then((r) => (r.ok ? r.json() : { budgets: [] }))
      .then((d: { budgets: BudgetRow[] }) => alive && setRows(d.budgets))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, []);

  if (!rows || rows.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-chip bg-surface-lift pb-1.5">
      <SectionHead label="Budgets" meta="This month" inset />
      {rows.map((b) => {
        const pct = Math.min(Math.max(b.percentUsed, 0), 100);
        const over = b.remaining < 0;
        const tight = !over && b.percentUsed >= 85;
        return (
          <div key={b.id} className="flex items-center gap-3 px-4 py-2.5">
            <CategoryTile name={b.categoryName} size={28} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[15px]">{b.categoryName}</span>
                <span
                  className={clsx(
                    "tnum shrink-0 text-[14px]",
                    over
                      ? "text-out"
                      : tight
                        ? "text-pending"
                        : "text-fg-muted",
                  )}
                >
                  <Sensitive>
                    Rs {formatPKRWhole(Math.abs(b.remaining))}{" "}
                    {over ? "over" : "left"}
                  </Sensitive>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-sunk">
                <div
                  className={clsx(
                    "anim-bar-grow h-full rounded-full",
                    over ? "bg-out" : tight ? "bg-pending" : "bg-accent",
                  )}
                  style={{ "--bar-w": `${pct}%` } as React.CSSProperties}
                />
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
