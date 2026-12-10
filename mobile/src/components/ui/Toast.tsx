import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { AppText as Text } from './AppText';

export interface ToastState {
  message: string;
  tone?: 'default' | 'error';
}

/** A single bottom-anchored toast — mount once per screen, drive it from a
 *  `useState<ToastState | null>`. Auto-dismisses; no queueing, since every
 *  caller so far only ever shows one message at a time. */
export function Toast({
  toast,
  onHide,
}: {
  toast: ToastState | null;
  onHide: () => void;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    if (!toast) return;
    opacity.setValue(0);
    translateY.setValue(12);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => onHide());
    }, 2200);

    return () => clearTimeout(timer);
  }, [toast, opacity, translateY, onHide]);

  if (!toast) return null;

  const isError = toast.tone === 'error';

  return (
    <Animated.View
      pointerEvents="none"
      className={`absolute inset-x-6 bottom-6 rounded-xl px-4 py-3 ${
        isError
          ? 'bg-negative dark:bg-negative-dark'
          : 'bg-label dark:bg-label-dark'
      }`}
      style={{ opacity, transform: [{ translateY }] }}
    >
      <Text
        className={`text-center text-[15px] font-medium ${
          isError ? 'text-white' : 'text-white dark:text-surface-dark'
        }`}
      >
        {toast.message}
      </Text>
    </Animated.View>
  );
}
