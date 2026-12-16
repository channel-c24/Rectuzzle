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
  // Soft tags: a thin tinted outline and colored words, no solid fill.
  primary: {
    backgroundColor: `${c.primary}14`,
    borderColor: `${c.primary}66`,
  },
  success: {
    backgroundColor: `${c.success}14`,
    borderColor: `${c.success}66`,
  },
});

function textColorFor(variant: BadgeVariant, colors: ThemeColors): string {
  switch (variant) {
    case 'neutral':
      return colors.textSecondary;
    case 'primary':
      return colors.primary;
    case 'success':
      return colors.success;
  }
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
    // Badges receive human-authored labels; keep their original casing.
    textTransform: 'none',
  },
});
