import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { radii, spacing, twilightColors, typography } from '../theme';
import { scaled } from '../tabletScale';

export type BadgeVariant = 'neutral' | 'primary' | 'success';

export interface BadgeProps {
  readonly label: string;
  readonly variant?: BadgeVariant;
  readonly icon?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const variantStyles = StyleSheet.create({
  neutral: {
    backgroundColor: twilightColors.surfaceRaised,
    borderColor: twilightColors.borderSubtle,
  },
  primary: {
    backgroundColor: twilightColors.primary,
    borderColor: twilightColors.primary,
  },
  success: {
    backgroundColor: twilightColors.success,
    borderColor: twilightColors.success,
  },
});

function textColorFor(variant: BadgeVariant): string {
  return variant === 'neutral' ? twilightColors.textSecondary : twilightColors.textOnAccent;
}

export function Badge({ label, variant = 'neutral', icon, style, testID }: BadgeProps) {
  return (
    <View style={[styles.base, variantStyles[variant], style]} testID={testID}>
      {icon !== undefined ? icon : null}
      <Text style={[styles.label, { color: textColorFor(variant) }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  label: {
    ...typography.label,
    fontSize: scaled(11),
    lineHeight: scaled(14),
    letterSpacing: scaled(0.8),
    // Badges receive human-authored labels; keep their original casing.
    textTransform: 'none',
  },
});
