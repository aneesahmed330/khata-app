import { PhonePreview } from "./PhonePreview";

// Older lines already written in the ledger, in faint ink behind the phone.
const INK = [
  ["Doodh", "220"],
  ["Bijli", "6,210"],
  ["Sabzi", "640"],
  ["Petrol", "2,000"],
  ["Chai", "120"],
  ["Udhaar", "5,000"],
  ["Atta", "1,850"],
  ["Dawai", "1,140"],
  ["Dahi", "180"],
  ["Kiraya", "300"],
  ["Chai", "150"],
  ["Pulao", "380"],
];

/** A bahi-khata leaf: ruled lines, the red double margin and a double rule
 *  under the heading, with the app's Add screen rising from its lower edge. */
export function HeroStage() {
  return (
    <div className="mk-ruled relative overflow-hidden rounded-[20px] border border-(--mk-line) pt-[88px] sm:pt-[100px]">
      <div
        className="absolute inset-x-0 top-[64px] h-1 border-y border-(--mk-ledger)"
        aria-hidden
      />
      <div
        className="absolute inset-y-0 left-10 w-1 border-x border-(--mk-ledger) sm:left-14"
        aria-hidden
      />
      <div
        className="absolute inset-y-0 right-10 w-1 border-x border-(--mk-ledger) sm:right-[92px]"
        aria-hidden
      />

      <div
        className="absolute inset-x-0 top-0 flex h-[64px] items-end pb-3 pl-14 pr-3 text-[12px] text-(--mk-fg3) sm:pl-[76px] sm:pr-4"
        aria-hidden
      >
        <span className="flex-1">December 2026</span>
        <span>Rs</span>
      </div>

      <div
        className="absolute inset-x-0 top-[72px] hidden sm:block"
        aria-hidden
      >
        {INK.map(([item, amt], i) => (
          <div
            key={i}
            className="flex h-9 items-end pb-1.5 pl-[76px] pr-4 text-[13px] text-(--mk-ink)"
          >
            <span className="flex-1">{item}</span>
            <span className="tnum">{amt}</span>
          </div>
        ))}
      </div>

      <div className="relative flex justify-center sm:justify-end sm:pr-[104px]">
        <PhonePreview />
      </div>
    </div>
  );
}
