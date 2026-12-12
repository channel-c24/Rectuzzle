import { Modal, StyleSheet, Text, View } from 'react-native';

import { radii, shadows, spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { useReducedMotion } from '../useReducedMotion';
import { Button } from './Button';
import { Surface } from './Surface';
import { scaled } from '../tabletScale';

export interface ConfirmDialogProps {
  readonly visible: boolean;
  readonly title: string;
  readonly message: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly busyLabel?: string;
  readonly busy?: boolean;
  readonly destructive?: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
  readonly testID?: string;
  readonly cancelTestID?: string;
  readonly confirmTestID?: string;
}

/**
 * Shared confirmation surface for destructive actions. The dialog never
 * performs work itself; callers own the operation and its busy state.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  cancelLabel,
  confirmLabel,
  busyLabel,
  busy = false,
  destructive = false,
  onCancel,
  onConfirm,
  testID,
  cancelTestID,
  confirmTestID,
}: ConfirmDialogProps) {
  const styles = useThemedStyles(createStyles);
  const reduceMotion = useReducedMotion();
  const displayedConfirmLabel = busy && busyLabel !== undefined ? busyLabel : confirmLabel;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={busy ? () => undefined : onCancel}
    >
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal>
          <Surface
            padding={spacing.xxl}
            radius={radii.lg}
            style={[styles.card, shadows.modal]}
            testID={testID}
          >
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Text style={styles.message}>{message}</Text>
            <View style={styles.actions}>
              <Button
                label={cancelLabel}
                onPress={onCancel}
                variant="secondary"
                disabled={busy}
                style={styles.actionButton}
                testID={cancelTestID}
              />
              <Button
                label={displayedConfirmLabel}
                onPress={onConfirm}
                variant={destructive ? 'destructive' : 'primary'}
                disabled={busy}
                style={styles.actionButton}
                testID={confirmTestID}
              />
            </View>
          </Surface>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: c.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
  },
  card: {
    width: '100%',
    maxWidth: scaled(380),
    alignItems: 'center',
    gap: spacing.md,
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  message: {
    ...typography.body,
    color: c.textSecondary,
    textAlign: 'center',
  },
  actions: {
    marginTop: spacing.xs,
    width: '100%',
    gap: spacing.md,
  },
  actionButton: {
    alignSelf: 'stretch',
  },
});
