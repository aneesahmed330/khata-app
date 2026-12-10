import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Pressable,
  View,
  type ViewProps,
} from 'react-native';
import { useColorScheme } from 'nativewind';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  Baby,
  Banknote,
  Car,
  ChevronDown,
  ChevronRight,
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
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
  Bus,
  Droplet,
  Flame,
  Wifi,
  Pill,
  BookOpen,
  Dog,
  Gamepad2,
  Music,
  Dumbbell,
  Scissors,
  Wrench,
  Briefcase,
  CreditCard,
  PiggyBank,
  Receipt,
  Sparkles,
  Heart,
  Users,
  Building2,
  Bike,
  Package,
  Hammer,
  Stethoscope,
  Laptop,
  type LucideIcon,
} from 'lucide-react-native';
import { AppText as Text } from './AppText';
import { AnimatedPressable } from '../AnimatedPressable';
import {
  CHART_SERIES,
  chevron,
  field,
  fill,
  label as labelColor,
  negative,
  onTint,
  secondary as secondaryColor,
  separator,
  surface,
  tint,
} from '../../lib/colors';

export function useIsDark() {
  return useColorScheme().colorScheme === 'dark';
}

// ---------- custom appearance ----------

/** Icons a user can pick for an account or category (stored by name on the server). */
export const ICON_CHOICES: Record<string, LucideIcon> = {
  Utensils,
  Coffee,
  ShoppingCart,
  ShoppingBag,
  Shirt,
  Car,
  Fuel,
  Bus,
  Bike,
  Plane,
  House,
  Zap,
  Droplet,
  Flame,
  Wifi,
  Smartphone,
  Laptop,
  HeartPulse,
  Stethoscope,
  Pill,
  GraduationCap,
  BookOpen,
  Baby,
  Dog,
  Gift,
  Heart,
  Clapperboard,
  Gamepad2,
  Music,
  Dumbbell,
  Scissors,
  Wrench,
  Hammer,
  Package,
  Briefcase,
  Building2,
  Users,
  Landmark,
  Banknote,
  Wallet,
  CreditCard,
  PiggyBank,
  TrendingUp,
  HandCoins,
  ArrowDownLeft,
  ArrowLeftRight,
  Receipt,
  Sparkles,
  Tag,
};

/** iOS system colors offered in the picker. */
export const COLOR_CHOICES = [
  '#FF3B30',
  '#FF9500',
  '#FFCC00',
  '#34C759',
  '#00C7BE',
  '#30B0C7',
  '#007AFF',
  '#5856D6',
  '#AF52DE',
  '#FF2D55',
  '#A2845E',
  '#8E8E93',
];

