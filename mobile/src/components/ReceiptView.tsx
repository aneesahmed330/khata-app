import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { AnimatedPressable } from './AnimatedPressable';
import { Check, Minus } from 'lucide-react-native';
import { AppText as Text } from './ui/AppText';
import {
  Button,
  CategoryIcon,
  Group,
  GroupLabel,
  Row,
  useIsDark,
} from './ui/Kit';
import { fill, onTint, secondary, tint } from '../lib/colors';
import { rs, useHideAmounts } from '../lib/money';

// The 5-minute undo window is server-side.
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

export function describeEffect(
  effect: EffectLike,
  money: (amount: number) => string = rs,
): string {
  const m = (v: unknown) => money(Number(v ?? 0));
  switch (effect.kind) {
    case 'transaction_added':
      return `${effect.item ?? effect.categoryPath ?? 'Entry'} — ${m(effect.amount)}`;
    case 'category_created':
      return `Created category ${effect.name}`;
    case 'tag_created':
      return `Created tag "${effect.name}"`;
    case 'person_created':
      return `Added ${effect.name}`;
    case 'loan_opened':
      return `Loan opened — ${m(effect.amount)}`;
    case 'loan_updated':
      return `${effect.person} — ${m(effect.outstanding)} outstanding`;
    case 'loan_settled':
      return `${effect.person}'s loan settled`;
    case 'transfer_made':
      return `${effect.from} → ${effect.to} — ${m(effect.amount)}`;
    case 'account_created':
      return `Created account ${effect.name} — ${m(effect.balance)}`;
    case 'balance_adjusted':
      return `${effect.name}: ${m(effect.from)} → ${m(effect.to)}`;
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
  autoLeaveMs,
  onAutoLeave,
}: {
  receipt: ActionReceipt;
  onUndo: () => void;
  onDone: () => void;
  doneLabel?: string;
  /** After this long, onAutoLeave fires unless the user taps "Stay". */
  autoLeaveMs?: number;
  onAutoLeave?: () => void;
}) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const enter = useRef(new Animated.Value(0)).current;
  const badge = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const [staying, setStaying] = useState(false);
  const leaveRef = useRef(onAutoLeave);
  leaveRef.current = onAutoLeave;

  useEffect(() => {
    const ease = Easing.bezier(0.22, 1, 0.36, 1);
    Animated.timing(enter, { toValue: 1, duration: 300, easing: ease, useNativeDriver: true }).start();
    Animated.sequence([
      Animated.delay(60),
      Animated.timing(badge, { toValue: 1, duration: 200, easing: ease, useNativeDriver: true }),
    ]).start();
  }, [enter, badge]);

  useEffect(() => {
    if (!autoLeaveMs || staying) return;
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: autoLeaveMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) leaveRef.current?.();
    });
    return () => anim.stop();
  }, [autoLeaveMs, staying, progress]);

  const changed = receipt.effects.some(e => e.kind !== 'nothing_changed');

  return (
    <Animated.View
      style={{
        opacity: enter,
        transform: [
          { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
        ],
      }}
    >
      <View className="items-center gap-2 px-5 pb-2 pt-4">
        <Animated.View
          className="h-16 w-16 items-center justify-center rounded-full"
          style={{
            backgroundColor: changed ? tint(isDark) : fill(isDark),
            opacity: badge,
            transform: [{ scale: badge.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
          }}
        >
          <Check size={32} color={changed ? onTint(isDark) : secondary(isDark)} strokeWidth={1.75} />
        </Animated.View>
        <Text className="text-[20px] font-semibold text-label dark:text-label-dark">
          {changed ? 'Saved' : 'Nothing changed'}
        </Text>
      </View>

      <GroupLabel>Changes</GroupLabel>
      <Group>
        {receipt.effects.map((effect, i) => (
          <Row
            key={i}
            first={i === 0}
            numberOfLines={2}
            left={
              effect.kind === 'transaction_added' ? (
                <CategoryIcon name={String(effect.categoryPath ?? effect.item ?? '')} />
              ) : (
                <View className="w-8 items-center">
                  {effect.kind === 'nothing_changed' ? (
                    <Minus size={20} color={secondary(isDark)} strokeWidth={1.75} />
                  ) : (
                    <Check size={20} color={secondary(isDark)} strokeWidth={1.75} />
                  )}
                </View>
              )
            }
            title={describeEffect(effect, n => show(rs(n)))}
          />
        ))}
      </Group>

      <View className="mx-4 mt-5 flex-row gap-2">
        <Button title={doneLabel} onPress={onDone} className="flex-1" />
        <Button title="Undo" variant="secondary" onPress={onUndo} className="px-6" />
      </View>

      {autoLeaveMs && !staying ? (
        <View className="mx-4 mt-5">
          <View className="h-1 overflow-hidden rounded-full bg-fill dark:bg-fill-dark">
            <Animated.View
              className="h-full rounded-full"
              style={{
                backgroundColor: tint(isDark),
                width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
              }}
            />
          </View>
          <View className="mt-2 flex-row items-center justify-between">
            <Text className="text-[13px] text-secondary dark:text-secondary-dark">
              Opening Activity…
            </Text>
            <AnimatedPressable onPress={() => setStaying(true)} hitSlop={10}>
              <Text className="text-[15px] font-medium" style={{ color: tint(isDark) }}>
                Stay here
              </Text>
            </AnimatedPressable>
          </View>
        </View>
      ) : null}
    </Animated.View>
  );
}
