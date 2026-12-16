import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../../i18n';
import { spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';
import { Button } from './Button';

export interface UndoRedoControlsProps {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  /** Prefix for the two buttons' test ids, e.g. `classic` → `classic-undo-button`. */
  readonly testIDPrefix: string;
}

/** Shared Classic/Endless undo and redo buttons shown under the board. */
export function UndoRedoControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  testIDPrefix,
}: UndoRedoControlsProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();

  return (
    <View style={styles.row} testID={`${testIDPrefix}-undo-redo`}>
      <Button
        label={t('game.undo')}
        onPress={onUndo}
        disabled={!canUndo}
        variant="secondary"
        accessibilityLabel={t('game.undoA11y')}
        leadingIcon={<Text style={[styles.icon, !canUndo && styles.iconDisabled]}>↶</Text>}
        style={styles.button}
        testID={`${testIDPrefix}-undo-button`}
      />
      <Button
        label={t('game.redo')}
        onPress={onRedo}
        disabled={!canRedo}
        variant="secondary"
        accessibilityLabel={t('game.redoA11y')}
        trailingIcon={<Text style={[styles.icon, !canRedo && styles.iconDisabled]}>↷</Text>}
        style={styles.button}
        testID={`${testIDPrefix}-redo-button`}
      />
    </View>
  );
}

/** Vertical room the controls take, including the gap above them. */
export const UNDO_REDO_CHROME_HEIGHT = scaled(52);

const createStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
  },
  button: {
    minHeight: scaled(40),
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  icon: {
    ...typography.heading,
    color: c.text,
    fontSize: scaled(18),
    lineHeight: scaled(22),
  },
  iconDisabled: {
    color: c.textTertiary,
  },
});
