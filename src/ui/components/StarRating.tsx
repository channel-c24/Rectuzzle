import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../../i18n';
import type { StarRating as StarRatingValue } from '../../state/starRating';
import { type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';

export interface StarRatingProps {
  readonly stars: StarRatingValue | null;
  readonly size?: number;
  readonly testID?: string;
}

const STAR_SLOTS = [1, 2, 3] as const;

/**
 * Static 1-3 star display. A `null` rating renders nothing so callers can hide
 * the indicator instead of showing a fabricated rating.
 */
export function StarRating({ stars, size = scaled(18), testID }: StarRatingProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();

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
      {STAR_SLOTS.map((slot) => {
        const filled = slot <= stars;
        return (
          <Text
            key={slot}
            style={[
              styles.star,
              { fontSize: size, lineHeight: size + 4 },
              filled ? styles.filledStar : styles.emptyStar,
            ]}
          >
            {filled ? '★' : '☆'}
          </Text>
        );
      })}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  star: {
    marginHorizontal: 1,
  },
  // Flat gold with a thin darker rim below, like a stamped coin.
  filledStar: {
    color: c.gold,
    textShadowColor: c.goldEdge,
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 0,
  },
  emptyStar: {
    color: c.starEmpty,
  },
});
