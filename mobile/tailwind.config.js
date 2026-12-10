/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // 'class' (not the default 'media') so the theme is a user choice via
  // NativeWind's setColorScheme(), not just whatever the OS reports — same
  // as the web app's own explicit light/dark toggle (DESIGN.md), not a
  // prefers-color-scheme-only site.
  darkMode: 'class',
  theme: {
    extend: {
      // Bumped ~1-2px over Tailwind's defaults across the board for readability.
      fontSize: {
        xs: '13px',
        sm: '15px',
        base: '17px',
        lg: '19px',
        xl: '21px',
        '2xl': '26px',
        '3xl': '32px',
        '4xl': '38px',
      },
    },
  },
  plugins: [],
};
