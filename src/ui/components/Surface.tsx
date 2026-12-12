import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radii, shadows, spacing, twilightColors } from '../theme';
import { useTapHandler } from '../uiSounds';

export interface SurfaceProps {
  readonly children: ReactNode;
  /** Inner padding. Defaults to the `lg` spacing token (16). */
  readonly padding?: number;
  /** Corner radius. Defaults to the `lg` radius token (16). */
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
  radius = radii.lg,
  elevated = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  pressedStyle,
  style,
  testID,
}: SurfaceProps) {
  const handlePress = useTapHandler(onPress);
  const baseStyle: StyleProp<ViewStyle> = [
    styles.surface,
    { padding, borderRadius: radius },
    elevated ? shadows.card : null,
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
      onPress={handlePress}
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

const styles = StyleSheet.create({
  surface: {
    backgroundColor: twilightColors.surface,
    borderWidth: 1,
    borderColor: twilightColors.borderSubtle,
  },
  pressed: {
    backgroundColor: twilightColors.surfaceRaised,
    borderColor: twilightColors.borderStrong,
  },
  disabled: {
    backgroundColor: twilightColors.surfaceSunken,
    borderColor: twilightColors.borderSubtle,
  },
});
