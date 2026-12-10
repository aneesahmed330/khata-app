// Custom icon/color for accounts and categories. Icons are lucide icon names
// rendered by the mobile app (unknown names fall back to a default glyph), so
// the server only checks the shape, not membership in a list.
const ICON_RE = /^[A-Z][A-Za-z0-9]{1,30}$/;
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export type Appearance = { icon: string | null; color: string | null };

/** null = clear back to the default; undefined in the result = invalid. */
export function parseAppearance(body: { icon?: unknown; color?: unknown }): Appearance | undefined {
  const icon = body.icon ?? null;
  const color = body.color ?? null;
  if (icon !== null && (typeof icon !== "string" || !ICON_RE.test(icon))) return undefined;
  if (color !== null && (typeof color !== "string" || !COLOR_RE.test(color))) return undefined;
  return { icon, color };
}
