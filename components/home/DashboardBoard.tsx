"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowLeftRight, ArrowUp, GripVertical } from "lucide-react";

export type Column = "main" | "side";
export interface BoardLayout {
  main: string[];
  side: string[];
}
export interface BoardCard {
  id: string;
  label: string;
  column: Column;
  node: React.ReactNode;
}

export const BOARD_COOKIE = "khata-board";
export const EDIT_LAYOUT_EVENT = "khata-edit-layout";

function resolve(cards: BoardCard[], saved: BoardLayout | null): BoardLayout {
  const ids = new Set(cards.map((c) => c.id));
  const seen = new Set<string>();
  const out: BoardLayout = { main: [], side: [] };
  for (const col of ["main", "side"] as const) {
    for (const id of saved?.[col] ?? []) {
      if (ids.has(id) && !seen.has(id)) {
        out[col].push(id);
        seen.add(id);
      }
    }
  }
  for (const c of cards) if (!seen.has(c.id)) out[c.column].push(c.id);
  return out;
}

function save(layout: BoardLayout | null) {
  document.cookie = layout
    ? `${BOARD_COOKIE}=${encodeURIComponent(JSON.stringify(layout))}; path=/; max-age=31536000; samesite=lax`
    : `${BOARD_COOKIE}=; path=/; max-age=0`;
}

/** Home's two columns of cards, reorderable by drag or by the arrow buttons
 *  in edit mode. The order lives in a cookie so the server renders it
 *  directly and the page never jumps on load. */
export function DashboardBoard({
  cards,
  saved,
}: {
  cards: BoardCard[];
  saved: BoardLayout | null;
}) {
  const [layout, setLayout] = useState(() => resolve(cards, saved));
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const byId = new Map(cards.map((c) => [c.id, c]));

  useEffect(() => {
    const toggle = () => setEditing((e) => !e);
    window.addEventListener(EDIT_LAYOUT_EVENT, toggle);
    return () => window.removeEventListener(EDIT_LAYOUT_EVENT, toggle);
  }, []);

  const commit = (next: BoardLayout) => {
    setLayout(next);
    save(next);
  };

  const move = (id: string, to: Column, beforeId: string | null) => {
    const next: BoardLayout = {
      main: layout.main.filter((x) => x !== id),
      side: layout.side.filter((x) => x !== id),
    };
    const list = next[to];
    const at = beforeId ? list.indexOf(beforeId) : -1;
    list.splice(at === -1 ? list.length : at, 0, id);
    commit(next);
  };

  const step = (id: string, col: Column, dir: -1 | 1) => {
    const list = [...layout[col]];
    const i = list.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    commit({ ...layout, [col]: list });
  };

  const endDrag = () => {
    setDragId(null);
    setOver(null);
  };

  const renderColumn = (col: Column) => (
    <div
      className="flex min-w-0 flex-col gap-4"
      onDragOver={(e) => {
        if (!dragId) return;
        e.preventDefault();
        if (e.target === e.currentTarget) setOver(`end:${col}`);
      }}
      onDrop={(e) => {
        if (!dragId || e.target !== e.currentTarget) return;
        e.preventDefault();
        move(dragId, col, null);
        endDrag();
      }}
    >
      {layout[col].map((id, i) => {
        const card = byId.get(id)!;
        return (
          <div
            key={id}
            className="board-card"
            draggable={editing}
            data-dragging={dragId === id || undefined}
            data-over={(over === id && dragId !== id) || undefined}
            onDragStart={(e) => {
              setDragId(id);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", id);
            }}
            onDragOver={(e) => {
              if (!dragId) return;
              e.preventDefault();
              e.stopPropagation();
              setOver(id);
            }}
            onDrop={(e) => {
              if (!dragId) return;
              e.preventDefault();
              e.stopPropagation();
              if (dragId !== id) move(dragId, col, id);
              endDrag();
            }}
            onDragEnd={endDrag}
          >
            {editing ? (
              <div className="mb-2 flex h-9 cursor-grab items-center gap-2 rounded-row bg-surface-sunk px-2 text-[13px] text-fg-muted active:cursor-grabbing">
                <GripVertical size={16} strokeWidth={1.5} aria-hidden />
                <span className="flex-1 truncate text-fg">{card.label}</span>
                <IconButton
                  label={`Move ${card.label} up`}
                  disabled={i === 0}
                  onClick={() => step(id, col, -1)}
                >
                  <ArrowUp size={16} strokeWidth={1.5} />
                </IconButton>
                <IconButton
                  label={`Move ${card.label} down`}
                  disabled={i === layout[col].length - 1}
                  onClick={() => step(id, col, 1)}
                >
                  <ArrowDown size={16} strokeWidth={1.5} />
                </IconButton>
                <IconButton
                  label={`Move ${card.label} to the other column`}
                  onClick={() =>
                    move(id, col === "main" ? "side" : "main", null)
                  }
                >
                  <ArrowLeftRight size={16} strokeWidth={1.5} />
                </IconButton>
              </div>
            ) : null}
            <div className={clsx(editing && "pointer-events-none select-none")}>
              {card.node}
            </div>
          </div>
        );
      })}
      {editing ? (
        <div
          data-over={over === `end:${col}` || undefined}
          className="board-card flex h-12 items-center justify-center rounded-chip border border-dashed border-rule text-[13px] text-fg-muted"
          onDragOver={(e) => {
            if (!dragId) return;
            e.preventDefault();
            e.stopPropagation();
            setOver(`end:${col}`);
          }}
          onDrop={(e) => {
            if (!dragId) return;
            e.preventDefault();
            e.stopPropagation();
            move(dragId, col, null);
            endDrag();
          }}
        >
          Drop here to place last
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {editing ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-chip bg-surface-lift px-4 py-3 text-[14px]">
          <span className="text-fg-muted">
            Drag cards by their bar, or use the arrows
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const reset = resolve(cards, null);
                setLayout(reset);
                save(null);
              }}
              className="h-9 rounded-row px-3 text-fg-muted transition-colors hover:bg-surface-sunk hover:text-fg"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9 rounded-row bg-accent px-4 text-on-accent transition-opacity hover:opacity-90"
            >
              Done
            </button>
          </span>
        </div>
      ) : null}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {renderColumn("main")}
        {renderColumn("side")}
      </div>
    </>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded-[6px] transition-colors hover:bg-surface-lift hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

export function EditLayoutButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(EDIT_LAYOUT_EVENT))}
      className="h-9 rounded-row px-3 text-[14px] text-fg-muted transition-colors hover:bg-surface-lift hover:text-fg"
    >
      Edit layout
    </button>
  );
}
