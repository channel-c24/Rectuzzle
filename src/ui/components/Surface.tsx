import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radii, shadows, spacing, type ThemeColors } from '../theme';
import { useThemeColors, useThemedStyles } from '../ThemeProvider';

export interface SurfaceProps {
  readonly children: ReactNode;
  /** Inner padding. Defaults to the `lg` spacing token (16). */
  readonly padding?: number;
  /** Corner radius. Defaults to the `xl` radius token. */
  readonly radius?: number;
  /** Applies the shared card elevation preset. */
  readonly elevated?: boolean;
  /**
   * Turns the surface into a pressable card. When omitted, the surface is a
   * plain container with no accessibility role.
   */
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly pressedStyle?: StyleProp<ViewStyle>;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export function Surface({
  children,
  padding = spacing.lg,
  radius = radii.xl,
  elevated = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  pressedStyle,
  style,
  testID,
}: SurfaceProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const baseStyle: StyleProp<ViewStyle> = [
    styles.surface,
    { padding, borderRadius: radius },
    elevated ? [shadows.card, { shadowColor: colors.shadow }] : null,
  ];

  if (onPress === undefined) {
    return (
      <View style={[baseStyle, style]} testID={testID}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        baseStyle,
        pressed && !disabled ? (pressedStyle ?? styles.pressed) : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  surface: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    // A slightly lighter top edge reads as light catching a lacquered panel.
    borderTopColor: c.borderStrong,
  },
  pressed: {
    backgroundColor: c.surfaceRaised,
    borderColor: c.borderStrong,
  },
  disabled: {
    backgroundColor: c.surfaceSunken,
    borderColor: c.borderSubtle,
  },
});
