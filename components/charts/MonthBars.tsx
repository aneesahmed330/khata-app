import clsx from "clsx";
import { Sensitive } from "@/components/Sensitive";
import { formatPKRCompact } from "@/lib/format";

/** Monthly totals as columns on a muted grid. The current month carries the
 *  accent; every other month sits in a neutral step. */
export function MonthBars({
  months,
  height = 200,
}: {
  months: { key: string; label: string; value: number }[];
  height?: number;
}) {
  const max = Math.max(...months.map((m) => m.value), 1);
  const lastIdx = months.length - 1;
  return (
    <div>
      <div className="relative flex items-end gap-2" style={{ height }}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <div
            key={f}
            aria-hidden
            className="absolute inset-x-0 border-t border-rule-soft"
            style={{ bottom: `${f * 100}%` }}
          />
        ))}
        {months.map((m, i) => (
          <div
            key={m.key}
            className="group relative flex h-full flex-1 flex-col justify-end"
          >
            {m.value > 0 ? (
              <span
                className="tnum pointer-events-none absolute inset-x-0 -top-0 z-10 hidden text-center text-[11px] text-fg-muted group-hover:block"
                style={{
                  bottom: `calc(${(m.value / max) * 100}% + 4px)`,
                  top: "auto",
                }}
              >
                <Sensitive>{formatPKRCompact(m.value)}</Sensitive>
              </span>
            ) : null}
            <div
              className={clsx(
                "relative rounded-t-[4px] transition-colors",
                i === lastIdx
                  ? "bg-accent"
                  : "bg-fg-faint/50 group-hover:bg-fg-muted",
              )}
              style={{
                height: `${Math.max((m.value / max) * 100, m.value > 0 ? 1.5 : 0)}%`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {months.map((m) => (
          <span
            key={m.key}
            className="flex-1 text-center text-[11px] text-fg-muted"
          >
            {m.label}
          </span>
        ))}
      </div>
    </div>
  );
}
