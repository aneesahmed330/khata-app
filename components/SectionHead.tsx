import Link from "next/link";
import clsx from "clsx";

/** Bold section heading above a group, with an optional count and a tint link —
 *  same as the mobile app's SectionHeader. `inset` is for use inside a card. */
export function SectionHead({
  label,
  meta,
  href,
  hrefLabel = "See all",
  inset,
}: {
  label: string;
  meta?: string;
  href?: string;
  hrefLabel?: string;
  inset?: boolean;
}) {
  return (
    <div
      className={clsx(
        "flex items-baseline justify-between gap-3",
        inset ? "px-4 pb-2 pt-4" : "px-1 pb-2",
      )}
    >
      <h2
        className={clsx(
          "truncate font-bold",
          inset ? "text-[17px]" : "text-[20px] tracking-[-0.2px]",
        )}
      >
        {label}
      </h2>
      <div className="flex shrink-0 items-baseline gap-3">
        {meta ? (
          <span className="tnum text-[13px] text-fg-muted">{meta}</span>
        ) : null}
        {href ? (
          <Link
            href={href}
            className="-my-2.5 inline-flex min-h-10 items-center text-[15px] text-accent-text hover:opacity-80"
          >
            {hrefLabel}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
