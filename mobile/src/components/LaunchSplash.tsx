import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { AppText as Text } from './ui/AppText';
import { AppIcon } from './AppLoading';

/** Picks up where the native splash (same icon, same background) leaves off,
 *  then fades away to reveal the app underneath. */
export function LaunchSplash({ onDone }: { onDone: () => void }) {
  const icon = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.spring(icon, { toValue: 1, damping: 14, stiffness: 180, useNativeDriver: true }),
      Animated.timing(word, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.delay(450),
      Animated.timing(out, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(onDone);
  }, [icon, word, out, onDone]);

  return (
    <Animated.View
      pointerEvents="none"
      className="items-center justify-center bg-grouped dark:bg-grouped-dark"
      style={[StyleSheet.absoluteFill, { opacity: out }]}
    >
      <Animated.View
        style={{
          transform: [{ scale: icon.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
        }}
      >
        <AppIcon size={96} />
      </Animated.View>
      <Animated.View
        style={{
          opacity: word,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
        }}
      >
        <Text className="mt-4 text-[28px] font-bold text-label dark:text-label-dark" style={{ letterSpacing: -0.4 }}>
          Khata
        </Text>
      </Animated.View>
    </Animated.View>
  );
}