type Custom = { icon: string | null; color: string | null };
const norm = (s?: string | null) =>
  (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
let customCategories = new Map<string, Custom>();
let customAccounts = new Map<string, Custom>();

/** Fed by AppearanceProvider from /api/nl/context. */
export function setCustomAppearance(
  categories: Array<{ name: string } & Custom>,
  accounts: Array<{ name: string } & Custom>,
) {
  customCategories = new Map(
    categories.filter(c => c.icon || c.color).map(c => [norm(c.name), c]),
  );
  customAccounts = new Map(
    accounts.filter(a => a.icon || a.color).map(a => [norm(a.name), a]),
  );
}

function applyCustom(base: IconSpec, custom?: Custom): IconSpec {
  if (!custom) return base;
  return {
    icon: (custom.icon && ICON_CHOICES[custom.icon]) || base.icon,
    color: custom.color || base.color,
  };
}

// ---------- category icon ----------

type IconSpec = { icon: LucideIcon; color: string };

const RULES: Array<[RegExp, IconSpec]> = [
  [
    /salary|income|tankhwa|received|refund|dividend|profit|bonus/i,
    { icon: ArrowDownLeft, color: '#34C759' },
  ],
  [/transfer/i, { icon: ArrowLeftRight, color: '#8E8E93' }],
  [/loan|udhaar|lent|borrow|repay/i, { icon: HandCoins, color: '#AF52DE' }],
  [
    /invest|stock|share|gold|crypto|fund/i,
    { icon: TrendingUp, color: '#5856D6' },
  ],
  [/petrol|fuel|diesel/i, { icon: Fuel, color: '#007AFF' }],
  [
    /transport|car|ride|uber|careem|bike|taxi|travel fare|parking/i,
    { icon: Car, color: '#007AFF' },
  ],
  [/tea|chai|coffee|cafe/i, { icon: Coffee, color: '#A2845E' }],
  [
    /food|khana|lunch|dinner|breakfast|restaurant|eat|snack/i,
    { icon: Utensils, color: '#FF9500' },
  ],
  [/grocer|sabzi|ration|mart/i, { icon: ShoppingCart, color: '#34C759' }],
  [
    /bill|electric|bijli|gas|water|internet|utility/i,
    { icon: Zap, color: '#30B0C7' },
  ],
  [/mobile|phone|recharge|package/i, { icon: Smartphone, color: '#30B0C7' }],
  [/cloth|kapra|shoe|fashion/i, { icon: Shirt, color: '#FF2D55' }],
  [/shop|daraz|amazon|purchase/i, { icon: ShoppingBag, color: '#FF2D55' }],
  [
    /health|medic|doctor|pharma|hospital/i,
    { icon: HeartPulse, color: '#FF3B30' },
  ],
  [/rent|home|ghar|house|furniture/i, { icon: House, color: '#8E8E93' }],
  [/educat|school|fee|course|book/i, { icon: GraduationCap, color: '#5856D6' }],
  [
    /entertain|movie|netflix|game|subscription/i,
    { icon: Clapperboard, color: '#AF52DE' },
  ],
  [/gift|charity|sadqa|zakat|donation/i, { icon: Gift, color: '#FF2D55' }],
  [/travel|trip|flight|hotel/i, { icon: Plane, color: '#007AFF' }],
  [/kid|child|baby/i, { icon: Baby, color: '#FFCC00' }],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Default icon for a category name, ignoring any user customisation. */
export function defaultCategorySpec(name?: string | null): IconSpec {
  const n = name ?? '';
  for (const [re, spec] of RULES) if (re.test(n)) return spec;
  return { icon: Tag, color: CHART_SERIES[hash(n) % CHART_SERIES.length]! };
}

export function categorySpec(name?: string | null): IconSpec {
  return applyCustom(
    defaultCategorySpec(name),
    customCategories.get(norm(name)),
  );
}

export function defaultAccountSpec(type?: string | null): IconSpec {
  if (type === 'cash') return { icon: Banknote, color: '#34C759' };
  if (type === 'wallet') return { icon: Wallet, color: '#FF9500' };
  return { icon: Landmark, color: '#636366' };
}

export function accountSpec(
  type?: string | null,
  name?: string | null,
): IconSpec {
  return applyCustom(defaultAccountSpec(type), customAccounts.get(norm(name)));
}

/** Category/account tile: 12% tint of the item's color behind a colored glyph. */
export function IconSquare({
  icon: Icon,
  color,
  size = 32,
}: {
  icon: LucideIcon;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size / 4),
        backgroundColor: `${color}1F`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={Math.round(size * 0.56)} color={color} strokeWidth={1.75} />
    </View>
  );
}

/** Ledger double rule — only ever under a total. */
export function DoubleRule({ className = '' }: { className?: string }) {
  const isDark = useIsDark();
  const c = labelColor(isDark);
  return (
    <View className={className} style={{ opacity: 0.6 }}>
      <View style={{ height: 1, backgroundColor: c }} />
      <View style={{ height: 1, marginTop: 2, backgroundColor: c }} />
    </View>
  );
}

/** Plain row icon in the secondary text color, boxed to the tile width so labels align. */
export function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  const isDark = useIsDark();
  return (
    <View className="w-8 items-center">
      <Icon size={20} color={secondaryColor(isDark)} strokeWidth={1.75} />
    </View>
  );
}

export function CategoryIcon({
  name,
  size,
}: {
  name?: string | null;
  size?: number;
}) {
  const s = categorySpec(name);
  return <IconSquare icon={s.icon} color={s.color} size={size} />;
}

// ---------- layout ----------

