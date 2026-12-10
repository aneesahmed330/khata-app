import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { BRAND } from '../lib/colors';

export function AppIcon({ size = 88 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 180 180">
      <Rect width={180} height={180} rx={40} fill={BRAND} />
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
  return (
    <View className="flex-1 items-center justify-center bg-grouped dark:bg-grouped-dark">
      <AppIcon size={88} />
    </View>
  );
}
