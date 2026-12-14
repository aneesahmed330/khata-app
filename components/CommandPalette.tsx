"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ArrowLeftRight,
  BarChart3,
  CornerDownLeft,
  Eye,
  HandCoins,
  House,
  Keyboard,
  Landmark,
  LineChart,
  PenLine,
  Plus,
  Receipt,
  Search,
  Settings,
  SunMoon,
  Tag,
  TrendingUp,
  type LucideIcon,
  Wallet,
  FolderTree,
} from "lucide-react";
import { switchTheme } from "./ThemeToggle";
import { useHideBalances } from "@/lib/use-hide-balances";
import { formatPKRWhole } from "@/lib/format";

interface Item {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keys?: string[];
  Icon: LucideIcon;
  run: () => void;
}

interface Match {
  id: string;
  title: string;
  category: string | null;
  amount: number;
  type: string;
  date: string;
}

const PAGES: {
  label: string;
  href: string;
  Icon: LucideIcon;
  keys: string[];
}[] = [
  { label: "Home", href: "/", Icon: House, keys: ["G", "H"] },
  {
    label: "Activity",
    href: "/history",
    Icon: ArrowLeftRight,
    keys: ["G", "A"],
  },
  { label: "Insights", href: "/insights", Icon: BarChart3, keys: ["G", "I"] },
  { label: "Accounts", href: "/accounts", Icon: Wallet, keys: ["G", "C"] },
  { label: "Net worth", href: "/net-worth", Icon: LineChart, keys: ["G", "W"] },
  { label: "Tags", href: "/tags", Icon: Tag, keys: ["G", "T"] },
  { label: "Categories", href: "/categories", Icon: FolderTree, keys: ["G", "K"] },
  { label: "Loans", href: "/loans", Icon: HandCoins, keys: ["G", "L"] },
  {
    label: "Investments",
    href: "/investments",
    Icon: TrendingUp,
    keys: ["G", "V"],
  },
  { label: "Settings", href: "/settings", Icon: Settings, keys: ["G", "S"] },
];

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Open the command palette" },
  { keys: ["/"], label: "Search entries" },
  { keys: ["N"], label: "New entry" },
  { keys: ["M"], label: "New entry, filled in by hand" },
  { keys: ["T"], label: "Switch light and dark" },
  { keys: ["H"], label: "Hide or show amounts" },
  ...PAGES.map((p) => ({ keys: p.keys, label: `Go to ${p.label}` })),
  { keys: ["?"], label: "Show these shortcuts" },
];

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)
  );
}

