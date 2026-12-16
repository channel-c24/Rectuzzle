import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { scaled } from '../tabletScale';
import { useThemeColors } from '../ThemeProvider';

/**
 * Small video-ad emblem (a play triangle) that marks a button as ad-supported
 * without any wording. Screen readers get the button's own label (for example
 * "Continue by watching an ad") instead.
 *
 * The triangle is drawn with borders rather than a "▶" character, so iOS can
 * never swap it for the colorful emoji version.
 */
export function AdBadge({
  testID,
  loading = false,
  onAccent = false,
}: {
  readonly testID?: string;
  /** Shows a small spinner in the same slot while the ad loads, so the button keeps its size. */
  readonly loading?: boolean;
  /** Set on an orange (primary) button: the triangle turns dark to stay visible. */
  readonly onAccent?: boolean;
}) {
  const colors = useThemeColors();
  const color = onAccent ? colors.textOnAccent : colors.primary;
  return (
    <View
      style={styles.adBadge}
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={color}
          style={styles.spinner}
          testID={testID ? `${testID}-loading` : undefined}
        />
      ) : (
        <View style={[styles.triangle, { borderLeftColor: color }]} testID={testID ? `${testID}-icon` : undefined} />
      )}
    </View>
  );
}

const TRIANGLE_HEIGHT = scaled(14);

const styles = StyleSheet.create({
  adBadge: {
    width: scaled(20),
    height: scaled(20),
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: {
    transform: [{ scale: 0.7 }],
  },
  triangle: {
    width: 0,
    height: 0,
    marginLeft: scaled(2),
    borderLeftWidth: scaled(12),
    borderTopWidth: TRIANGLE_HEIGHT / 2,
    borderBottomWidth: TRIANGLE_HEIGHT / 2,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRadius: scaled(1),
  },
});
