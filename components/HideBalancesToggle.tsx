"use client";

import { IconTile, NEUTRAL } from "@/components/IconTile";
import { EyeOff } from "lucide-react";
import { useHideBalances } from "@/lib/use-hide-balances";
import { Switch } from "@/components/Switch";

/** A bare row, not its own bordered box — it's meant to sit inside Settings'
 *  shared "Preferences" list alongside Theme and the net-worth switches, all
 *  sharing one divide-y container rather than each getting a separate box. */
export function HideBalancesToggle() {
  const [hidden, toggle] = useHideBalances();
  return (
    <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
      <IconTile spec={{ icon: EyeOff, color: NEUTRAL }} size={32} />
      <div className="min-w-0 flex-1">
        <div className="t-body">Hide balances</div>
        <div className="t-label text-fg-muted">Masks amounts across the app</div>
      </div>
      <Switch checked={hidden} onChange={toggle} label="Hide balances" />
    </div>
  );
}
