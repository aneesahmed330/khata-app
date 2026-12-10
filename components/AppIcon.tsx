/** The Khata app icon (ledger spine + three entry lines), same mark as the mobile app. */
export function AppIcon({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 180 180"
      aria-hidden
      className="shrink-0"
    >
      <rect width="180" height="180" rx="40" fill="#0F7B5F" />
      <rect x="44" y="38" width="7" height="104" rx="3.5" fill="#fff" />
      <rect
        x="57"
        y="38"
        width="3"
        height="104"
        rx="1.5"
        fill="#fff"
        opacity=".55"
      />
      <rect x="74" y="58" width="64" height="11" rx="5.5" fill="#fff" />
      <rect
        x="74"
        y="85"
        width="46"
        height="11"
        rx="5.5"
        fill="#fff"
        opacity=".75"
      />
      <rect
        x="74"
        y="112"
        width="28"
        height="11"
        rx="5.5"
        fill="#fff"
        opacity=".5"
      />
      <circle cx="120" cy="117.5" r="9" fill="#FFC53D" />
    </svg>
  );
}
