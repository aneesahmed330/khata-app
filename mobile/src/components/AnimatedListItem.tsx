import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

// The app's only animation idiom (HomeScreen/InsightsCharts' entrance reveal)
// never reached the lists people scroll through most — History, Loans,
// Investments, Budgets all popped in fully rendered. Wrap a FlatList/
// SectionList renderItem's return value in this to give rows the same
// fade+rise treatment, staggered by index so a page of rows arrives as one
// wave instead of all at once.
export function AnimatedListItem({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: 1,
      duration: 320,
      delay: Math.min(index, 5) * 40,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
    // Runs once per mount — re-animating on every re-render (e.g. a refresh)
    // would make the list flicker instead of just updating in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={{
        opacity: reveal,
        transform: [
          {
            translateY: reveal.interpolate({
              inputRange: [0, 1],
              outputRange: [8, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}
