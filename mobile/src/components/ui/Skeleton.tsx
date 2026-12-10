import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing } from 'react-native';

// Replaces the bare centered ActivityIndicator every screen used for its
// loading state — the single most consistent gap the audit found. A pulsing
// gray block at least hints at the shape of what's coming, instead of a
// blank screen with a spinner floating in the middle of it.
function usePulse() {
  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.4,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return pulse;
}

export function Skeleton({
  width,
  height,
  radius = 8,
  className = '',
}: {
  width?: number | `${number}%`;
  height: number;
  radius?: number;
  className?: string;
}) {
  const pulse = usePulse();
  return (
    <Animated.View
      className={`bg-neutral-200 dark:bg-zinc-800 ${className}`}
      style={{
        width: width ?? '100%',
        height,
        borderRadius: radius,
        opacity: pulse,
      }}
    />
  );
}

/** A single list row's worth of shimmer — icon + two lines + trailing value,
 *  matching the shape of most rows in this app (accounts, transactions,
 *  loans, budgets). */
export function SkeletonRow() {
  return (
    <View className="flex-row items-center gap-3 px-6 py-3.5">
      <Skeleton width={36} height={36} radius={18} />
      <View className="min-w-0 flex-1 gap-2">
        <Skeleton width="60%" height={13} />
        <Skeleton width="35%" height={11} />
      </View>
      <Skeleton width={60} height={15} />
    </View>
  );
}

export function SkeletonList({ rows = 6 }: { rows?: number }) {
  return (
    <View>
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </View>
  );
}

/** A card-shaped shimmer — the KPI/summary block most detail screens open
 *  with. */
export function SkeletonCard({ height = 120 }: { height?: number }) {
  return (
    <View className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <Skeleton width="40%" height={12} className="mb-3" />
      <Skeleton width="55%" height={28} className="mb-2" />
      <Skeleton width="30%" height={12} />
      <View className="mt-4" style={{ height: height - 90 }} />
    </View>
  );
}
