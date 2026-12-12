import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { Surface } from './Surface';
import { scaled } from '../tabletScale';

export interface SettingRowProps {
  readonly label: string;
  readonly description?: string;
  readonly control: ReactNode;
  readonly testID?: string;
  readonly onPress?: () => void;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
}

/**
 * Settings row. The control keeps its own accessibility role and label; the row
 * supplies the Twilight surface and the two-line copy. Supplying `onPress` makes
 * the whole row an actionable surface, used by external-link entries.
 */
export function SettingRow({
  label,
  description,
  control,
  testID,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: SettingRowProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Surface
      padding={spacing.lg}
      style={styles.row}
      testID={testID}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
    >
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        {description === undefined ? null : (
          <Text style={styles.description}>{description}</Text>
        )}
      </View>
      <View style={styles.control}>{control}</View>
    </Surface>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    minHeight: scaled(64),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  copy: {
    flex: 1,
    gap: scaled(2),
  },
  label: {
    ...typography.body,
    color: c.text,
    fontWeight: '700',
  },
  description: {
    ...typography.caption,
    color: c.textTertiary,
  },
  control: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
