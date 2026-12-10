"use client";

import { IconTile, NEUTRAL } from "@/components/IconTile";
import clsx from "clsx";
import { CaseSensitive } from "lucide-react";
import { TEXT_SIZE_PRESETS, useTextSize } from "@/lib/use-text-size";

// Mirrors KhataMobile's Settings text-size row — a segmented three-way
// picker (Small / Medium / Large) instead of a slider, since there are only
// ever three fixed steps.
export function TextSizePicker() {
  const [textSizeKey, setTextSize] = useTextSize();

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <IconTile spec={{ icon: CaseSensitive, color: NEUTRAL }} size={32} />
      <div className="min-w-0 flex-1">
        <div className="t-body">Text size</div>
        <div className="t-label mb-2 text-fg-muted">Scales everything on screen</div>
        <div className="inline-flex rounded-chip bg-surface-sunk p-0.5">
          {TEXT_SIZE_PRESETS.map((p) => {
            const active = p.key === textSizeKey;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setTextSize(p.key)}
                aria-pressed={active}
                className={clsx(
                  "min-h-10 rounded-[10px] px-3.5 text-[14px] font-medium transition-colors",
                  active ? "bg-segment text-fg shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-fg-muted hover:text-fg",
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
