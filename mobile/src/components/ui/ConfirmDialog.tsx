import React, { useEffect, useRef } from 'react';
import { Modal, View, Animated, Easing, Pressable } from 'react-native';
import { AppText as Text } from './AppText';
import { AnimatedPressable } from '../AnimatedPressable';
import { negative, tint } from '../../lib/colors';
import { useIsDark } from './Kit';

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
  const isDark = useIsDark();
  const t = tint(isDark);
  const scale = useRef(new Animated.Value(0.96)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.96);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 200,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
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
      <Pressable
        onPress={onCancel}
        className="flex-1 items-center justify-center bg-black/40 px-10"
      >
        {/* Nested Pressable claims the touch so card taps don't dismiss. */}
        <Pressable onPress={() => {}} className="w-full max-w-[300px]">
          <Animated.View
            style={{ opacity, transform: [{ scale }] }}
            className="w-full overflow-hidden rounded-[14px] bg-surface dark:bg-surface-dark"
          >
            <View className="items-center px-4 pb-4 pt-5">
              <Text className="text-center text-[17px] font-semibold text-label dark:text-label-dark">
                {title}
              </Text>
              {message ? (
                <Text className="mt-1 text-center text-[13px] leading-[18px] text-secondary dark:text-secondary-dark">
                  {message}
                </Text>
              ) : null}
            </View>
            <View
              className="flex-row border-t border-separator dark:border-separator-dark"
              style={{ borderTopWidth: 0.5 }}
            >
              <AnimatedPressable
                onPress={onCancel}
                className="h-11 flex-1 items-center justify-center active:bg-fill dark:active:bg-fill-dark"
              >
                <Text className="text-[17px]" style={{ color: t }}>
                  {cancelLabel}
                </Text>
              </AnimatedPressable>
              <View
                className="bg-separator dark:bg-separator-dark"
                style={{ width: 0.5 }}
              />
              <AnimatedPressable
                onPress={onConfirm}
                className="h-11 flex-1 items-center justify-center active:bg-fill dark:active:bg-fill-dark"
              >
                <Text
                  className="text-[17px] font-semibold"
                  style={{ color: destructive ? negative(isDark) : t }}
                >
                  {confirmLabel}
                </Text>
              </AnimatedPressable>
            </View>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
