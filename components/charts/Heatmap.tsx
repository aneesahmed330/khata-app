"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { formatPKRWhole } from "@/lib/format";
import { useHideBalances } from "@/lib/use-hide-balances";
import type { HeatDay } from "@/lib/analytics";

const CELL = 12;
const GAP = 3;
const ROWS = ["Mon", "", "Wed", "", "Fri", "", ""];

/** A year of spending, one square per day, Monday at the top. Five steps of the
 *  accent from quiet to strong, split at quartiles of the days that had any
 *  spending, so one huge day does not wash every other day out. */
export function Heatmap({ days }: { days: HeatDay[] }) {
  const [hideBalances] = useHideBalances();
  const [hover, setHover] = useState<HeatDay | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(CELL);

  const { weeks, cuts, months } = useMemo(() => {
    const weeks: HeatDay[][] = [];
    for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
    const spent = days
      .filter((d) => d.value > 0)
      .map((d) => d.value)
      .sort((a, b) => a - b);
    const q = (p: number) => spent[Math.floor(p * (spent.length - 1))] ?? 0;
    const cuts = [q(0.25), q(0.5), q(0.75)];
    const months: { col: number; label: string }[] = [];
    weeks.forEach((w, col) => {
      const month = w[0]!.key.slice(0, 7);
      if (col > 0 && weeks[col - 1]![0]!.key.slice(0, 7) === month) return;
      if (col > weeks.length - 3 && months.length) return;
      months.push({
        col,
        label: new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", {
          month: "short",
          timeZone: "UTC",
        }),
      });
    });
    return { weeks, cuts, months };
  }, [days]);

  // Cells grow with the card so a year fills the width, between 12 and 18px.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => {
      const size = Math.floor((el.clientWidth - 40) / weeks.length - GAP);
      setCell(Math.max(CELL, Math.min(18, size)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeks.length]);

  const level = (v: number) =>
    v <= 0 ? 0 : v <= cuts[0]! ? 1 : v <= cuts[1]! ? 2 : v <= cuts[2]! ? 3 : 4;
  const width = weeks.length * (cell + GAP);
  const total = days.reduce((s, d) => s + d.value, 0);
  const active = days.filter((d) => d.value > 0).length;

  return (
    <div>
      <div ref={boxRef} className="overflow-x-auto pb-1">
        <div className="flex gap-2" style={{ minWidth: width + 32 }}>
          <div
            className="flex flex-col pt-[18px] text-[11px] text-fg-muted"
            style={{ gap: GAP }}
          >
            {ROWS.map((r, i) => (
              <span
                key={i}
                className="flex items-center leading-none"
                style={{ height: cell }}
              >
                {r}
              </span>
            ))}
          </div>
          <div>
            <div className="relative h-[18px] text-[11px] text-fg-muted">
              {months.map((m) => (
                <span
                  key={`${m.col}-${m.label}`}
                  className="absolute"
                  style={{ left: m.col * (cell + GAP) }}
                >
                  {m.label}
                </span>
              ))}
            </div>
            <div
              className="flex"
              style={{ gap: GAP }}
              onMouseLeave={() => setHover(null)}
            >
              {weeks.map((w, col) => (
                <div key={col} className="flex flex-col" style={{ gap: GAP }}>
                  {w.map((d) => (
                    <Link
                      key={d.key}
                      href={`/history?from=${d.key}&to=${d.key}`}
                      aria-label={`${d.key}: ${d.count} entries`}
                      onMouseEnter={() => setHover(d)}
                      onFocus={() => setHover(d)}
                      className="heat-cell rounded-[3px] outline-offset-1 transition-colors focus-visible:outline-2 focus-visible:outline-accent"
                      data-level={level(d.value)}
                      style={{ width: cell, height: cell }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-fg-muted">
        <span className="tnum min-h-5">
          {hover
            ? `${new Date(`${hover.key}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · ${
                hover.value > 0
                  ? hideBalances
                    ? "Rs •••"
                    : `Rs ${formatPKRWhole(hover.value)}`
                  : "Nothing spent"
              }${hover.count ? ` · ${hover.count} ${hover.count === 1 ? "entry" : "entries"}` : ""}`
            : `${active} days with spending${hideBalances ? "" : ` · Rs ${formatPKRWhole(total)} in total`}`}
        </span>
        <span className="flex items-center gap-1.5">
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <span
              key={l}
              className="heat-cell rounded-[3px]"
              data-level={l}
              style={{ width: CELL, height: CELL }}
            />
          ))}
          More
        </span>
      </div>
    </div>
  );
}