/** Large title like iOS nav bar. Pass `top` = safe-area inset. */
export function LargeTitle({
  title,
  subtitle,
  right,
  top = 0,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  top?: number;
}) {
  return (
    <View
      className="flex-row items-end justify-between px-5 pb-1"
      style={{ paddingTop: top + 12 }}
    >
      <View className="min-w-0 flex-1">
        {subtitle ? (
          <Text className="text-[13px] font-medium text-secondary dark:text-secondary-dark">
            {subtitle}
          </Text>
        ) : null}
        <Text
          className="text-[34px] font-semibold text-label dark:text-label-dark"
          numberOfLines={1}
        >
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

/** "Budgets ............ Edit" — section heading above a group. */
export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const isDark = useIsDark();
  return (
    <View className="flex-row items-baseline justify-between px-5 pb-2 pt-8">
      <Text className="text-[17px] font-semibold text-label dark:text-label-dark">
        {title}
      </Text>
      {action && onAction ? (
        <AnimatedPressable onPress={onAction} hitSlop={10}>
          <Text className="text-[15px]" style={{ color: tint(isDark) }}>
            {action}
          </Text>
        </AnimatedPressable>
      ) : null}
    </View>
  );
}

/** Small label above a settings-style group. */
export function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text className="px-5 pb-2 pt-6 text-[13px] font-medium text-secondary dark:text-secondary-dark">
      {children}
    </Text>
  );
}

export function GroupFooter({ children }: { children: React.ReactNode }) {
  return (
    <Text className="px-5 pt-2 text-[13px] leading-[18px] text-secondary dark:text-secondary-dark">
      {children}
    </Text>
  );
}

/** Inset grouped container (white card on grouped background). */
export function Group({
  children,
  className = '',
  ...rest
}: ViewProps & { className?: string }) {
  return (
    <View
      className={`mx-4 overflow-hidden rounded-xl bg-surface dark:bg-surface-dark ${className}`}
      {...rest}
    >
      {children}
    </View>
  );
}

/** One list row. `first` hides the inset separator. */
export function Row({
  left,
  title,
  subtitle,
  value,
  valueClassName,
  valueSub,
  onPress,
  first,
  chevron: showChevron,
  right,
  minHeight,
  numberOfLines = 1,
}: {
  left?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  value?: React.ReactNode;
  valueClassName?: string;
  valueSub?: React.ReactNode;
  onPress?: () => void;
  first?: boolean;
  chevron?: boolean;
  right?: React.ReactNode;
  minHeight?: number;
  numberOfLines?: number;
}) {
  const isDark = useIsDark();
  const body = (
    <View
      className="flex-row items-center gap-3 pl-4"
      style={{ minHeight: minHeight ?? (subtitle ? 64 : 52) }}
    >
      {left}
      <View
        className={`min-w-0 flex-1 flex-row items-center gap-2 self-stretch pr-4 ${
          first ? '' : 'border-t border-separator dark:border-separator-dark'
        }`}
        style={first ? undefined : { borderTopWidth: 0.5 }}
      >
        <View className="min-w-0 flex-1 py-3">
          {typeof title === 'string' ? (
            <Text
              className="text-[17px] text-label dark:text-label-dark"
              numberOfLines={numberOfLines}
            >
              {title}
            </Text>
          ) : (
            title
          )}
          {subtitle ? (
            typeof subtitle === 'string' ? (
              <Text
                className="mt-0.5 text-[13px] text-secondary dark:text-secondary-dark"
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            ) : (
              subtitle
            )
          ) : null}
        </View>
        {value !== undefined || valueSub ? (
          <View className="items-end">
            {typeof value === 'string' ? (
              <Text
                className={`text-[17px] tabular-nums ${
                  valueClassName ?? 'text-label dark:text-label-dark'
                }`}
                numberOfLines={1}
              >
                {value}
              </Text>
            ) : (
              value
            )}
            {valueSub ? (
              typeof valueSub === 'string' ? (
                <Text className="mt-0.5 text-[13px] text-secondary dark:text-secondary-dark">
                  {valueSub}
                </Text>
              ) : (
                valueSub
              )
            ) : null}
          </View>
        ) : null}
        {right}
        {showChevron ? (
          <ChevronRight size={16} color={chevron(isDark)} strokeWidth={1.75} />
        ) : null}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      className="active:bg-fill/60 dark:active:bg-fill-dark/60"
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

export function SwitchRow({
  title,
  subtitle,
  value,
  onValueChange,
  first,
  disabled,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  first?: boolean;
  disabled?: boolean;
}) {
  return (
    <Row
      first={first}
      title={title}
      subtitle={subtitle}
      numberOfLines={2}
      right={
        <Toggle value={value} onValueChange={onValueChange} disabled={disabled} />
      }
    />
  );
}

// JS toggle: iOS 26 UISwitch is wider than the 51x31 Fabric measures, so the native one renders off-centre.
function Toggle({
  value,
  onValueChange,
  disabled,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const isDark = useIsDark();
  const anim = React.useRef(new Animated.Value(value ? 1 : 0)).current;
  React.useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 160,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [value, anim]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <Animated.View
        style={{
          width: 51,
          height: 31,
          borderRadius: 16,
          padding: 2,
          backgroundColor: anim.interpolate({
            inputRange: [0, 1],
            outputRange: [fill(isDark), tint(isDark)],
          }),
        }}
      >
        <Animated.View
          style={{
            width: 27,
            height: 27,
            borderRadius: 14,
            backgroundColor: '#FFFFFF',
            shadowColor: '#000',
            shadowOpacity: 0.1,
            shadowRadius: 2,
            shadowOffset: { width: 0, height: 1 },
            elevation: 1,
            transform: [
              { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) },
            ],
          }}
        />
      </Animated.View>
    </Pressable>
  );
}

// ---------- controls ----------

export function Button({
  title,
  onPress,
  variant = 'primary',
  busy,
  disabled,
  icon,
  className = '',
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'plain' | 'destructive';
  busy?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  className?: string;
}) {
  const isDark = useIsDark();
  const t = tint(isDark);
  const bg =
    variant === 'primary'
      ? t
      : variant === 'secondary'
      ? surface(isDark)
      : 'transparent';
  const fg =
    variant === 'primary'
      ? onTint(isDark)
      : variant === 'destructive'
      ? negative(isDark)
      : t;
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled || busy}
      className={`h-12 flex-row items-center justify-center gap-2 rounded-xl px-4 ${
        disabled ? 'opacity-40' : ''
      } ${className}`}
      style={{ backgroundColor: bg }}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon}
          <Text className="text-[17px] font-semibold" style={{ color: fg }}>
            {title}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  tone = 'neutral',
  dropdown,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tone?: 'neutral' | 'tint';
  dropdown?: boolean;
}) {
  const isDark = useIsDark();
  const solid = selected || tone === 'tint';
  const fg = solid ? onTint(isDark) : labelColor(isDark);
  return (
    <AnimatedPressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      className="h-9 flex-row items-center justify-center gap-1 rounded-full px-4"
      style={{ backgroundColor: solid ? tint(isDark) : isDark ? fill(isDark) : surface(isDark) }}
    >
      <Text className="text-[15px] font-medium" style={{ color: fg }}>
        {label}
      </Text>
      {dropdown ? <ChevronDown size={14} color={fg} strokeWidth={1.75} /> : null}
    </AnimatedPressable>
  );
}

