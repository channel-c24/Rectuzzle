import { Children, useEffect, useMemo, type ReactNode } from 'react';
import { Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from './useReducedMotion';

export interface StaggerGroupProps {
  readonly children: ReactNode;
  /** Delay added per child, before the group cap is applied. */
  readonly staggerMs: number;
  /** Fade duration for each child. */
  readonly durationMs: number;
  /** Hard cap on the delay so large grids stay quick. */
  readonly maxDelayMs: number;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Delay for one child in a staggered group. The index is clamped defensively
 * and the total delay is capped so a future larger grid cannot produce a long
 * entrance.
 */
export function staggerDelayMs(index: number, staggerMs: number, maxDelayMs: number): number {
  const safeIndex = Math.max(0, Math.floor(Number.isFinite(index) ? index : 0));
  const safeStagger = Math.max(0, staggerMs);
  const safeMax = Math.max(0, maxDelayMs);
  return Math.min(safeIndex * safeStagger, safeMax);
}

export function shouldAnimateStagger(reduceMotion: boolean): boolean {
  return !reduceMotion;
}

export interface StaggerFadeOptions {
  readonly durationMs: number;
  readonly staggerMs: number;
  readonly maxDelayMs: number;
  readonly useNativeDriver: boolean;
}

/**
 * Starts one opacity animation per value and returns the matching cleanup.
 * Exposed so unmount cleanup can be covered without a component test renderer.
 */
export function startStaggeredFades(
  values: readonly Animated.Value[],
  options: StaggerFadeOptions,
): () => void {
  const animations = values.map((value, index) =>
    Animated.timing(value, {
      toValue: 1,
      duration: options.durationMs,
      delay: staggerDelayMs(index, options.staggerMs, options.maxDelayMs),
      easing: Easing.out(Easing.quad),
      useNativeDriver: options.useNativeDriver,
    }),
  );

  for (const animation of animations) {
    animation.start();
  }

  return () => {
    for (const animation of animations) {
      animation.stop();
    }
  };
}

/**
 * Fades its children in sequence using opacity only. Children are mounted
 * immediately and remain touchable throughout the animation. Reduced Motion
 * renders the final state without starting a timer.
 */
export function StaggerGroup({
  children,
  staggerMs,
  durationMs,
  maxDelayMs,
  style,
}: StaggerGroupProps) {
  const reduceMotion = useReducedMotion();
  const items = useMemo(() => Children.toArray(children), [children]);
  const progressValues = useMemo(
    () => items.map(() => new Animated.Value(0)),
    // The number of animated values only needs to change when the group size changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length],
  );

  useEffect(() => {
    if (!shouldAnimateStagger(reduceMotion)) {
      for (const value of progressValues) {
        value.setValue(1);
      }
      return;
    }

    for (const value of progressValues) {
      value.setValue(0);
    }

    return startStaggeredFades(progressValues, {
      durationMs,
      staggerMs,
      maxDelayMs,
      useNativeDriver: Platform.OS !== 'web',
    });
  }, [durationMs, maxDelayMs, progressValues, reduceMotion, staggerMs]);

  return (
    <View style={style}>
      {items.map((child, index) => (
        <Animated.View key={index} style={{ opacity: progressValues[index] }}>
          {child}
        </Animated.View>
      ))}
    </View>
  );
}
