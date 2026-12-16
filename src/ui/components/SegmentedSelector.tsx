import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii, spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';

export interface SegmentedOption<T> {
  readonly value: T;
  readonly label: string;
  readonly testID: string;
}

export interface SegmentedSelectorProps<T> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly accessibilityLabel: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

/**
 * Compact segmented radio control. Options flex to share the available width,
 * so longer Turkish labels never need a fixed pill width.
 */
export function SegmentedSelector<T>({
  options,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: SegmentedSelectorProps<T>) {
  const styles = useThemedStyles(createStyles);

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="radiogroup"
      style={styles.row}
      testID={testID}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.testID}
            accessibilityLabel={option.label}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.option,
              checked ? styles.optionChecked : styles.optionUnchecked,
              pressed && !disabled ? styles.optionPressed : null,
              disabled ? styles.optionDisabled : null,
            ]}
            testID={option.testID}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[
                styles.optionLabel,
                checked ? styles.optionLabelChecked : styles.optionLabelUnchecked,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  option: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: scaled(34),
    minWidth: scaled(56),
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionChecked: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  optionUnchecked: {
    backgroundColor: c.surfaceSunken,
    borderColor: c.borderSubtle,
    borderTopColor: c.wellShade,
  },
  optionPressed: {
    backgroundColor: c.surfaceRaised,
    borderColor: c.borderStrong,
  },
  optionDisabled: {
    opacity: 0.5,
  },
  optionLabel: {
    ...typography.label,
    textAlign: 'center',
  },
  optionLabelChecked: {
    color: c.textOnAccent,
  },
  optionLabelUnchecked: {
    color: c.textSecondary,
  },
});
