import clsx from "clsx";
import type { Recurring } from "@/lib/analytics";
import { formatPKRWhole } from "@/lib/format";
import { Sensitive } from "./Sensitive";

const fmtDay = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** Payments that come back month after month. A muted check marks the ones
 *  already paid this month; the rest show when they are next due. */
export function RecurringList({ items }: { items: Recurring[] }) {
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Karachi",
  });
  return (
    <ul>
      {items.map((r, i) => (
        <li
          key={r.key}
          className={clsx(
            "flex items-center gap-3 px-4 py-2.5",
            i > 0 && "border-t border-rule",
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px]">{r.name}</span>
            <span className="block truncate text-[13px] text-fg-muted">
              {[r.category, `${r.months} months`].filter(Boolean).join(" · ")}
            </span>
          </span>
          <span className="text-right">
            <span className="tnum block text-[15px]">
              <Sensitive>{`Rs ${formatPKRWhole(r.amount)}`}</Sensitive>
            </span>
            <span
              className={clsx(
                "block text-[12px]",
                r.paidThisMonth ? "text-fg-faint" : "text-fg-muted",
              )}
            >
              {r.paidThisMonth
                ? "Paid this month"
                : r.nextDue < today
                  ? `Not logged yet, usually ${fmtDay(r.nextDue)}`
                  : r.nextDue === today
                    ? "Usually due today"
                    : `Due around ${fmtDay(r.nextDue)}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
