"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  ChartNoAxesColumn,
  HandCoins,
  House,
  List,
  Menu,
  Plus,
  Settings,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import { AppIcon } from "./AppIcon";

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

const SIDE_ITEMS: {
  href: string;
  label: string;
  Icon: LucideIcon;
  color: string;
}[] = [
  { href: "/", label: "Home", Icon: House, color: "#8E8E93" },
  {
    href: "/history",
    label: "Activity",
    Icon: ArrowLeftRight,
    color: "#007AFF",
  },
  {
    href: "/insights",
    label: "Insights",
    Icon: ChartNoAxesColumn,
    color: "#5856D6",
  },
  { href: "/loans", label: "Loans", Icon: HandCoins, color: "#AF52DE" },
  {
    href: "/investments",
    label: "Investments",
    Icon: TrendingUp,
    color: "#34C759",
  },
];

/** Desktop/tablet sidebar (md+). Phones get the tab bar below instead. */
export function Sidebar({
  name,
  avatar,
}: {
  name: string;
  avatar?: string | null;
}) {
  const pathname = usePathname();
  const settingsActive = isActive(pathname, "/settings");

  return (
    <aside
      aria-label="Main"
      className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col gap-1 border-r border-rule bg-sidebar px-3 pb-4 pt-5 md:flex"
    >
      <Link href="/" className="mb-4 flex items-center gap-2.5 px-2.5">
        <AppIcon size={32} />
        <span className="text-[19px] font-bold tracking-[-0.3px]">Khata</span>
      </Link>

      {SIDE_ITEMS.map(({ href, label, Icon, color }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[15px] transition-colors",
              active
                ? "bg-surface-sunk font-semibold"
                : "font-medium hover:bg-surface-sunk/60",
            )}
          >
            <span
              aria-hidden
              className="flex size-6 shrink-0 items-center justify-center rounded-[6px]"
              style={{ backgroundColor: color }}
            >
              <Icon size={14} color="#fff" strokeWidth={2.2} />
            </span>
            {label}
          </Link>
        );
      })}

      <Link
        href="/add"
        aria-current={isActive(pathname, "/add") ? "page" : undefined}
        className={clsx(
          "mt-3 flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-3 text-[15px] font-semibold text-on-accent transition-opacity hover:opacity-90",
        )}
      >
        <Plus size={17} strokeWidth={2.6} aria-hidden />
        New entry
      </Link>

      <div className="flex-1" />

      <Link
        href="/settings"
        aria-current={settingsActive ? "page" : undefined}
        className={clsx(
          "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-[15px] transition-colors",
          settingsActive
            ? "bg-surface-sunk font-semibold"
            : "hover:bg-surface-sunk/60",
        )}
      >
        <Avatar name={name} avatar={avatar} size={26} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <Settings
          size={16}
          strokeWidth={2}
          className="shrink-0 text-fg-faint"
          aria-hidden
        />
      </Link>
    </aside>
  );
}

export function Avatar({
  name,
  avatar,
  size,
}: {
  name: string;
  avatar?: string | null;
  size: number;
}) {
  if (avatar) {
    return (
      // Data-URI avatar; next/image adds nothing here.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-on-accent"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
    >
      {name.trim().charAt(0).toUpperCase() || "K"}
    </span>
  );
}

const TABS = [
  { href: "/", label: "Home", Icon: House, match: ["/"] },
  {
    href: "/history",
    label: "Activity",
    Icon: List,
    match: ["/history", "/txn"],
  },
  {
    href: "/insights",
    label: "Insights",
    Icon: ChartNoAxesColumn,
    match: ["/insights"],
  },
  {
    href: "/settings",
    label: "More",
    Icon: Menu,
    match: ["/settings", "/loans", "/investments", "/accounts"],
  },
] as const;

/** Phone tab bar (<md) — same five slots as KhataMobile: Home, Activity, Add, Insights, More. */
export function BottomNav() {
  const pathname = usePathname();
  const tab = (t: (typeof TABS)[number]) => {
    const active = t.match.some((m) => isActive(pathname, m));
    return (
      <Link
        key={t.href}
        href={t.href}
        aria-current={active ? "page" : undefined}
        className={clsx(
          "flex flex-col items-center gap-[3px] pt-1.5 text-[10px] font-medium",
          active ? "text-accent-text" : "text-fg-faint",
        )}
      >
        <t.Icon size={25} strokeWidth={active ? 2.2 : 1.9} aria-hidden />
        {t.label}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-sidebar/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid h-[58px] grid-cols-5">
        {tab(TABS[0])}
        {tab(TABS[1])}
        <Link
          href="/add"
          aria-label="Add entry"
          className="flex flex-col items-center gap-[3px] pt-1 text-[10px] font-medium text-fg-faint"
        >
          <span className="flex size-[30px] items-center justify-center rounded-full bg-accent text-on-accent">
            <Plus size={17} strokeWidth={3} aria-hidden />
          </span>
          Add
        </Link>
        {tab(TABS[2])}
        {tab(TABS[3])}
      </div>
    </nav>
  );
}
