import React from 'react';
import { View } from 'react-native';
import { AppText as Text } from './ui/AppText';
import { AnimatedPressable } from './AnimatedPressable';
import { useAccent } from '../lib/accent';

// RN port of expense-tracker/components/ReceiptView.tsx — the describeEffect
// switch is ported verbatim; the 5-minute undo window is server-side (the
// web's 5s visual countdown bar is a decorative extra, skipped here).
export interface EffectLike {
  kind: string;
  [key: string]: unknown;
}
export interface ActionReceipt {
  id: string;
  summary: string;
  effects: EffectLike[];
  undoToken: string;
  spoken: string;
}
export interface NeedsConfirmation {
  needsConfirmation: true;
  reason: 'category' | 'account' | 'loan_action';
  proposal?: {
    name: string;
    type?: string;
    parentName?: string | null;
    balance?: number;
  };
  loanContext?: { person: string; outstanding: number | null };
  missing?: string[];
  /** Only set when reason is "account" for a transfer, which has TWO account
   *  slots — tells the client which field the picked chip should fill.
   *  Absent means "account_id", same as every other intent. */
  field?: 'account_id' | 'to_account_id';
  /** Set when committing with no account at all is a legitimate answer — an
   *  old loan whose funding account the user can't recall. */
  allowNoAccount?: boolean;
  /** Set only when the parent message was intent: "multi" — which of
   *  parsed.actions this confirmation is about. */
  actionIndex?: number;
}
export type CommitResponse =
  | ActionReceipt
  | NeedsConfirmation
  | { error: string };

// Ported from lib/format.ts (web app) — see HomeScreen.tsx for the same copy.
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(',')},${last3}`;
}

function formatPKR(amount: number): string {
  const negative = amount < 0;
  const [wholePart, decimalPart] = Math.abs(amount).toFixed(2).split('.');
  const grouped = groupIndian(wholePart!);
  const result = `${grouped}.${decimalPart}`;
  return negative ? `-${result}` : result;
}

export function describeEffect(effect: EffectLike): string {
  switch (effect.kind) {
    case 'transaction_added':
      return `${effect.item ?? effect.categoryPath ?? 'Entry'} — ${formatPKR(
        Number(effect.amount ?? 0),
      )}`;
    case 'category_created':
      return `Created category ${effect.name}`;
    case 'tag_created':
      return `Created tag "${effect.name}"`;
    case 'person_created':
      return `Added ${effect.name}`;
    case 'loan_opened':
      return `Loan opened — ${formatPKR(Number(effect.amount ?? 0))}`;
    case 'loan_updated':
      return `${effect.person} — ${formatPKR(
        Number(effect.outstanding ?? 0),
      )} outstanding`;
    case 'loan_settled':
      return `${effect.person}'s loan settled`;
    case 'transfer_made':
      return `${effect.from} → ${effect.to} — ${formatPKR(
        Number(effect.amount ?? 0),
      )}`;
    case 'account_created':
      return `Created account ${effect.name} — ${formatPKR(
        Number(effect.balance ?? 0),
      )}`;
    case 'balance_adjusted':
      return `${effect.name}: ${formatPKR(
        Number(effect.from ?? 0),
      )} → ${formatPKR(Number(effect.to ?? 0))}`;
    case 'nothing_changed':
      return `${effect.what} — ${effect.reason}`;
    default:
      return JSON.stringify(effect);
  }
}

export function ReceiptView({
  receipt,
  onUndo,
  onDone,
  doneLabel = 'Add another',
}: {
  receipt: ActionReceipt;
  onUndo: () => void;
  onDone: () => void;
  doneLabel?: string;
}) {
  const { color } = useAccent();
  return (
    <View>
      <View className="mb-3 flex-row items-center gap-2">
        <View className="h-5 w-5 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900">
          <Text className="text-[13px] font-bold text-emerald-600 dark:text-emerald-400">
            ✓
          </Text>
        </View>
        <Text className="text-xs text-neutral-500 dark:text-neutral-400">
          Done
        </Text>
      </View>

      <View className="border-t border-neutral-200 dark:border-zinc-800">
        {receipt.effects.map((effect, i) => (
          <View
            key={i}
            className="flex-row items-start gap-2.5 border-b border-neutral-100 py-2.5 dark:border-zinc-800"
          >
            <Text className="mt-0.5 text-neutral-400 dark:text-neutral-500">
              {effect.kind === 'nothing_changed' ? '•' : '✓'}
            </Text>
            <Text className="flex-1 text-[15px] text-neutral-700 dark:text-neutral-300">
              {describeEffect(effect)}
            </Text>
          </View>
        ))}
      </View>

      <View className="mt-5 flex-row gap-2">
        <AnimatedPressable
          onPress={onDone}
          style={{ backgroundColor: color }}
          className="flex-1 items-center justify-center rounded-xl py-3.5 active:opacity-80"
        >
          <Text className="text-[17px] font-medium text-white">
            {doneLabel}
          </Text>
        </AnimatedPressable>
        <AnimatedPressable
          onPress={onUndo}
          accessibilityLabel="Undo"
          className="h-[52px] w-[52px] items-center justify-center rounded-xl border border-neutral-200 active:opacity-80 dark:border-zinc-800"
        >
          <Text className="text-neutral-500 dark:text-neutral-400">Undo</Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}
