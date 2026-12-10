import {
  ArrowDownLeft,
  ArrowLeftRight,
  Baby,
  Banknote,
  Car,
  Clapperboard,
  Coffee,
  Fuel,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  Plane,
  Scale,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { TxnType } from "@/lib/types";

// Same name→glyph/colour rules as mobile/src/components/ui/Kit.tsx so a
// category reads identically on both platforms (iOS system palette).
type IconSpec = { icon: LucideIcon; color: string };

const SERIES = [
  "#FF9500",
  "#007AFF",
  "#30B0C7",
  "#FF2D55",
  "#AF52DE",
  "#34C759",
  "#5856D6",
  "#FFCC00",
];

const RULES: Array<[RegExp, IconSpec]> = [
  [
    /salary|income|tankhwa|received|refund|dividend|profit|bonus/i,
    { icon: ArrowDownLeft, color: "#34C759" },
  ],
  [/transfer/i, { icon: ArrowLeftRight, color: "#8E8E93" }],
  [/adjustment/i, { icon: Scale, color: "#8E8E93" }],
  [/loan|udhaar|lent|borrow|repay/i, { icon: HandCoins, color: "#AF52DE" }],
  [
    /invest|stock|share|gold|crypto|fund/i,
    { icon: TrendingUp, color: "#5856D6" },
  ],
  [/petrol|fuel|diesel/i, { icon: Fuel, color: "#007AFF" }],
  [
    /transport|car|ride|uber|careem|bike|taxi|travel fare|parking/i,
    { icon: Car, color: "#007AFF" },
  ],
  [/tea|chai|coffee|cafe/i, { icon: Coffee, color: "#A2845E" }],
  [
    /food|khana|lunch|dinner|breakfast|restaurant|eat|snack/i,
    { icon: Utensils, color: "#FF9500" },
  ],
  [/grocer|sabzi|ration|mart/i, { icon: ShoppingCart, color: "#34C759" }],
  [
    /bill|electric|bijli|gas|water|internet|utility/i,
    { icon: Zap, color: "#30B0C7" },
  ],
  [/mobile|phone|recharge|package/i, { icon: Smartphone, color: "#30B0C7" }],
  [/cloth|kapra|shoe|fashion/i, { icon: Shirt, color: "#FF2D55" }],
  [/shop|daraz|amazon|purchase/i, { icon: ShoppingBag, color: "#FF2D55" }],
  [
    /health|medic|doctor|pharma|hospital/i,
    { icon: HeartPulse, color: "#FF3B30" },
  ],
  [/rent|home|ghar|house|furniture/i, { icon: House, color: "#8E8E93" }],
  [/educat|school|fee|course|book/i, { icon: GraduationCap, color: "#5856D6" }],
  [
    /entertain|movie|netflix|game|subscription/i,
    { icon: Clapperboard, color: "#AF52DE" },
  ],
  [/gift|charity|sadqa|zakat|donation/i, { icon: Gift, color: "#FF2D55" }],
  [/travel|trip|flight|hotel/i, { icon: Plane, color: "#007AFF" }],
  [/kid|child|baby/i, { icon: Baby, color: "#FFCC00" }],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function categorySpec(name?: string | null): IconSpec {
  const n = name ?? "";
  for (const [re, spec] of RULES) if (re.test(n)) return spec;
  return { icon: Tag, color: SERIES[hash(n) % SERIES.length]! };
}

export function accountSpec(type?: string | null): IconSpec {
  if (type === "cash") return { icon: Banknote, color: "#34C759" };
  if (type === "wallet") return { icon: Wallet, color: "#FF9500" };
  return { icon: Landmark, color: "#636366" };
}

/** Which name drives a ledger row's tile — mirrors mobile HistoryScreen.iconName. */
export function txnIconName(
  type: TxnType,
  categoryPath?: string,
  item?: string,
): string | undefined {
  switch (type) {
    case "expense":
      return categoryPath ?? item;
    case "transfer":
      return "transfer";
    case "adjustment":
      return "adjustment";
    case "income":
    case "dividend":
      return "income";
    case "investment_buy":
    case "investment_sell":
      return "invest";
    default:
      return "loan";
  }
}

/** Chrome rows (settings, preferences) use this instead of a colour so the
 *  colour stays reserved for content like categories and accounts. */
export const NEUTRAL = "neutral";

/** Coloured rounded square with a white glyph — iOS Settings style. */
export function IconTile({
  spec,
  size = 30,
}: {
  spec: IconSpec;
  size?: number;
}) {
  const Icon = spec.icon;
  if (spec.color === NEUTRAL) {
    return (
      <span
        aria-hidden
        className="flex shrink-0 items-center justify-center rounded-lg bg-surface-sunk text-fg-muted"
        style={{ width: size, height: size }}
      >
        <Icon size={18} strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.27,
        backgroundColor: spec.color,
      }}
    >
      <Icon size={Math.round(size * 0.56)} color="#fff" strokeWidth={2.2} />
    </span>
  );
}

export function CategoryTile({
  name,
  size,
}: {
  name?: string | null;
  size?: number;
}) {
  return <IconTile spec={categorySpec(name)} size={size} />;
}
