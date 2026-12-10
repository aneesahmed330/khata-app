"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { accountSpec } from "@/components/IconTile";
import { formatPKRWhole } from "@/lib/format";

const ACCOUNTS = [
  { name: "Meezan Bank", type: "bank", balance: 184520 },
  { name: "HBL", type: "bank", balance: 62310 },
  { name: "Bank Al Falah", type: "bank", balance: 48900 },
  { name: "Cash", type: "cash", balance: 8640 },
  { name: "NayaPay", type: "wallet", balance: 7800 },
  { name: "SadaPay", type: "wallet", balance: 5160 },
  { name: "JazzCash", type: "wallet", balance: 3450 },
  { name: "EasyPaisa", type: "wallet", balance: 1220 },
];
const TYPE = { bank: "Bank", cash: "Cash", wallet: "Wallet" } as const;
const total = ACCOUNTS.reduce((s, a) => s + a.balance, 0);

export function AccountsGrid() {
  const [hidden, setHidden] = useState(false);
  const money = (v: number) =>
    hidden ? "Rs ••••••" : `Rs ${formatPKRWhole(v)}`;

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-(--mk-fg2)">
            {ACCOUNTS.length} accounts
          </div>
          <div className="mt-1 inline-block">
            <div className="text-[22px] font-medium leading-tight tnum">
              {money(total)}
            </div>
            <div className="mk-double mt-1.5 text-(--mk-fg)" aria-hidden />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setHidden((h) => !h)}
          aria-pressed={hidden}
          className="flex h-10 items-center gap-2 rounded-[10px] border border-(--mk-line) bg-(--mk-card) px-3 text-[13px] text-(--mk-fg2) transition-colors duration-150 hover:bg-(--mk-raised) active:scale-[0.98]"
        >
          {hidden ? (
            <Eye size={16} strokeWidth={1.75} aria-hidden />
          ) : (
            <EyeOff size={16} strokeWidth={1.75} aria-hidden />
          )}
          {hidden ? "Show balances" : "Hide balances"}
        </button>
      </div>

      <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {ACCOUNTS.map((a) => {
          const spec = accountSpec(a.type);
          return (
            <li
              key={a.name}
              className="rounded-[12px] border border-(--mk-line) bg-(--mk-card) p-3 sm:p-4"
            >
              <div className="flex items-center gap-2">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-white"
                  style={{ backgroundColor: spec.color }}
                >
                  <spec.icon size={15} strokeWidth={2} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">
                    {a.name}
                  </span>
                  <span className="block text-[11px] leading-4 text-(--mk-fg3)">
                    {TYPE[a.type as keyof typeof TYPE]}
                  </span>
                </span>
              </div>
              <div className="mt-3 truncate text-[15px] tnum">
                {money(a.balance)}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
