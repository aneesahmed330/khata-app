// Single source for every color a screen needs as a raw hex value (icon
// tints, ActivityIndicator, SVG charts, native modals) — className strings
// cover the rest via Tailwind's own indigo/amber/emerald/red scales, but
// anything that takes a `color` prop instead of a class needs a JS constant,
// and before this file existed each screen just re-typed the hex itself,
// which is how the app ended up with amber doing every job at once.

// Primary — the one color for "this is the main action on this screen"
// (buttons, active tab, FAB, selected states, focus rings). Indigo reads as
// a considered SaaS product; amber is demoted to SECONDARY so it stops
// competing with the primary action for attention on the same screen.
export const PRIMARY = '#4f46e5'; // indigo-600
export const PRIMARY_DARK = '#6366f1'; // indigo-500 — lighter on dark backgrounds
export const ON_PRIMARY = '#ffffff';

// Secondary/highlight — sparing use: a badge, a chart's second series, a
// "premium" touch. Never a primary CTA anymore.
export const SECONDARY = '#f59e0b'; // amber-500

// Semantic — meaning, not decoration. Never reused for anything else.
export const SUCCESS = '#059669'; // emerald-600
export const SUCCESS_DARK = '#34d399'; // emerald-400
export const DANGER = '#dc2626'; // red-600
export const DANGER_DARK = '#f87171'; // red-400
export const WARNING = '#f59e0b'; // amber-500 — budget "getting close" state

// Neutral text/icon tints not already covered by a `dark:text-*` className
// (e.g. inside an SVG, or a placeholderTextColor prop).
export const ICON_MUTED_LIGHT = '#737373'; // neutral-500
export const ICON_MUTED_DARK = '#a1a1aa'; // zinc-400
export const PLACEHOLDER_LIGHT = '#a3a3a3'; // neutral-400
export const PLACEHOLDER_DARK = '#71717a'; // zinc-500

export function primary(isDark: boolean): string {
  return isDark ? PRIMARY_DARK : PRIMARY;
}

export function iconMuted(isDark: boolean): string {
  return isDark ? ICON_MUTED_DARK : ICON_MUTED_LIGHT;
}

export function placeholder(isDark: boolean): string {
  return isDark ? PLACEHOLDER_DARK : PLACEHOLDER_LIGHT;
}
