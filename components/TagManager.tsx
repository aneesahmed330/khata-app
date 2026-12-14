"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  Check,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatPKRWhole } from "@/lib/format";
import { Sensitive } from "./Sensitive";

export interface TagRow {
  id: string;
  name: string;
  total: number;
  count: number;
  thisMonth: number;
  last: string | null;
}

const rs = (v: number) => `Rs ${formatPKRWhole(v)}`;
const fmtDay = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

type Mode =
  | { kind: "idle" }
  | { kind: "edit"; id: string; value: string; clash?: string }
  | { kind: "delete"; id: string };

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** Tags with their totals, plus search, create, rename (or merge into an
 *  existing tag) and delete. */
export function TagManager({ rows }: { rows: TagRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [creating, setCreating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle
      ? rows.filter((r) => r.name.toLowerCase().includes(needle))
      : rows;
  }, [rows, q]);
  const max = Math.max(...rows.map((r) => r.total), 1);

  const run = async (fn: () => Promise<boolean>) => {
    setBusy(true);
    setError(null);
    const done = await fn().finally(() => setBusy(false));
    if (done) {
      setMode({ kind: "idle" });
      setCreating(null);
      router.refresh();
    }
  };

  const create = () =>
    run(async () => {
      const r = await post("/api/tags", { name: creating ?? "" });
      if (!r.ok) setError(r.data.error ?? "Could not create the tag");
      else if (!r.data.created) setError(`"${r.data.name}" already exists`);
      return r.ok && r.data.created;
    });

  const rename = (id: string, value: string, merge = false) =>
    run(async () => {
      const r = await post(`/api/tags/${id}`, {
        action: "update",
        name: value,
        merge,
      });
      if (r.status === 409) {
        setMode({ kind: "edit", id, value, clash: r.data.clash });
        return false;
      }
      if (!r.ok) setError(r.data.error ?? "Could not rename the tag");
      return r.ok;
    });

  const remove = (id: string) =>
    run(async () => {
      const r = await post(`/api/tags/${id}`, { action: "delete" });
      if (!r.ok) setError(r.data.error ?? "Could not delete the tag");
      return r.ok;
    });

  return (
    <section className="overflow-hidden rounded-chip bg-surface-lift">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <label className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-row bg-surface-sunk px-3 text-fg-muted focus-within:ring-2 focus-within:ring-accent/40">
          <Search size={16} strokeWidth={1.5} aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tags"
            className="h-full flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-faint"
          />
        </label>
        <span className="tnum text-[13px] text-fg-muted">
          {shown.length} of {rows.length}
        </span>
        <button
          type="button"
          onClick={() => {
            setCreating("");
            setError(null);
          }}
          className="flex h-9 items-center gap-1.5 rounded-row bg-accent px-3 text-[14px] text-on-accent transition-opacity hover:opacity-90"
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden />
          New tag
        </button>
      </div>

      {creating !== null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
          className="flex items-center gap-2 border-t border-rule px-4 py-3"
        >
          <input
            autoFocus
            value={creating}
            onChange={(e) => setCreating(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setCreating(null)}
            placeholder="Tag name, like Trip or Eid"
            className="h-9 flex-1 rounded-row border border-rule bg-surface px-3 text-[15px] outline-none focus:border-accent"
          />
          <IconBtn
            label="Create tag"
            disabled={busy || !creating.trim()}
            submit
          >
            <Check size={16} strokeWidth={1.5} />
          </IconBtn>
          <IconBtn label="Cancel" onClick={() => setCreating(null)}>
            <X size={16} strokeWidth={1.5} />
          </IconBtn>
        </form>
      ) : null}

      {error ? (
        <p className="border-t border-rule px-4 py-2.5 text-[13px] text-out">
          {error}
        </p>
      ) : null}

      <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_120px_140px_88px] gap-4 border-t border-rule px-4 py-2 text-[12px] font-semibold text-fg-muted md:grid">
        <span>Tag</span>
        <span>Last entry</span>
        <span className="text-right">This month</span>
        <span className="text-right">Total</span>
        <span />
      </div>

      {shown.length === 0 ? (
        <p className="border-t border-rule px-4 py-8 text-center text-[15px] text-fg-muted">
          {rows.length ? "No tag matches that search" : "No tags yet"}
        </p>
      ) : null}

      {shown.map((r) => {
        if (mode.kind === "edit" && mode.id === r.id) {
          return (
            <form
              key={r.id}
              onSubmit={(e) => {
                e.preventDefault();
                rename(r.id, mode.value);
              }}
              className="border-t border-rule px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <input
                  autoFocus
                  value={mode.value}
                  onChange={(e) =>
                    setMode({ kind: "edit", id: r.id, value: e.target.value })
                  }
                  onKeyDown={(e) =>
                    e.key === "Escape" && setMode({ kind: "idle" })
                  }
                  className="h-9 flex-1 rounded-row border border-rule bg-surface px-3 text-[15px] outline-none focus:border-accent"
                />
                <IconBtn
                  label="Save name"
                  disabled={busy || !mode.value.trim()}
                  submit
                >
                  <Check size={16} strokeWidth={1.5} />
                </IconBtn>
                <IconBtn
                  label="Cancel"
                  onClick={() => setMode({ kind: "idle" })}
                >
                  <X size={16} strokeWidth={1.5} />
                </IconBtn>
              </div>
              {mode.clash ? (
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px] text-fg-muted">
                  <span>
                    &ldquo;{mode.clash}&rdquo; already exists. Merge {r.count}{" "}
                    {r.count === 1 ? "entry" : "entries"} into it?
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => rename(r.id, mode.value, true)}
                    className="h-8 rounded-row bg-accent px-3 text-on-accent transition-opacity hover:opacity-90"
                  >
                    Merge
                  </button>
                </div>
              ) : null}
            </form>
          );
        }

        if (mode.kind === "delete" && mode.id === r.id) {
          return (
            <div
              key={r.id}
              className="flex flex-wrap items-center gap-3 border-t border-rule bg-surface-sunk/40 px-4 py-3 text-[14px]"
            >
              <span className="flex-1">
                Delete <span className="font-medium">{r.name}</span>?{" "}
                <span className="text-fg-muted">
                  It comes off {r.count} {r.count === 1 ? "entry" : "entries"},
                  the entries stay
                </span>
              </span>
              <button
                type="button"
                onClick={() => setMode({ kind: "idle" })}
                className="h-8 rounded-row px-3 text-fg-muted transition-colors hover:bg-surface-sunk hover:text-fg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(r.id)}
                className="h-8 rounded-row bg-out px-3 text-white transition-opacity hover:opacity-90"
              >
                Delete
              </button>
            </div>
          );
        }

        return (
          <div
            key={r.id}
            className="group grid grid-cols-[minmax(0,1fr)_auto_88px] items-center gap-4 border-t border-rule px-4 py-3 transition-colors hover:bg-surface-sunk/40 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_120px_140px_88px]"
          >
            <Link href={`/tags/${r.id}`} className="min-w-0">
              <span className="flex items-baseline gap-2">
                <span className="truncate text-[16px]">{r.name}</span>
                <span className="tnum shrink-0 text-[13px] text-fg-muted">
                  {r.count} {r.count === 1 ? "entry" : "entries"}
                </span>
              </span>
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-sunk">
                <span
                  className="anim-bar-grow block h-full rounded-full bg-accent"
                  style={{
                    ["--bar-w" as string]: `${r.total > 0 ? Math.max((r.total / max) * 100, 1.5) : 0}%`,
                  }}
                />
              </span>
            </Link>
            <span className="hidden text-[14px] text-fg-muted md:block">
              {r.last ? fmtDay(r.last) : "—"}
            </span>
            <span className="tnum hidden text-right text-[14px] text-fg-muted md:block">
              {r.thisMonth > 0 ? <Sensitive>{rs(r.thisMonth)}</Sensitive> : "—"}
            </span>
            <span className="tnum text-right text-[15px]">
              {r.total > 0 ? (
                <Sensitive>{rs(r.total)}</Sensitive>
              ) : (
                <span className="text-fg-faint">—</span>
              )}
            </span>
            <span className="flex items-center justify-end gap-0.5">
              <IconBtn
                label={`Rename ${r.name}`}
                onClick={() =>
                  setMode({ kind: "edit", id: r.id, value: r.name })
                }
                quiet
              >
                <Pencil size={16} strokeWidth={1.5} />
              </IconBtn>
              <IconBtn
                label={`Delete ${r.name}`}
                onClick={() => setMode({ kind: "delete", id: r.id })}
                quiet
              >
                <Trash2 size={16} strokeWidth={1.5} />
              </IconBtn>
              <Link
                href={`/tags/${r.id}`}
                aria-label={`Open ${r.name}`}
                className="flex size-8 items-center justify-center text-fg-faint"
              >
                <ChevronRight size={16} strokeWidth={1.5} />
              </Link>
            </span>
          </div>
        );
      })}
    </section>
  );
}

export function IconBtn({
  label,
  onClick,
  disabled,
  submit,
  quiet,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  submit?: boolean;
  quiet?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type={submit ? "submit" : "button"}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "flex size-8 items-center justify-center rounded-row text-fg-muted transition-[color,background-color,opacity] hover:bg-surface-sunk hover:text-fg disabled:opacity-40",
        quiet &&
          "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
      )}
    >
      {children}
    </button>
  );
}
