import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

/** iOS large-title page header: optional back link, small subtitle, 34px title.
 *  `className` lets a narrow page align the header with its own content column. */
export function TopBar({
  title,
  eyebrow,
  back,
  right,
  className,
}: {
  title: string;
  eyebrow?: string;
  back?: { href: string; label: string };
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={clsx(
        "pb-4 pt-[calc(env(safe-area-inset-top)+16px)] md:pt-8",
        className,
      )}
    >
      {back ? (
        <Link
          href={back.href}
          className="-ml-1.5 inline-flex min-h-10 items-center pr-2 text-[16px] text-accent-text hover:opacity-80"
        >
          <ChevronLeft size={22} strokeWidth={2.2} aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {eyebrow ? (
            <div className="truncate text-[13px] font-semibold text-fg-muted">
              {eyebrow}
            </div>
          ) : null}
          <h1 className="t-large-title truncate">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {right}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
