/** Re-mounts on every navigation, so each page gets one short entrance. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
