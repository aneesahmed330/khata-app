import { formatPKRWhole } from "@/lib/format";

const rs = (v: number) => `Rs ${formatPKRWhole(v)}`;

// Cumulative spend, 10 Dec vs all of November. Same "pace" maths as Home.
const NOV = [
  3100, 5400, 9800, 12100, 14700, 19800, 23400, 27900, 38600, 44400, 47900,
  51200, 55000, 57800, 63900, 66100, 70400, 73800, 76200, 79900, 84600, 87100,
  90300, 94800, 97400, 99900, 103600, 106200, 109800, 112840,
];
const DEC = [2800, 6100, 8900, 13200, 15600, 18900, 24700, 29300, 37800, 41260];
const DAYS = 31;
const MAX = 120000;
const TICKS = [40000, 80000, 120000];

const W = 300;
const H = 120;
const x = (i: number) => (i / (DAYS - 1)) * W;
const y = (v: number) => H - (v / MAX) * H;

function smooth(values: number[]): string {
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

const decLine = smooth(DEC);
const decArea = `${decLine} L${x(DEC.length - 1)},${H} L0,${H} Z`;
const novLine = smooth(NOV);
const today = DEC.length - 1;
const spent = DEC[today]!;
const less = NOV[today]! - spent;

const TOP = [
  { name: "Food", value: 12480 },
  { name: "Fuel", value: 8000 },
  { name: "Groceries", value: 7350 },
];

/** Web Home, cut down to the two things that sell it: net worth and the
 *  this-month-vs-last pace line. */
export function HomePreview() {
  return (
    <div className="rounded-[16px] border border-(--mk-line) bg-(--mk-card) p-5 sm:p-6">
      <div className="text-[13px] text-(--mk-fg2)">Net worth</div>
      <div className="mt-1 inline-block">
        <div className="text-[32px] font-medium leading-none tracking-[-0.02em] tnum sm:text-[36px]">
          {rs(382174)}
        </div>
        <div className="mk-double mt-2 text-(--mk-fg)" aria-hidden />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-(--mk-fg2) tnum">
        <span>Accounts {rs(322000)}</span>
        <span>Stocks {rs(60174)}</span>
      </div>

      <div className="mt-6 border-t border-(--mk-line) pt-5">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <div className="text-[13px] text-(--mk-fg2)">Spent this month</div>
            <div className="mt-1 text-[22px] font-medium leading-tight tnum">
              {rs(spent)}
            </div>
            <div className="mt-0.5 text-[13px] tnum">
              <span className="text-(--mk-in)">{rs(less)} less</span>
              <span className="text-(--mk-fg2)"> than Nov so far</span>
            </div>
          </div>
          <div className="flex items-center gap-4 text-[12px] text-(--mk-fg2)">
            <span className="flex items-center gap-1.5">
              <span
                className="h-0.5 w-4 rounded-full bg-(--mk-accent)"
                aria-hidden
              />
              December
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 border-t-2 border-dashed border-(--mk-fg3)"
                aria-hidden
              />
              November
            </span>
          </div>
        </div>

        <div className="relative mt-4 h-[168px] pl-10">
          {TICKS.map((t) => (
            <div
              key={t}
              className="absolute left-10 right-0 border-t border-(--mk-line)"
              style={{ top: `${(1 - t / MAX) * 144}px` }}
            >
              <span className="absolute -left-10 -top-2 w-8 text-right text-[11px] leading-4 text-(--mk-fg3) tnum">
                {t / 1000}k
              </span>
            </div>
          ))}
          <div className="absolute bottom-6 left-10 right-0 border-t border-(--mk-line)" />
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute left-10 right-0 top-0 h-[144px] w-[calc(100%-40px)] overflow-visible"
            role="img"
            aria-label={`Spending pace: ${rs(spent)} by 10 December against ${rs(NOV[today]!)} by 10 November`}
          >
            <path
              d={novLine}
              fill="none"
              stroke="var(--mk-fg3)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
            <path d={decArea} fill="var(--mk-accent)" opacity={0.1} />
            <path
              d={decLine}
              fill="none"
              stroke="var(--mk-accent)"
              strokeWidth={2}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--mk-card) bg-(--mk-accent)"
            style={{
              left: `calc(40px + (100% - 40px) * ${today / (DAYS - 1)})`,
              top: `${(1 - spent / MAX) * 144}px`,
            }}
            aria-hidden
          />
          <div className="absolute bottom-0 left-10 right-0 h-4 text-[11px] leading-4 text-(--mk-fg3) tnum">
            {[1, 8, 15, 22, 31].map((d) => (
              <span
                key={d}
                className="absolute"
                style={{
                  left: `${((d - 1) / (DAYS - 1)) * 100}%`,
                  transform:
                    d === 1
                      ? undefined
                      : d === DAYS
                        ? "translateX(-100%)"
                        : "translateX(-50%)",
                }}
              >
                {d === 1 ? "1 Dec" : d}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-(--mk-line) pt-4">
        <div className="text-[13px] text-(--mk-fg2)">Top categories</div>
        <ul className="mt-2 flex flex-col gap-2.5">
          {TOP.map((c) => (
            <li
              key={c.name}
              className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-3 text-[13px]"
            >
              <span>{c.name}</span>
              <span className="h-1 rounded-full bg-(--mk-raised)">
                <span
                  className="block h-1 rounded-full bg-(--mk-fg3)"
                  style={{ width: `${(c.value / TOP[0]!.value) * 100}%` }}
                />
              </span>
              <span className="text-right tnum">{rs(c.value)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
