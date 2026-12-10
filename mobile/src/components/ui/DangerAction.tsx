import React from 'react';
import { ActivityIndicator } from 'react-native';
import { AppText as Text } from './AppText';
import { Trash2, type LucideIcon } from 'lucide-react-native';
import { AnimatedPressable } from '../AnimatedPressable';
import { DANGER } from '../../lib/colors';

// One destructive-action affordance instead of the four forked variants
// found across Loan/Account/Budget/Txn detail screens (icon+text link,
// icon-only button, plain text link, all styled slightly differently).
export function DangerAction({
  label,
  onPress,
  busy,
  icon: Icon = Trash2,
  disabled,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  icon?: LucideIcon;
  disabled?: boolean;
}) {
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled || busy}
      className="flex-row items-center justify-center gap-1.5 py-2 active:opacity-70 disabled:opacity-40"
    >
      {busy ? (
        <ActivityIndicator color={DANGER} size="small" />
      ) : (
        <>
          <Icon size={14} strokeWidth={1.75} color={DANGER} />
          <Text className="text-[13px] font-medium text-red-600/90 dark:text-red-400/90">
            {label}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}
