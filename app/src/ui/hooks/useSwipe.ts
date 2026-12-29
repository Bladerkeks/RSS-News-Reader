import { useMemo, useRef } from 'react';
import { Animated, PanResponder, useWindowDimensions } from 'react-native';

export type SwipeDirection = 'left' | 'right';

const COMMIT_FRACTION = 0.3;
const COMMIT_VELOCITY = 0.8;
const CLAIM_DISTANCE = 12;

/**
 * Horizontales Wischen einer Kachel. Senkrechtes Scrollen bleibt der Liste überlassen:
 * die Geste wird erst übernommen, wenn sie deutlich waagerecht ist.
 */
export function useSwipe(
  allowed: readonly SwipeDirection[],
  onSwipe: (direction: SwipeDirection) => void,
) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const latest = useRef({ allowed, onSwipe, width });
  latest.current = { allowed, onSwipe, width };

  const panResponder = useMemo(() => {
    const clamp = (dx: number) => {
      const { allowed: directions } = latest.current;
      if (dx > 0 && !directions.includes('right')) return 0;
      if (dx < 0 && !directions.includes('left')) return 0;
      return dx;
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, { dx, dy }) =>
        Math.abs(dx) > CLAIM_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.8 && clamp(dx) !== 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_event, { dx }) => x.setValue(clamp(dx)),
      onPanResponderRelease: (_event, { dx, vx }) => {
        const distance = clamp(dx);
        const { width: screen, onSwipe: commit } = latest.current;
        const isCommitted =
          Math.abs(distance) > screen * COMMIT_FRACTION ||
          (Math.abs(distance) > 40 &&
            Math.abs(vx) > COMMIT_VELOCITY &&
            Math.sign(vx) === Math.sign(distance));
        if (!isCommitted) {
          Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
          return;
        }
        Animated.timing(x, {
          toValue: Math.sign(distance) * screen,
          duration: 160,
          useNativeDriver: true,
        }).start(() => commit(distance > 0 ? 'right' : 'left'));
      },
      onPanResponderTerminate: () =>
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    });
  }, [x]);

  return { x, handlers: panResponder.panHandlers };
}
