import { Mic } from "lucide-react";
import { categorySpec } from "@/components/IconTile";

const fuel = categorySpec("Petrol");
const food = categorySpec("Food");

function Tile({ spec }: { spec: ReturnType<typeof categorySpec> }) {
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-white"
      style={{ backgroundColor: spec.color }}
    >
      <spec.icon size={16} strokeWidth={2} aria-hidden />
    </span>
  );
}

const card = "rounded-[16px] border border-(--mk-line) bg-(--mk-card)";

export function ComposeFragment() {
  return (
    <div className={`${card} p-4`}>
      <div className="flex flex-wrap gap-2">
        {["Lent Bilal 5000", "Salary received 300000"].map((c) => (
          <span
            key={c}
            className="rounded-full bg-(--mk-raised) px-3 py-1.5 text-[13px] text-(--mk-fg2)"
          >
            {c}
          </span>
        ))}
      </div>
      <div className="mt-3 flex h-12 items-center gap-2 rounded-[12px] border border-(--mk-line) pl-4 pr-1.5">
        <span className="min-w-0 flex-1 truncate text-[15px]">
          Petrol 2000 meezan card se
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--mk-accent) text-(--mk-on-accent)">
          <Mic size={16} strokeWidth={2.2} aria-hidden />
        </span>
      </div>
    </div>
  );
}

export function ReviewFragment() {
  return (
    <div className={card}>
      <div className="flex items-center gap-3 p-4">
        <Tile spec={fuel} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">Petrol</span>
          <span className="block truncate text-[13px] text-(--mk-fg2)">
            Fuel · Meezan Bank
          </span>
        </span>
        <span className="text-[15px] tnum">Rs 2,000</span>
      </div>
      <dl className="border-t border-(--mk-line) px-4 py-1 text-[13px]">
        {[
          ["Account", "Meezan Bank"],
          ["Category", "Transport › Fuel"],
          ["Tags", "car"],
        ].map(([k, v]) => (
          <div key={k} className="flex h-9 items-center justify-between gap-3">
            <dt className="text-(--mk-fg2)">{k}</dt>
            <dd className="truncate">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function SavedFragment() {
  const rows = [
    { spec: fuel, item: "Petrol", meta: "Meezan Bank", amt: "2,000" },
    { spec: food, item: "Pulao", meta: "Cash", amt: "380" },
    {
      spec: categorySpec("Groceries"),
      item: "Doodh",
      meta: "Cash",
      amt: "220",
    },
  ];
  return (
    <div className={card}>
      <div className="flex h-10 items-center justify-between border-b border-(--mk-line) px-4 text-[13px] text-(--mk-fg2)">
        <span>Today · 10 Dec</span>
        <span>3 entries</span>
      </div>
      <ul className="px-4">
        {rows.map((r, i) => (
          <li
            key={r.item}
            className={`flex h-12 items-center gap-3 ${i ? "border-t border-(--mk-line)" : ""}`}
          >
            <Tile spec={r.spec} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{r.item}</span>
              <span className="block truncate text-[12px] text-(--mk-fg3)">
                {r.meta}
              </span>
            </span>
            <span className="text-[14px] tnum">Rs {r.amt}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-start justify-between border-t border-(--mk-line) px-4 pb-4 pt-3">
        <span className="text-[13px] text-(--mk-fg2)">Spent today</span>
        <span className="inline-block">
          <span className="block text-[15px] font-medium tnum">Rs 2,600</span>
          <span className="mk-double mt-1 block text-(--mk-fg)" aria-hidden />
        </span>
      </div>
    </div>
  );
}
