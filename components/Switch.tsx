"use client";

import clsx from "clsx";

// A real boolean toggle — DESIGN.md has no switch primitive yet (ThemeToggle
// is two icon buttons, not a boolean), and "enable to hide balances" is
// genuinely a switch, not a two-state icon button.
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={clsx(
        "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 before:absolute before:-inset-x-1 before:-inset-y-2 before:content-['']",
        checked ? "bg-accent" : "bg-surface-sunk",
      )}
    >
      {/* left-0 is load-bearing. Without an inset anchor the knob falls back to
          its static position, which a button's inherited text-align shifts —
          it ended up at x=46 inside a 48px track, i.e. rendered off the end,
          so the switch read as a plain filled pill with no knob at all.
          Travel: 2px inset on each side of a 27px knob in a 51px track. */}
      <span
        aria-hidden
        className={clsx(
          "absolute left-0 top-1/2 size-[27px] -translate-y-1/2 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200",
          checked ? "translate-x-[22px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
}
