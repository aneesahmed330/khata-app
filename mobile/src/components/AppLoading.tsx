import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { useAccent } from '../lib/accent';

export function AppIcon({ size = 88 }: { size?: number }) {
  const { color } = useAccent();
  return (
    <Svg width={size} height={size} viewBox="0 0 180 180">
      <Rect width={180} height={180} rx={40} fill={color} />
      <Rect x={44} y={38} width={7} height={104} rx={3.5} fill="#fff" />
      <Rect
        x={57}
        y={38}
        width={3}
        height={104}
        rx={1.5}
        fill="#fff"
        opacity={0.55}
      />
      <Rect x={74} y={58} width={64} height={11} rx={5.5} fill="#fff" />
      <Rect
        x={74}
        y={85}
        width={46}
        height={11}
        rx={5.5}
        fill="#fff"
        opacity={0.75}
      />
      <Rect
        x={74}
        y={112}
        width={28}
        height={11}
        rx={5.5}
        fill="#fff"
        opacity={0.5}
      />
      <Circle cx={120} cy={117.5} r={9} fill="#FFC53D" />
    </Svg>
  );
}

export function AppLoading() {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View className="flex-1 items-center justify-center bg-grouped dark:bg-grouped-dark">
      <Animated.View
        style={{
          opacity: pulse.interpolate({
            inputRange: [0, 1],
            outputRange: [0.7, 1],
          }),
          transform: [
            {
              scale: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.94, 1],
              }),
            },
          ],
        }}
      >
        <AppIcon size={88} />
      </Animated.View>
    </View>
  );
}
