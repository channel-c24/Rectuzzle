import { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { useTranslation } from '../../i18n';
import type { StarRating as StarRatingValue } from '../../state/starRating';
import type { ThemeColors } from '../theme';
import { scaled } from '../tabletScale';
import { useThemedStyles } from '../ThemeProvider';
import { useReducedMotion } from '../useReducedMotion';

const SLOTS = [1, 2, 3] as const;
export const STAR_POP_MS = 260;
export const STAR_STAGGER_MS = 140;
const START_DELAY_MS = 180;

interface CelebrationStarsProps {
  readonly stars: StarRatingValue | null;
  readonly size?: number;
  readonly testID?: string;
}

/**
 * The level-complete stars: the middle one larger and raised, each earned star
 * landing in turn with a small overshoot. Unearned stars stay as faint
 * outlines. Reduce Motion shows the final state at once.
 */
export function CelebrationStars({ stars, size = scaled(42), testID }: CelebrationStarsProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const values = useMemo(
    () => SLOTS.map(() => new Animated.Value(reduceMotion ? 1 : 0)),
    [reduceMotion],
  );

  useEffect(() => {
    if (reduceMotion || stars === null) {
      values.forEach((value) => value.setValue(1));
      return;
    }
    const animation = Animated.sequence([
      Animated.delay(START_DELAY_MS),
      Animated.stagger(
        STAR_STAGGER_MS,
        values.map((value) =>
          Animated.timing(value, {
            toValue: 1,
            duration: STAR_POP_MS,
            easing: Easing.out(Easing.back(2.2)),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ),
      ),
    ]);
    animation.start();
    return () => {
      animation.stop();
    };
  }, [reduceMotion, stars, values]);

  if (stars === null) {
    return null;
  }

  return (
    <View
      style={styles.row}
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('common.stars', { stars })}
    >
      {SLOTS.map((slot, index) => {
        const filled = slot <= stars;
        const isMiddle = slot === 2;
        const starSize = isMiddle ? size * 1.28 : size;
        const value = values[index]!;
        const scale = filled
          ? value.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] })
          : 1;
        return (
          <Animated.Text
            key={slot}
            style={[
              styles.star,
              {
                fontSize: starSize,
                lineHeight: starSize * 1.15,
                marginTop: isMiddle ? 0 : starSize * 0.2,
                opacity: filled ? value : 1,
                transform: [{ scale }],
              },
              filled ? styles.filled : styles.empty,
            ]}
          >
            {filled ? '★' : '☆'}
          </Animated.Text>
        );
      })}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: scaled(6),
  },
  star: {
    textAlign: 'center',
  },
  filled: {
    color: c.gold,
    textShadowColor: c.goldEdge,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  empty: {
    color: c.starEmpty,
  },
});

