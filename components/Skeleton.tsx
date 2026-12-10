import clsx from "clsx";

// Loading.tsx fallbacks are pure static markup — no data, no client JS. They
// exist because every (app) route is force-dynamic (fresh DB round-trip on
// every navigation), so without a Suspense fallback a nav tap does nothing
// visible until the server responds. animate-pulse respects reduced motion.
export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-md bg-surface-sunk", className)} />;
}

export function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 pl-4">
      <SkeletonBlock className="size-[30px] shrink-0 rounded-[8px]" />
      <div className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 border-rule pr-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <SkeletonBlock className="h-[15px] w-2/5" />
          <SkeletonBlock className="h-[12px] w-1/3" />
        </div>
        <SkeletonBlock className="h-[16px] w-16 shrink-0" />
      </div>
    </div>
  );
}

/** Large-title header + a stack of grouped cards, aligned like the real pages. */
export function PageSkeleton({
  width = "max-w-3xl",
  stats = 0,
  rows = 6,
}: {
  width?: string;
  stats?: number;
  rows?: number;
}) {
  return (
    <main className={clsx("mx-auto pb-6", width)}>
      <div className="pb-4 pt-[calc(env(safe-area-inset-top)+16px)] md:pt-8">
        <SkeletonBlock className="h-[13px] w-28" />
        <SkeletonBlock className="mt-2 h-[34px] w-40" />
      </div>
      {stats > 0 ? (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: stats }, (_, i) => (
            <SkeletonBlock key={i} className="h-[92px] rounded-chip" />
          ))}
        </div>
      ) : null}
      <div className="overflow-hidden rounded-chip bg-surface-lift [&>*+*>div:last-child]:border-t">
        {Array.from({ length: rows }, (_, i) => (
          <SkeletonRow key={i} />
        ))}
      </div>
    </main>
  );
}
