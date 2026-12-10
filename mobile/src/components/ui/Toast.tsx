import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { CircleAlert, CircleCheck } from 'lucide-react-native';
import { AppText as Text } from './AppText';
import { useIsDark } from './Kit';
import { negative, tint } from '../../lib/colors';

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
  const isDark = useIsDark();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 14,
      bounciness: 7,
    }).start();

    const timer = setTimeout(
      () => {
        Animated.timing(anim, {
          toValue: 0,
          duration: 180,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }).start(() => onHide());
      },
      toast.tone === 'error' ? 3200 : 2200,
    );

    return () => clearTimeout(timer);
  }, [toast, anim, onHide]);

  if (!toast) return null;

  const isError = toast.tone === 'error';
  const accent = isError ? negative(isDark) : tint(isDark);
  const Icon = isError ? CircleAlert : CircleCheck;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      className="absolute inset-x-4 bottom-4 items-center"
      style={{
        opacity: anim,
        transform: [
          {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [24, 0],
            }),
          },
          {
            scale: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [0.96, 1],
            }),
          },
        ],
      }}
    >
      <View
        className="max-w-full flex-row items-center gap-2.5 rounded-2xl py-3 pl-3.5 pr-4"
        style={{
          backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
          borderWidth: isDark ? 0.5 : 0,
          borderColor: '#3A3A3C',
          shadowColor: '#000',
          shadowOpacity: isDark ? 0.5 : 0.14,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        <Icon size={22} color={accent} strokeWidth={2.2} />
        <Text
          className="shrink text-[15px] font-medium text-label dark:text-label-dark"
          numberOfLines={3}
        >
          {toast.message}
        </Text>
      </View>
    </Animated.View>
  );
}