/** Ctrl+K palette and the single-key shortcuts behind it. Mounted once in the
 *  app layout; desktop-first, but the palette also opens from the search
 *  button on phones. */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [index, setIndex] = useState<{
    accounts: { id: string; name: string }[];
    tags: { id: string; name: string }[];
  } | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [hidden, toggleHidden] = useHideBalances();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const pendingG = useRef<number | null>(null);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  // Global keys.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || open)
        return;

      if (pendingG.current !== null) {
        window.clearTimeout(pendingG.current);
        pendingG.current = null;
        const page = PAGES.find(
          (p) => p.keys[1]!.toLowerCase() === e.key.toLowerCase(),
        );
        if (page) {
          e.preventDefault();
          router.push(page.href);
        }
        return;
      }
      switch (e.key) {
        case "g":
        case "G":
          pendingG.current = window.setTimeout(
            () => (pendingG.current = null),
            900,
          );
          break;
        case "/":
          e.preventDefault();
          setOpen(true);
          break;
        case "n":
        case "N":
          e.preventDefault();
          router.push("/add");
          break;
        case "m":
        case "M":
          e.preventDefault();
          router.push("/add/manual");
          break;
        case "t":
        case "T":
          switchTheme();
          break;
        case "h":
        case "H":
          toggleHidden();
          break;
        case "?":
          setSheet((s) => !s);
          break;
        case "Escape":
          setSheet(false);
          break;
      }
    }
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("khata-open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("khata-open-palette", onOpen);
    };
  }, [open, router, toggleHidden]);

  // Load accounts and tags the first time it opens.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    setMatches([]);
    requestAnimationFrame(() => inputRef.current?.focus());
    if (!index) {
      fetch("/api/palette")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setIndex(d))
        .catch(() => {});
    }
  }, [open, index]);

  // Entry search, debounced.
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2 || /^\d/.test(q)) {
      setMatches([]);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      fetch(`/api/palette?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { matches: [] }))
        .then((d: { matches: Match[] }) => setMatches(d.matches))
        .catch(() => {});
    }, 180);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [query, open]);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const has = (s: string) => !q || s.toLowerCase().includes(q);
    const out: Item[] = [];
    if (q) {
      out.push({
        id: "add",
        group: "Add",
        label: `Add “${query.trim()}”`,
        hint: "Parsed like the New entry box",
        Icon: Plus,
        run: () => go(`/add?text=${encodeURIComponent(query.trim())}`),
      });
    }
    out.push(
      ...[
        {
          id: "new",
          label: "New entry",
          Icon: PenLine,
          keys: ["N"],
          run: () => go("/add"),
        },
        {
          id: "manual",
          label: "New entry, filled in by hand",
          Icon: Receipt,
          keys: ["M"],
          run: () => go("/add/manual"),
        },
        {
          id: "theme",
          label: "Switch light and dark",
          Icon: SunMoon,
          keys: ["T"],
          run: () => (switchTheme(), setOpen(false)),
        },
        {
          id: "hide",
          label: hidden ? "Show amounts" : "Hide amounts",
          Icon: Eye,
          keys: ["H"],
          run: () => (toggleHidden(), setOpen(false)),
        },
        {
          id: "keys",
          label: "Keyboard shortcuts",
          Icon: Keyboard,
          keys: ["?"],
          run: () => (setOpen(false), setSheet(true)),
        },
      ]
        .filter((a) => has(a.label))
        .map((a) => ({ ...a, group: "Actions" })),
    );
    out.push(
      ...PAGES.filter((p) => has(p.label)).map((p) => ({
        id: `page-${p.href}`,
        group: "Go to",
        label: p.label,
        keys: p.keys,
        Icon: p.Icon,
        run: () => go(p.href),
      })),
    );
    if (index && q) {
      out.push(
        ...index.accounts
          .filter((a) => has(a.name))
          .slice(0, 5)
          .map((a) => ({
            id: `acc-${a.id}`,
            group: "Accounts",
            label: a.name,
            Icon: Landmark,
            run: () => go(`/accounts/${a.id}`),
          })),
        ...index.tags
          .filter((t) => has(t.name))
          .slice(0, 5)
          .map((t) => ({
            id: `tag-${t.id}`,
            group: "Tags",
            label: t.name,
            Icon: Tag,
            run: () => go(`/tags/${t.id}`),
          })),
      );
    }
    out.push(
      ...matches.map((m) => ({
        id: `txn-${m.id}`,
        group: "Entries",
        label: m.title,
        hint: `${m.category ? `${m.category} · ` : ""}${new Date(m.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${
          hidden ? "Rs •••" : `Rs ${formatPKRWhole(m.amount)}`
        }`,
        Icon: Receipt,
        run: () => go(`/txn/${m.id}`),
      })),
    );
    if (q.length >= 2 && !/^\d/.test(q)) {
      out.push({
        id: "search-all",
        group: "Entries",
        label: `All entries matching “${query.trim()}”`,
        Icon: Search,
        run: () => go(`/history?q=${encodeURIComponent(query.trim())}`),
      });
    }
    return out;
  }, [query, index, matches, hidden, go, toggleHidden]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[active]?.run();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  let lastGroup = "";
  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh]"
          onMouseDown={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Command palette"
            className="anim-fade w-full max-w-[600px] overflow-hidden rounded-sheet border border-rule bg-surface-lift shadow-[0_16px_48px_rgba(0,0,0,0.28)]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-rule px-4">
              <Search
                size={18}
                strokeWidth={1.5}
                className="shrink-0 text-fg-muted"
                aria-hidden
              />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                placeholder="Search, go to, or type an entry like 500 fruit"
                aria-label="Command"
                className="h-14 w-full bg-transparent text-[16px] outline-none placeholder:text-fg-muted"
              />
              <span className="keycap shrink-0">Esc</span>
            </div>
            <div
              ref={listRef}
              className="max-h-[min(60vh,440px)] overflow-y-auto py-2"
              role="listbox"
            >
              {items.length === 0 ? (
                <p className="px-4 py-6 text-center text-[14px] text-fg-muted">
                  Nothing matches
                </p>
              ) : null}
              {items.map((item, i) => {
                const head = item.group !== lastGroup ? item.group : null;
                lastGroup = item.group;
                return (
                  <div key={item.id}>
                    {head ? (
                      <div className="px-4 pb-1 pt-3 text-[12px] text-fg-muted">
                        {head}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      data-index={i}
                      onMouseMove={() => setActive(i)}
                      onClick={() => item.run()}
                      className={clsx(
                        "mx-2 flex h-11 w-[calc(100%-16px)] items-center gap-3 rounded-row px-3 text-left transition-colors",
                        i === active
                          ? "bg-surface-sunk"
                          : "hover:bg-surface-sunk/60",
                      )}
                    >
                      <item.Icon
                        size={16}
                        strokeWidth={1.5}
                        className="shrink-0 text-fg-muted"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate text-[15px]">
                        {item.label}
                      </span>
                      {item.hint ? (
                        <span className="tnum hidden max-w-[45%] truncate text-[13px] text-fg-muted sm:block">
                          {item.hint}
                        </span>
                      ) : null}
                      {item.keys ? (
                        <span className="flex shrink-0 gap-1">
                          {item.keys.map((k) => (
                            <span key={k} className="keycap">
                              {k}
                            </span>
                          ))}
                        </span>
                      ) : null}
                      {i === active && !item.keys ? (
                        <CornerDownLeft
                          size={14}
                          strokeWidth={1.5}
                          className="shrink-0 text-fg-muted"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 border-t border-rule px-4 py-2.5 text-[12px] text-fg-muted">
              <span className="flex items-center gap-1.5">
                <span className="keycap">↑</span>
                <span className="keycap">↓</span>
                Move
              </span>
              <span className="flex items-center gap-1.5">
                <span className="keycap">Enter</span>
                Open
              </span>
              <span className="ml-auto flex items-center gap-1.5">
                <span className="keycap">?</span>
                All shortcuts
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {sheet ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onMouseDown={() => setSheet(false)}
        >
          <div
            role="dialog"
            aria-label="Keyboard shortcuts"
            className="anim-fade w-full max-w-[440px] rounded-sheet border border-rule bg-surface-lift p-5 shadow-[0_16px_48px_rgba(0,0,0,0.28)]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-baseline justify-between pb-3">
              <h2 className="text-[17px] font-semibold">Keyboard shortcuts</h2>
              <button
                type="button"
                onClick={() => setSheet(false)}
                className="text-[14px] text-accent-text hover:opacity-80"
              >
                Done
              </button>
            </div>
            <ul className="divide-y divide-rule">
              {SHORTCUTS.map((s) => (
                <li
                  key={s.label}
                  className="flex h-10 items-center justify-between gap-3 text-[14px]"
                >
                  <span>{s.label}</span>
                  <span className="flex gap-1">
                    {s.keys.map((k) => (
                      <span key={k} className="keycap">
                        {k}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <p className="pt-3 text-[12px] text-fg-muted">
              For G shortcuts, press G and then the letter
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Opens the palette from anywhere, e.g. the search button in the sidebar. */
export function openCommandPalette() {
  window.dispatchEvent(new Event("khata-open-palette"));
}
