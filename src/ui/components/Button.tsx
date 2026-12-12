import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radii, spacing, twilightColors, typography } from '../theme';
import { scaled } from '../tabletScale';
import { useTapHandler } from '../uiSounds';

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

const variantStyles = StyleSheet.create({
  primary: {
    backgroundColor: twilightColors.primary,
    borderColor: twilightColors.primary,
  },
  primaryPressed: {
    backgroundColor: twilightColors.primaryPressed,
    borderColor: twilightColors.primaryPressed,
  },
  secondary: {
    backgroundColor: twilightColors.surface,
    borderColor: twilightColors.borderSubtle,
  },
  secondaryPressed: {
    backgroundColor: twilightColors.surfaceRaised,
    borderColor: twilightColors.borderStrong,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  ghostPressed: {
    backgroundColor: twilightColors.surface,
    borderColor: twilightColors.surface,
  },
  destructive: {
    backgroundColor: twilightColors.surface,
    borderColor: twilightColors.error,
  },
  destructivePressed: {
    backgroundColor: twilightColors.errorFill,
    borderColor: twilightColors.error,
  },
});

function pressedStyleFor(variant: ButtonVariant): StyleProp<ViewStyle> {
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

function textColorFor(variant: ButtonVariant, disabled: boolean): string {
  if (disabled) {
    return twilightColors.textTertiary;
  }
  if (variant === 'destructive') {
    return twilightColors.error;
  }
  return variant === 'primary' ? twilightColors.textOnAccent : twilightColors.text;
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
  const handlePress = useTapHandler(onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={handlePress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        variantStyles[variant],
        pressed && !disabled ? pressedStyleFor(variant) : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {leadingIcon !== undefined ? leadingIcon : null}
      <Text style={[styles.label, { color: textColorFor(variant, disabled) }]}>{label}</Text>
      {trailingIcon !== undefined ? trailingIcon : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: scaled(48),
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
    backgroundColor: twilightColors.surfaceSunken,
    borderColor: twilightColors.borderSubtle,
  },
  label: {
    ...typography.button,
    textAlign: 'center',
  },
});
