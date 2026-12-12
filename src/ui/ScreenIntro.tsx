import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
import { useReducedMotion } from './useReducedMotion';

const DEFAULT_INTRO_DURATION_MS = 220;
const DEFAULT_START_SCALE = 0.98;

interface ScreenIntroProps {
  readonly children: ReactNode;
  /** Total fade duration in milliseconds. Defaults to 220 ms. */
  readonly durationMs?: number;
  /**
   * Scale at the start of the entrance. Defaults to 0.98. Pass `1` to skip the
   * transform entirely, for screens that get their motion from a group stagger.
   */
  readonly initialScale?: number;
}

/**
 * Purely visual entry transition. It renders its children immediately, so
 * mounting, timers and layout are unaffected; only opacity and scale animate.
 */
export function ScreenIntro({
  children,
  durationMs = DEFAULT_INTRO_DURATION_MS,
  initialScale = DEFAULT_START_SCALE,
}: ScreenIntroProps) {
  const styles = useThemedStyles(createStyles);
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }

    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();

    return () => animation.stop();
  }, [durationMs, progress, reduceMotion]);

  const scale =
    initialScale === 1
      ? null
      : progress.interpolate({
          inputRange: [0, 1],
          outputRange: [initialScale, 1],
        });

  return (
    <View style={styles.root}>
      <Animated.View
        style={[
          styles.content,
          { opacity: progress },
          scale === null ? null : { transform: [{ scale }] },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  content: {
    flex: 1,
  },
});
