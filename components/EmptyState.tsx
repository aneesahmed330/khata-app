import Link from "next/link";
import { Mic, Plus } from "lucide-react";

// Empty states give direction, not mood (DESIGN.md §9). The previous version
// left a line of muted text floating in ~60% dead space; this is a contained,
// self-explanatory block with the actual next action in it.
export function EmptyLedger() {
  return (
    <EmptyState
      Icon={Mic}
      message={
        <>
          No entries yet. Speak or type — like{" "}
          <span className="text-fg">&ldquo;200 on petrol today&rdquo;</span>.
        </>
      }
      actionLabel="Add first entry"
      actionHref="/add"
    />
  );
}

/** General-purpose version of the block above — an icon, a message, and a
 *  real action button, for any list's empty state that shouldn't leave the
 *  user with only muted text and no next step (KhataMobile's EmptyState
 *  does this for every list; web previously only had it for the ledger). */
export function EmptyState({
  Icon,
  message,
  actionLabel,
  actionHref,
}: {
  Icon: typeof Mic;
  message: React.ReactNode;
  actionLabel: string;
  actionHref: string;
}) {
  return (
    <div className="anim-rise flex flex-col items-center rounded-chip bg-surface-lift px-6 py-10 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-accent/12 text-accent-text">
        <Icon size={22} strokeWidth={2} aria-hidden />
      </div>

      <p className="t-body max-w-[300px] text-fg-muted">{message}</p>

      <Link
        href={actionHref}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-[15px] font-semibold text-on-accent transition-transform duration-150 active:scale-95"
      >
        <Plus size={16} strokeWidth={2.5} aria-hidden />
        {actionLabel}
      </Link>
    </div>
  );
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-chip bg-surface-lift px-4 py-8 text-center">
      <p className="t-body text-fg-muted">{children}</p>
    </div>
  );
}
