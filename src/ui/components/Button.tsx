import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radii, spacing, typography, type ThemeColors } from '../theme';
import { useThemeColors, useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';

const RAISED_EDGE = 4;
const SECONDARY_EDGE = 3;

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  readonly disabled?: boolean;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly leadingIcon?: ReactNode;
  readonly trailingIcon?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const createVariantStyles = (c: ThemeColors) => StyleSheet.create({
  // Primary buttons are raised tiles like the logo pieces: a light top line,
  // a darker "thickness" edge below. Pressing sinks the face into the edge.
  primary: {
    backgroundColor: c.primary,
    borderColor: c.primary,
    borderTopColor: c.primaryHighlight,
    borderBottomColor: c.primaryEdge,
    borderBottomWidth: RAISED_EDGE,
  },
  primaryPressed: {
    backgroundColor: c.primaryPressed,
    borderColor: c.primaryPressed,
    borderBottomColor: c.primaryEdge,
    borderBottomWidth: 1,
    transform: [{ translateY: RAISED_EDGE - 1 }],
  },
  secondary: {
    backgroundColor: c.surface,
    borderColor: c.borderSubtle,
    borderTopColor: c.borderStrong,
    borderBottomColor: c.surfaceEdge,
    borderBottomWidth: SECONDARY_EDGE,
  },
  secondaryPressed: {
    backgroundColor: c.surfaceRaised,
    borderColor: c.borderStrong,
    borderBottomColor: c.surfaceEdge,
    borderBottomWidth: 1,
    transform: [{ translateY: SECONDARY_EDGE - 1 }],
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  ghostPressed: {
    backgroundColor: c.surface,
    borderColor: c.surface,
  },
  destructive: {
    backgroundColor: c.surface,
    borderColor: c.error,
  },
  destructivePressed: {
    backgroundColor: c.errorFill,
    borderColor: c.error,
  },
});

function pressedStyleFor(
  variant: ButtonVariant,
  variantStyles: ReturnType<typeof createVariantStyles>,
): StyleProp<ViewStyle> {
  switch (variant) {
    case 'primary':
      return variantStyles.primaryPressed;
    case 'secondary':
      return variantStyles.secondaryPressed;
    case 'ghost':
      return variantStyles.ghostPressed;
    case 'destructive':
      return variantStyles.destructivePressed;
  }
}

function textColorFor(variant: ButtonVariant, disabled: boolean, colors: ThemeColors): string {
  if (disabled) {
    return colors.textTertiary;
  }
  if (variant === 'destructive') {
    return colors.error;
  }
  return variant === 'primary' ? colors.textOnAccent : colors.text;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  leadingIcon,
  trailingIcon,
  style,
  testID,
}: ButtonProps) {
  const styles = useThemedStyles(createStyles);
  const variantStyles = useThemedStyles(createVariantStyles);
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        variantStyles[variant],
        pressed && !disabled ? pressedStyleFor(variant, variantStyles) : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {leadingIcon !== undefined ? leadingIcon : null}
      <Text style={[styles.label, { color: textColorFor(variant, disabled, colors) }]}>{label}</Text>
      {trailingIcon !== undefined ? trailingIcon : null}
    </Pressable>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  base: {
    minHeight: scaled(52),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  disabled: {
    backgroundColor: c.surfaceSunken,
    borderColor: c.borderSubtle,
    borderTopColor: c.borderSubtle,
    borderBottomColor: c.borderSubtle,
  },
  label: {
    ...typography.button,
    textAlign: 'center',
  },
});
