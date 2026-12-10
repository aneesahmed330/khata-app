// Day header above a grouped list — label left, that day's spend right.
export function DateRule({ label, total }: { label: string; total?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-1 pb-1.5 pt-5">
      <span className="text-[13px] font-semibold text-fg-muted">{label}</span>
      {total ? <span className="tnum text-[13px] text-fg-muted">{total}</span> : null}
    </div>
  );
}

/** "Today" / "Yesterday" / falls back to a short date. */
export function relativeDateLabel(date: Date, now = new Date()): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round(
    (startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000,
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
