import {
  BatteryFull,
  ChevronRight,
  Mic,
  PenLine,
  Signal,
  Wifi,
  X,
} from "lucide-react";
import { categorySpec } from "@/components/IconTile";

const food = categorySpec("Food");

/** The Add screen of the mobile app at the moment a Roman Urdu voice note has
 *  been understood and is waiting for a confirm. Mirrors
 *  mobile/src/screens/AddScreen.tsx (PreviewSection). */
export function PhonePreview() {
  return (
    <div
      aria-label="Khata app: the voice note 'ma na 380 ka pulao khaya' becomes a Rs 380 food expense from Cash, waiting for you to save"
      role="img"
      className="w-[288px] rounded-t-[44px] bg-(--ph-bezel) px-[10px] pt-[10px] sm:w-[316px]"
    >
      <div className="overflow-hidden rounded-t-[34px] bg-(--ph-bg) pb-6 text-(--ph-fg)">
        <div className="flex h-11 items-center justify-between px-7 text-[13px] font-semibold tnum">
          <span>9:41</span>
          <span className="flex items-center gap-1" aria-hidden>
            <Signal size={14} strokeWidth={2.2} />
            <Wifi size={14} strokeWidth={2.2} />
            <BatteryFull size={18} strokeWidth={1.8} />
          </span>
        </div>

        <div className="flex h-11 items-center px-4">
          <div className="flex flex-1">
            <span className="flex size-8 items-center justify-center rounded-full bg-(--ph-fill)">
              <X size={16} strokeWidth={2.4} aria-hidden />
            </span>
          </div>
          <span className="text-[14px] font-semibold sm:text-[15px]">New entry</span>
          <div className="flex flex-1 justify-end">
            <span className="flex h-8 items-center gap-1 rounded-full bg-(--ph-tint-soft) px-2.5 text-[13px] font-semibold text-(--ph-tint)">
              <PenLine size={13} strokeWidth={2.4} aria-hidden />
              Manual
            </span>
          </div>
        </div>

        <div
          className="mk-rise mt-3 flex justify-end px-4"
          style={{ "--i": 3 } as React.CSSProperties}
        >
          <div className="flex max-w-[82%] items-center gap-1.5 rounded-[18px] rounded-br-[4px] bg-(--ph-bubble) px-3 py-2 text-white">
            <Mic size={13} strokeWidth={2.2} className="shrink-0" aria-hidden />
            <span className="text-[14px] leading-[19px]">
              ma na 380 ka pulao khaya
            </span>
          </div>
        </div>
        <div
          className="mk-rise flex justify-end px-5 pt-1.5 text-[11px] text-(--ph-tint)"
          style={{ "--i": 3 } as React.CSSProperties}
        >
          Heard wrong? Edit
        </div>

        <div className="mk-rise" style={{ "--i": 5 } as React.CSSProperties}>
          <div className="px-8 pb-1.5 pt-4 text-[12px] text-(--ph-fg2)">
            Khata understood · 1 entry
          </div>
          <div className="mx-4 flex items-center gap-2.5 rounded-[12px] bg-(--ph-card) px-3 py-2.5">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-white"
              style={{ backgroundColor: food.color }}
            >
              <food.icon size={16} strokeWidth={2} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">
                Pulao
              </span>
              <span className="block truncate text-[12px] text-(--ph-fg2)">
                Food · Cash · Today
              </span>
            </span>
            <span className="text-[14px] tnum">Rs 380</span>
          </div>

          <div className="px-8 pb-1.5 pt-4 text-[12px] text-(--ph-fg2)">
            Details · tap to change
          </div>
          <div className="mx-4 overflow-hidden rounded-[12px] bg-(--ph-card)">
            {[
              ["Amount", "Rs 380"],
              ["Account", "Cash"],
              ["Category", "Food › Dining out"],
              ["Date", "Today"],
            ].map(([k, v], i) => (
              <div key={k} className="pl-3">
                <div
                  className={`flex h-9 items-center gap-2 pr-2 text-[13px] ${i ? "border-t border-(--ph-sep)" : ""}`}
                >
                  <span className="flex-1">{k}</span>
                  <span className="text-(--ph-fg2) tnum">{v}</span>
                  <ChevronRight
                    size={14}
                    strokeWidth={2}
                    className="text-(--ph-fg2) opacity-60"
                    aria-hidden
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mx-4 mt-4 flex h-10 items-center justify-center rounded-[12px] bg-(--ph-bubble) text-[14px] font-semibold text-white">
            Save 1 entry · Rs 380
          </div>
          <div className="mt-1 flex h-8 items-center justify-center text-[13px] text-(--ph-tint)">
            Discard
          </div>
        </div>
      </div>
    </div>
  );
}
