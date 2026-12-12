import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { radii, spacing, typography, type ThemeColors } from '../theme';
import { useThemeColors, useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';

export type BadgeVariant = 'neutral' | 'primary' | 'success';

export interface BadgeProps {
  readonly label: string;
  readonly variant?: BadgeVariant;
  readonly icon?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const createVariantStyles = (c: ThemeColors) => StyleSheet.create({
  neutral: {
    backgroundColor: c.surfaceRaised,
    borderColor: c.borderSubtle,
  },
  primary: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  success: {
    backgroundColor: c.success,
    borderColor: c.success,
  },
});

function textColorFor(variant: BadgeVariant, colors: ThemeColors): string {
  return variant === 'neutral' ? colors.textSecondary : colors.textOnAccent;
}

export function Badge({ label, variant = 'neutral', icon, style, testID }: BadgeProps) {
  const styles = useThemedStyles(createStyles);
  const variantStyles = useThemedStyles(createVariantStyles);
  const colors = useThemeColors();
  return (
    <View style={[styles.base, variantStyles[variant], style]} testID={testID}>
      {icon !== undefined ? icon : null}
      <Text style={[styles.label, { color: textColorFor(variant, colors) }]}>{label}</Text>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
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
