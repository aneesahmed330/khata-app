import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing } from 'react-native';
import { AppText as Text } from './ui/AppText';
import { useAccent } from '../lib/accent';

const BG = '#09090b';

function Dot({ delay, color }: { delay: number; color: string }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 420,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(840 - delay),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, pulse]);

  return (
    <Animated.View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: color,
        opacity: pulse.interpolate({
          inputRange: [0, 1],
          outputRange: [0.25, 1],
        }),
        transform: [
          {
            scale: pulse.interpolate({
              inputRange: [0, 1],
              outputRange: [0.8, 1.15],
            }),
          },
        ],
      }}
    />
  );
}

/** Same background/mark the native splash (android/.../drawable/splash_background.xml)
 *  shows before the JS bundle paints a single frame — this is what takes over
 *  the instant it can, so the transition from cold-start splash into the app
 *  reads as one continuous screen instead of a flash-then-swap. */
export function AppLoading() {
  const { color } = useAccent();
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ backgroundColor: BG }}
    >
      <Text className="text-3xl font-extrabold tracking-tight text-white">
        Khata
      </Text>
      <View className="mt-6 flex-row gap-1.5">
        <Dot delay={0} color={color} />
        <Dot delay={140} color={color} />
        <Dot delay={280} color={color} />
      </View>
    </View>
  );
}
