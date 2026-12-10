// Raw hex tokens for anything that takes a `color` prop (icons, SVG charts,
// ActivityIndicator, Switch, placeholders). className styling uses the same
// values via tailwind.config.js — keep the two in sync.
// Direction: neutral grouped UI, primary-text accent, money in/out carry the color.

// App icon / splash only; the interface accent is neutral.
export const BRAND = '#0F7B5F';

export const TINT = '#171717';
export const TINT_DARK = '#EDEDED';
export const ON_TINT = '#FFFFFF';
export const ON_TINT_DARK = '#171717';

export const POSITIVE = '#16A34A';
export const POSITIVE_DARK = '#4CC38A';
export const NEGATIVE = '#DC2626';
export const NEGATIVE_DARK = '#E5484D';
export const WARNING = '#C93400';
export const WARNING_DARK = '#FF9F0A';

export const LABEL = '#000000';
export const LABEL_DARK = '#F2F2F7';
export const SECONDARY = '#6C6C70';
export const SECONDARY_DARK = '#AEAEB2';
export const PLACEHOLDER = '#8E8E93';
export const SEPARATOR = '#E5E5EA';
export const SEPARATOR_DARK = '#38383A';
export const GROUPED_BG = '#F2F2F7';
export const GROUPED_BG_DARK = '#000000';
export const SURFACE = '#FFFFFF';
export const SURFACE_DARK = '#1C1C1E';
export const FILL = '#E9E9EB';
export const FILL_DARK = '#2C2C2E';
export const FIELD = '#E3E3E8';
export const FIELD_DARK = '#1C1C1E';
export const BORDER = '#D1D1D6';
export const BORDER_DARK = '#38383A';
export const INACTIVE = '#8E8E93';
export const INACTIVE_DARK = '#98989F';
export const CHEVRON = '#C7C7CC';
export const CHEVRON_DARK = '#5A5A5E';

// Legacy names still imported by screens.
export const PRIMARY = TINT;
export const PRIMARY_DARK = TINT_DARK;
export const ON_PRIMARY = ON_TINT;
export const SUCCESS = POSITIVE;
export const SUCCESS_DARK = POSITIVE_DARK;
export const DANGER = NEGATIVE;
export const DANGER_DARK = NEGATIVE_DARK;
export const ICON_MUTED_LIGHT = SECONDARY;
export const ICON_MUTED_DARK = SECONDARY_DARK;
export const PLACEHOLDER_LIGHT = PLACEHOLDER;
export const PLACEHOLDER_DARK = PLACEHOLDER;

// iOS system colors — categorical only (category icons, chart series).
export const CHART_SERIES = ['#FF9500', '#007AFF', '#30B0C7', '#FF2D55', '#AF52DE', '#34C759', '#5856D6', '#FFCC00'];
export const CHART_OTHER = '#8E8E93';

export const tint = (isDark: boolean) => (isDark ? TINT_DARK : TINT);
export const onTint = (isDark: boolean) => (isDark ? ON_TINT_DARK : ON_TINT);
export const field = (isDark: boolean) => (isDark ? FIELD_DARK : FIELD);
export const border = (isDark: boolean) => (isDark ? BORDER_DARK : BORDER);
export const inactive = (isDark: boolean) => (isDark ? INACTIVE_DARK : INACTIVE);
export const primary = tint;
export const positive = (isDark: boolean) => (isDark ? POSITIVE_DARK : POSITIVE);
export const negative = (isDark: boolean) => (isDark ? NEGATIVE_DARK : NEGATIVE);
export const warning = (isDark: boolean) => (isDark ? WARNING_DARK : WARNING);
export const label = (isDark: boolean) => (isDark ? LABEL_DARK : LABEL);
export const secondary = (isDark: boolean) => (isDark ? SECONDARY_DARK : SECONDARY);
export const iconMuted = secondary;
export const placeholder = (_isDark: boolean) => PLACEHOLDER;
export const separator = (isDark: boolean) => (isDark ? SEPARATOR_DARK : SEPARATOR);
export const groupedBg = (isDark: boolean) => (isDark ? GROUPED_BG_DARK : GROUPED_BG);
export const surface = (isDark: boolean) => (isDark ? SURFACE_DARK : SURFACE);
export const fill = (isDark: boolean) => (isDark ? FILL_DARK : FILL);
export const chevron = (isDark: boolean) => (isDark ? CHEVRON_DARK : CHEVRON);
