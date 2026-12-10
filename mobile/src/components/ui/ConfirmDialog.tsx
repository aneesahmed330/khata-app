import React, { useEffect, useRef } from 'react';
import { Modal, View, Animated, Easing } from 'react-native';
import { AppText as Text } from './AppText';
import { AnimatedPressable } from '../AnimatedPressable';
import { useAccent } from '../../lib/accent';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for destructive actions like delete. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** In-house replacement for `Alert.alert` — the OS dialog can't be themed at
 *  all (wrong corners, wrong colors, ignores the app's own dark mode and
 *  accent), so anywhere a confirm needs to look like the rest of this app
 *  uses this instead. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { color } = useAccent();
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.92);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 20,
        bounciness: 6,
      }),
    ]).start();
  }, [visible, scale, opacity]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <AnimatedPressable
        onPress={onCancel}
        className="flex-1 items-center justify-center bg-black/50 px-8"
      >
        {/* A second, nested Pressable — tapping the card claims the touch
            responder itself, so it never bubbles up as a backdrop tap. */}
        <AnimatedPressable onPress={() => {}} className="w-full">
          <Animated.View
            style={{ opacity, transform: [{ scale }] }}
            className="w-full rounded-2xl bg-white p-5 dark:bg-zinc-900"
          >
            <Text className="text-lg font-semibold text-neutral-900 dark:text-neutral-50">
              {title}
            </Text>
            {message ? (
              <Text className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
                {message}
              </Text>
            ) : null}
            <View className="mt-5 flex-row gap-2.5">
              <AnimatedPressable
                onPress={onCancel}
                className="flex-1 items-center rounded-xl border border-neutral-200 py-3 active:opacity-80 dark:border-zinc-700"
              >
                <Text className="text-[15px] font-medium text-neutral-700 dark:text-neutral-300">
                  {cancelLabel}
                </Text>
              </AnimatedPressable>
              <AnimatedPressable
                onPress={onConfirm}
                className="flex-1 items-center rounded-xl py-3 active:opacity-80"
                style={{ backgroundColor: destructive ? '#dc2626' : color }}
              >
                <Text className="text-[15px] font-semibold text-white">
                  {confirmLabel}
                </Text>
              </AnimatedPressable>
            </View>
          </Animated.View>
        </AnimatedPressable>
      </AnimatedPressable>
    </Modal>
  );
}
