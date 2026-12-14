import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Anomaly } from "@/lib/analytics";
import { formatPKRWhole } from "@/lib/format";
import { SectionHead } from "../SectionHead";
import { Sensitive } from "../Sensitive";

/** Spending that is well above its own usual level. Each row links to the
 *  entries behind it. */
export function HeadsUp({ items }: { items: Anomaly[] }) {
  return (
    <section className="overflow-hidden rounded-chip bg-surface-lift">
      <SectionHead label="Heads up" meta="Above your usual" inset />
      {items.map((a) => (
        <Link
          key={`${a.kind}-${a.title}`}
          href={a.href}
          className="flex items-center gap-3 border-t border-rule px-4 py-2.5 transition-colors hover:bg-surface-sunk/40"
        >
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full bg-pending"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px]">{a.title}</span>
            <span className="block truncate text-[13px] text-fg-muted">
              {a.detail}
            </span>
          </span>
          <span className="tnum text-[15px]">
            <Sensitive>{`Rs ${formatPKRWhole(a.amount)}`}</Sensitive>
          </span>
          <ChevronRight
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-fg-faint"
            aria-hidden
          />
        </Link>
      ))}
    </section>
  );
}
