import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleAlert, CircleCheck } from 'lucide-react-native';
import { AppText as Text } from './AppText';
import { useIsDark } from './Kit';
import { fill, negative, separator, surface, tint } from '../../lib/colors';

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
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 200,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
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
      className="absolute inset-x-4 items-center"
      style={{
        bottom: insets.bottom + 16,
        opacity: anim,
        transform: [
          {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [8, 0],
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
        className="max-w-full flex-row items-center gap-2 rounded-xl py-3 pl-4 pr-4"
        style={{
          backgroundColor: isDark ? fill(isDark) : surface(isDark),
          borderWidth: isDark ? 0.5 : 0,
          borderColor: separator(isDark),
          shadowColor: '#000',
          shadowOpacity: isDark ? 0 : 0.06,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: isDark ? 0 : 4,
        }}
      >
        <Icon size={20} color={accent} strokeWidth={1.75} />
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