/** iOS segmented control. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const isDark = useIsDark();
  return (
    <View
      className={`flex-row rounded-[9px] p-0.5 ${className}`}
      style={{ backgroundColor: field(isDark) }}
      accessibilityRole="tablist"
    >
      {options.map(o => {
        const on = o.value === value;
        return (
          <AnimatedPressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 6, bottom: 6 }}
            className="h-8 flex-1 items-center justify-center rounded-[7px]"
            style={
              on
                ? {
                    backgroundColor: isDark ? chevron(isDark) : surface(isDark),
                    shadowColor: '#000',
                    shadowOpacity: 0.12,
                    shadowRadius: 3,
                    shadowOffset: { width: 0, height: 1 },
                    elevation: 1,
                  }
                : undefined
            }
          >
            <Text
              className={`text-[13px] ${
                on ? 'font-semibold' : 'font-medium'
              } text-label dark:text-label-dark`}
            >
              {o.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

/** Thin progress bar. */
export function ProgressBar({ pct, color }: { pct: number; color: string }) {
  const isDark = useIsDark();
  return (
    <View
      className="h-1 overflow-hidden rounded-full"
      style={{ backgroundColor: isDark ? fill(isDark) : separator(isDark) }}
    >
      <View
        className="h-full rounded-full"
        style={{
          width: `${Math.max(0, Math.min(100, pct))}%`,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** Profile photo, or the name's initial on a tint circle. */
export function Avatar({
  name,
  uri,
  size = 48,
}: {
  name?: string | null;
  uri?: string | null;
  size?: number;
}) {
  const isDark = useIsDark();
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tint(isDark),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{ color: onTint(isDark), fontSize: size * 0.42, fontWeight: '600' }}
      >
        {(name?.trim()?.[0] ?? 'K').toUpperCase()}
      </Text>
    </View>
  );
}
