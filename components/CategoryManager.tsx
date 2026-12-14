"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { formatPKRWhole } from "@/lib/format";
import { CategoryTile } from "./IconTile";
import { Sensitive } from "./Sensitive";
import { IconBtn } from "./TagManager";

export interface CategoryRow {
  id: string;
  name: string;
  type: "expense" | "income";
  parentId: string | null;
  icon: string | null;
  color: string | null;
  entries: number;
  thisMonth: number;
}

type Mode =
  | { kind: "idle" }
  | { kind: "new"; parentId: string | null; name: string }
  | { kind: "edit"; id: string; name: string; parentId: string | null }
  | { kind: "delete"; id: string; moveTo: string };

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

const field =
  "h-9 rounded-row border border-rule bg-surface px-3 text-[15px] outline-none focus:border-accent";

/** Two-level category tree per type, with search, create, rename, move under
 *  another parent, and delete (moving its entries somewhere else first). */
export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const router = useRouter();
  const [type, setType] = useState<"expense" | "income">("expense");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ofType = categories.filter((c) => c.type === type);
  const roots = ofType.filter((c) => !c.parentId);
  const kids = (id: string) =>
    ofType
      .filter((c) => c.parentId === id)
      .sort(
        (a, b) => b.thisMonth - a.thisMonth || a.name.localeCompare(b.name),
      );
  const byId = new Map(categories.map((c) => [c.id, c]));
  const path = (c: CategoryRow) =>
    c.parentId ? `${byId.get(c.parentId)?.name} › ${c.name}` : c.name;

  const tree = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rootTotal = (r: CategoryRow) =>
      r.thisMonth + kids(r.id).reduce((s, k) => s + k.thisMonth, 0);
    return roots
      .map((r) => {
        const children = kids(r.id);
        if (!needle) return { root: r, children, total: rootTotal(r) };
        const hit = r.name.toLowerCase().includes(needle);
        const matching = children.filter((k) =>
          k.name.toLowerCase().includes(needle),
        );
        if (!hit && matching.length === 0) return null;
        return {
          root: r,
          children: hit ? children : matching,
          total: rootTotal(r),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort(
        (a, b) => b.total - a.total || a.root.name.localeCompare(b.root.name),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, type, q]);

  const run = async (
    fn: () => Promise<{ ok: boolean; data: { error?: string } }>,
  ) => {
    setBusy(true);
    setError(null);
    const r = await fn().finally(() => setBusy(false));
    if (!r.ok) return setError(r.data.error ?? "Something went wrong");
    setMode({ kind: "idle" });
    router.refresh();
  };

  const monthTotal = ofType.reduce((s, c) => s + c.thisMonth, 0);

  const renderRow = (c: CategoryRow, child = false) => {
    const subs = child ? [] : kids(c.id);
    const rolled = c.thisMonth + subs.reduce((t, k) => t + k.thisMonth, 0);
    if (mode.kind === "edit" && mode.id === c.id) {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() =>
              post(`/api/categories/${c.id}`, {
                action: "update",
                name: mode.name,
                parentId: mode.parentId,
                icon: c.icon,
                color: c.color,
              }),
            );
          }}
          className={clsx(
            "flex flex-wrap items-center gap-2 border-t border-rule py-3 pr-4",
            child ? "pl-14" : "pl-4",
          )}
        >
          <input
            autoFocus
            value={mode.name}
            onChange={(e) => setMode({ ...mode, name: e.target.value })}
            onKeyDown={(e) => e.key === "Escape" && setMode({ kind: "idle" })}
            className={clsx(field, "min-w-[180px] flex-1")}
          />
          <select
            value={mode.parentId ?? ""}
            disabled={subs.length > 0}
            onChange={(e) =>
              setMode({ ...mode, parentId: e.target.value || null })
            }
            className={field}
            title={
              subs.length > 0
                ? "Has subcategories, so it stays at the top level"
                : "Where it sits"
            }
          >
            <option value="">Top level</option>
            {roots
              .filter((r) => r.id !== c.id)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  Under {r.name}
                </option>
              ))}
          </select>
          <IconBtn label="Save" submit disabled={busy || !mode.name.trim()}>
            <Check size={16} strokeWidth={1.5} />
          </IconBtn>
          <IconBtn label="Cancel" onClick={() => setMode({ kind: "idle" })}>
            <X size={16} strokeWidth={1.5} />
          </IconBtn>
        </form>
      );
    }

    if (mode.kind === "delete" && mode.id === c.id) {
      const targets = ofType.filter(
        (x) => x.id !== c.id && x.parentId !== c.id,
      );
      return (
        <div
          className={clsx(
            "flex flex-wrap items-center gap-3 border-t border-rule bg-surface-sunk/40 py-3 pr-4 text-[14px]",
            child ? "pl-14" : "pl-4",
          )}
        >
          {subs.length > 0 ? (
            <span className="flex-1 text-fg-muted">
              {c.name} still has {subs.length}{" "}
              {subs.length === 1 ? "subcategory" : "subcategories"}. Move or
              delete those first
            </span>
          ) : c.entries > 0 ? (
            <>
              <span className="flex-1">
                Delete <span className="font-medium">{c.name}</span> and move
                its {c.entries} {c.entries === 1 ? "entry" : "entries"} to
              </span>
              <select
                value={mode.moveTo}
                onChange={(e) => setMode({ ...mode, moveTo: e.target.value })}
                className={field}
              >
                <option value="">Pick a category</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {path(t)}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <span className="flex-1">
              Delete <span className="font-medium">{c.name}</span>?{" "}
              <span className="text-fg-muted">No entries use it</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setMode({ kind: "idle" })}
            className="h-8 rounded-row px-3 text-fg-muted transition-colors hover:bg-surface-sunk hover:text-fg"
          >
            Cancel
          </button>
          {subs.length === 0 ? (
            <button
              type="button"
              disabled={busy || (c.entries > 0 && !mode.moveTo)}
              onClick={() =>
                run(() =>
                  post(`/api/categories/${c.id}`, {
                    action: "delete",
                    moveTo: mode.moveTo || undefined,
                  }),
                )
              }
              className="h-8 rounded-row bg-out px-3 text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {c.entries > 0 ? "Move and delete" : "Delete"}
            </button>
          ) : null}
        </div>
      );
    }

    return (
      <div
        className={clsx(
          "group flex min-h-[52px] items-center gap-3 border-t border-rule py-2 pr-4",
          child ? "pl-14" : "pl-4",
        )}
      >
        {child ? null : <CategoryTile name={c.name} size={28} />}
        <span className="min-w-0 flex-1">
          <span
            className={clsx(
              "block truncate",
              child ? "text-[15px]" : "text-[16px]",
            )}
          >
            {c.name}
          </span>
          <span className="block text-[12px] text-fg-muted">
            {c.entries} {c.entries === 1 ? "entry" : "entries"}
            {subs.length ? ` · ${subs.length} sub` : ""}
          </span>
        </span>
        <span className="tnum w-40 text-right text-[14px]">
          {rolled > 0 ? (
            <Sensitive>{`Rs ${formatPKRWhole(rolled)}`}</Sensitive>
          ) : (
            <span className="text-fg-faint">—</span>
          )}
        </span>
        <span className="flex w-[104px] items-center justify-end gap-0.5">
          {child ? null : (
            <IconBtn
              label={`Add under ${c.name}`}
              quiet
              onClick={() => setMode({ kind: "new", parentId: c.id, name: "" })}
            >
              <Plus size={16} strokeWidth={1.5} />
            </IconBtn>
          )}
          <IconBtn
            label={`Edit ${c.name}`}
            quiet
            onClick={() =>
              setMode({
                kind: "edit",
                id: c.id,
                name: c.name,
                parentId: c.parentId,
              })
            }
          >
            <Pencil size={16} strokeWidth={1.5} />
          </IconBtn>
          <IconBtn
            label={`Delete ${c.name}`}
            quiet
            onClick={() => setMode({ kind: "delete", id: c.id, moveTo: "" })}
          >
            <Trash2 size={16} strokeWidth={1.5} />
          </IconBtn>
        </span>
      </div>
    );
  };

  const renderNew = (parentId: string | null) =>
    mode.kind === "new" && mode.parentId === parentId ? (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() =>
            post("/api/categories", {
              name: mode.name,
              type,
              parentId,
              icon: null,
              color: null,
            }),
          );
        }}
        className={clsx(
          "flex items-center gap-2 border-t border-rule py-3 pr-4",
          parentId ? "pl-14" : "pl-4",
        )}
      >
        <input
          autoFocus
          value={mode.name}
          onChange={(e) => setMode({ ...mode, name: e.target.value })}
          onKeyDown={(e) => e.key === "Escape" && setMode({ kind: "idle" })}
          placeholder={
            parentId
              ? `New under ${byId.get(parentId)?.name}`
              : `New ${type} category`
          }
          className={clsx(field, "flex-1")}
        />
        <IconBtn label="Create" submit disabled={busy || !mode.name.trim()}>
          <Check size={16} strokeWidth={1.5} />
        </IconBtn>
        <IconBtn label="Cancel" onClick={() => setMode({ kind: "idle" })}>
          <X size={16} strokeWidth={1.5} />
        </IconBtn>
      </form>
    ) : null;

  return (
    <section className="overflow-hidden rounded-chip bg-surface-lift">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <div
          role="tablist"
          className="flex h-9 rounded-row bg-surface-sunk p-0.5"
        >
          {(["expense", "income"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={type === t}
              onClick={() => {
                setType(t);
                setMode({ kind: "idle" });
              }}
              className={clsx(
                "rounded-[8px] px-3 text-[14px] transition-colors",
                type === t
                  ? "bg-surface-lift text-fg shadow-sm"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              {t === "expense" ? "Spending" : "Income"}
            </button>
          ))}
        </div>
        <label className="flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-row bg-surface-sunk px-3 text-fg-muted focus-within:ring-2 focus-within:ring-accent/40">
          <Search size={16} strokeWidth={1.5} aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search categories"
            className="h-full flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-faint"
          />
        </label>
        <button
          type="button"
          onClick={() => setMode({ kind: "new", parentId: null, name: "" })}
          className="flex h-9 items-center gap-1.5 rounded-row bg-accent px-3 text-[14px] text-on-accent transition-opacity hover:opacity-90"
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden />
          New category
        </button>
      </div>

      {error ? (
        <p className="border-t border-rule px-4 py-2.5 text-[13px] text-out">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3 border-t border-rule px-4 py-2 text-[12px] font-semibold text-fg-muted">
        <span className="flex-1">
          {roots.length} groups · {ofType.length - roots.length} subcategories
        </span>
        <span className="tnum w-40 whitespace-nowrap text-right">
          This month{" "}
          <Sensitive>
            {monthTotal > 0 ? `Rs ${formatPKRWhole(monthTotal)}` : ""}
          </Sensitive>
        </span>
        <span className="w-[104px]" />
      </div>

      {renderNew(null)}
      {tree.length === 0 ? (
        <p className="border-t border-rule px-4 py-8 text-center text-[15px] text-fg-muted">
          No category matches that search
        </p>
      ) : null}
      {tree.map(({ root, children }) => (
        <div key={root.id}>
          {renderRow(root)}
          {children.map((k) => (
            <Fragment key={k.id}>{renderRow(k, true)}</Fragment>
          ))}
          {renderNew(root.id)}
        </div>
      ))}
    </section>
  );
}
