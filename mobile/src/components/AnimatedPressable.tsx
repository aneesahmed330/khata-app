import React, { useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { cssInterop } from 'nativewind';

const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable);
cssInterop(AnimatedPressableBase, { className: 'style' });

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
};

/** Drop-in replacement for Pressable — same props (including className), adds
 *  a small press-down scale so taps feel responsive. Animates the Pressable
 *  itself rather than wrapping it in an extra View — a wrapper strips
 *  layout classes like flex-1/w-full off the element the parent actually
 *  sizes, shrinking buttons that were meant to fill their row. */
export function AnimatedPressable({
  style,
  onPressIn,
  onPressOut,
  ...props
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) =>
    Animated.timing(scale, {
      toValue,
      duration: 120,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();

  return (
    <AnimatedPressableBase
      {...props}
      style={[{ transform: [{ scale }] }, style]}
      onPressIn={(e: any) => {
        animateTo(0.98);
        onPressIn?.(e);
      }}
      onPressOut={(e: any) => {
        animateTo(1);
        onPressOut?.(e);
      }}
    />
  );
}
