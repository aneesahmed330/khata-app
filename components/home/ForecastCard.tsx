import type { Forecast } from "@/lib/analytics";
import { formatPKRWhole } from "@/lib/format";
import { Sensitive } from "../Sensitive";

const rs = (v: number) => `Rs ${formatPKRWhole(v)}`;

/** Month-end projection as one bar: what is spent, what is still expected,
 *  and a tick where last month ended. */
export function ForecastCard({
  f,
  monthEnd,
}: {
  f: Forecast;
  monthEnd: string;
}) {
  const scale = Math.max(f.projected, f.lastMonthTotal, 1);
  const spentPct = (f.spentSoFar / scale) * 100;
  const restPct = ((f.projected - f.spentSoFar) / scale) * 100;
  const lastPct = (f.lastMonthTotal / scale) * 100;
  const diff = f.projected - f.lastMonthTotal;

  return (
    <section className="rounded-chip bg-surface-lift p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Month end</h2>
        <span className="text-[13px] text-fg-muted">
          {f.daysLeft} days left
        </span>
      </div>
      <div className="mt-2 text-[13px] text-fg-muted">On pace for</div>
      <div className="tnum text-[28px] leading-tight">
        <Sensitive>{rs(f.projected)}</Sensitive>
      </div>
      <div className="text-[13px] text-fg-muted">
        by {monthEnd}
        {f.lastMonthTotal > 0 ? (
          <>
            {" · "}
            <span className={diff > 0 ? "text-out" : "text-in"}>
              <Sensitive>{rs(Math.abs(diff))}</Sensitive>{" "}
              {diff > 0 ? "more" : "less"}
            </span>{" "}
            than last month
          </>
        ) : null}
      </div>

      <div className="relative mt-4 h-2 rounded-full bg-surface-sunk">
        <div className="absolute inset-y-0 left-0 flex w-full overflow-hidden rounded-full">
          <div
            className="anim-bar-grow h-full bg-accent"
            style={{ ["--bar-w" as string]: `${spentPct}%` }}
          />
          <div
            className="h-full bg-accent/30"
            style={{ width: `${restPct}%` }}
          />
        </div>
        {f.lastMonthTotal > 0 ? (
          <span
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-fg"
            style={{ left: `${Math.min(lastPct, 99.5)}%` }}
          />
        ) : null}
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-3 text-[12px]">
        <div>
          <dt className="flex items-center gap-1.5 text-fg-muted">
            <span aria-hidden className="size-2 rounded-full bg-accent" />
            Spent
          </dt>
          <dd className="tnum text-[14px]">
            <Sensitive>{rs(f.spentSoFar)}</Sensitive>
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-fg-muted">
            <span aria-hidden className="size-2 rounded-full bg-accent/30" />
            Everyday
          </dt>
          <dd className="tnum text-[14px]">
            <Sensitive>{rs(f.everydayRemaining)}</Sensitive>
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-fg-muted">
            <span aria-hidden className="size-2 rounded-full bg-accent/30" />
            Bills due
          </dt>
          <dd className="tnum text-[14px]">
            <Sensitive>{rs(f.recurringRemaining)}</Sensitive>
          </dd>
        </div>
      </dl>
      {f.lastMonthTotal > 0 ? (
        <p className="mt-3 flex items-center gap-1.5 border-t border-rule pt-2.5 text-[12px] text-fg-muted">
          <span aria-hidden className="h-3 w-0.5 rounded-full bg-fg" />
          Last month ended at <Sensitive>{rs(f.lastMonthTotal)}</Sensitive>
        </p>
      ) : null}
    </section>
  );
}
