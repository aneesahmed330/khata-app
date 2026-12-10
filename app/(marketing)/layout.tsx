import "./marketing.css";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="mk min-h-screen overflow-x-clip">{children}</div>;
}
