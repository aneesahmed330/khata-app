import clsx from "clsx";

/** Khata's signature: the double rule a bookkeeper draws under a total.
 *  Use it under totals only (net worth, a day total, a table total). */
export function LedgerRule({ className }: { className?: string }) {
  return (
    <span aria-hidden className={clsx("block w-full", className)}>
      <span className="block h-px bg-fg/25" />
      <span className="mt-[3px] block h-px bg-fg/25" />
    </span>
  );
}
