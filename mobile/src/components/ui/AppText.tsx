import React from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { useFontScale } from '../../lib/fontScale';

// Every screen sets its text size via an arbitrary Tailwind value
// (`text-[17px]`) rather than a theme-scale token, so a global font-size
// setting can't work through NativeWind/Tailwind config alone — it has to
// read the pixel value back out of className and re-apply it, scaled, as an
// inline style (which NativeWind lets win over the className-derived one).
// A handful of theme-scale tokens are covered too, in case one shows up.
const ARBITRARY_SIZE_RE = /text-\[(\d+(?:\.\d+)?)(?:px)?\]/;
const TOKEN_SIZES: Record<string, number> = {
  'text-xs': 12,
  'text-sm': 14,
  'text-base': 16,
  'text-lg': 18,
  'text-xl': 20,
  'text-2xl': 24,
  'text-3xl': 30,
  'text-4xl': 36,
};

function extractBaseFontSize(className?: string): number | null {
  if (!className) return null;
  const arbitrary = className.match(ARBITRARY_SIZE_RE);
  if (arbitrary) return parseFloat(arbitrary[1]!);
  const classes = className.split(/\s+/);
  for (const token of classes) {
    const size = TOKEN_SIZES[token];
    if (size) return size;
  }
  return null;
}

/** Drop-in replacement for RN's `Text` — every screen imports this as
 *  `Text` instead (see each file's import line), so switching the app's
 *  font size setting (Settings > Text size) takes effect everywhere without
 *  touching individual screens. */
export function AppText({
  className,
  style,
  ...rest
}: TextProps & { className?: string }) {
  const { scale } = useFontScale();
  const baseSize = extractBaseFontSize(className);
  const scaledStyle =
    baseSize !== null && scale !== 1
      ? { fontSize: baseSize * scale }
      : undefined;

  return (
    <RNText
      className={className}
      style={scaledStyle ? [scaledStyle, style] : style}
      {...rest}
    />
  );
}
