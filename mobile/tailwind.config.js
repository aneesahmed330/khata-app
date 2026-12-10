/** @type {import('tailwindcss').Config} */
// Tokens mirror src/lib/colors.ts. Neutral grouped style: light default,
// dark parity via `dark:` variants (darkMode 'class', driven by NativeWind's
// setColorScheme — see src/lib/theme.ts).
module.exports = {
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        tint: { DEFAULT: '#171717', dark: '#EDEDED' },
        'on-tint': { DEFAULT: '#FFFFFF', dark: '#171717' },
        field: { DEFAULT: '#E3E3E8', dark: '#1C1C1E' },
        border: { DEFAULT: '#D1D1D6', dark: '#38383A' },
        delete: '#DC2626',
        grouped: { DEFAULT: '#F2F2F7', dark: '#000000' },
        surface: { DEFAULT: '#FFFFFF', dark: '#1C1C1E' },
        fill: { DEFAULT: '#E9E9EB', dark: '#2C2C2E' },
        label: { DEFAULT: '#000000', dark: '#F2F2F7' },
        secondary: { DEFAULT: '#6C6C70', dark: '#AEAEB2' },
        separator: { DEFAULT: '#E5E5EA', dark: '#38383A' },
        positive: { DEFAULT: '#16A34A', dark: '#4CC38A' },
        negative: { DEFAULT: '#DC2626', dark: '#E5484D' },
        warn: { DEFAULT: '#C93400', dark: '#FF9F0A' },
      },
      // iOS text styles. AppText's TOKEN_SIZES must match.
      fontSize: {
        xs: '12px',
        sm: '13px',
        base: '17px',
        lg: '20px',
        xl: '22px',
        '2xl': '28px',
        '3xl': '34px',
        '4xl': '40px',
      },
    },
  },
  plugins: [],
};
