import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radii, shadows, spacing, type ThemeColors } from '../theme';
import { scaled } from '../tabletScale';
import { useThemeColors, useThemedStyles } from '../ThemeProvider';
import { useReducedMotion } from '../useReducedMotion';
import { Surface } from './Surface';

export const SHEET_RISE_MS = 280;
const SHEET_RISE_DISTANCE = 80;

interface BottomSheetProps {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly backdropTestID?: string;
  readonly testID?: string;
}

/**
 * Card that rises from the bottom of the screen over a dimmed backdrop. Used
 * by the level-complete and puzzle-complete moments. Reduce Motion shows it in
 * place at once.
 */
export function BottomSheet({ children, style, backdropTestID, testID }: BottomSheetProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const rise = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      rise.setValue(1);
      return;
    }
    const animation = Animated.timing(rise, {
      toValue: 1,
      duration: SHEET_RISE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [reduceMotion, rise]);

  const translateY = rise.interpolate({
    inputRange: [0, 1],
    outputRange: [SHEET_RISE_DISTANCE, 0],
  });

  return (
    <View style={styles.backdrop} testID={backdropTestID}>
      <Animated.View style={[styles.slot, { opacity: rise, transform: [{ translateY }] }]}>
        <Surface
          padding={spacing.xxl}
          radius={radii.sheet}
          style={[styles.sheet, shadows.modal, { shadowColor: colors.shadow }, style]}
          testID={testID}
        >
          <View style={styles.grabber} />
          {children}
        </Surface>
      </Animated.View>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: c.modalBackdrop,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  slot: {
    width: '100%',
    maxWidth: scaled(560),
  },
  sheet: {
    width: '100%',
    backgroundColor: c.surfaceRaised,
    borderBottomWidth: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    // The app has no safe-area library; leave room for the home indicator.
    paddingBottom: spacing.xxxl + spacing.lg,
  },
  grabber: {
    alignSelf: 'center',
    width: scaled(40),
    height: 5,
    borderRadius: 3,
    marginTop: -spacing.sm,
    marginBottom: spacing.xs,
    backgroundColor: c.borderStrong,
  },
});
