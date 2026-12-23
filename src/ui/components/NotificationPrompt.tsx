import { Modal, StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../../i18n';
import { radii, shadows, spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { useReducedMotion } from '../useReducedMotion';
import { Button } from './Button';
import { Surface } from './Surface';
import { scaled } from '../tabletScale';

export interface NotificationPromptProps {
  readonly visible: boolean;
  readonly streak: number;
  readonly onAnswer: (yes: boolean) => void;
}

/**
 * "Shall I remind you of your streak?" Shown once, after the first daily goal.
 * Only "Yes" leads to the phone's own permission box, so a player who is not
 * interested never sees (and never uses up) the system prompt.
 */
export function NotificationPrompt({ visible, streak, onAnswer }: NotificationPromptProps) {
  const styles = useThemedStyles(createStyles);
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={() => onAnswer(false)}
    >
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal>
          <Surface
            padding={spacing.xxl}
            radius={radii.lg}
            style={[styles.card, shadows.modal]}
            testID="notification-prompt"
          >
            <View style={styles.bell}>
              <Text style={styles.bellEmoji} accessibilityElementsHidden importantForAccessibility="no">
                🔔
              </Text>
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              {t('notifications.prompt.title')}
            </Text>
            <Text style={styles.streak}>{t('streak.completion', { count: Math.max(1, streak) })}</Text>
            <Text style={styles.message}>{t('notifications.prompt.message')}</Text>
            <View style={styles.actions}>
              <Button
                label={t('notifications.prompt.yes')}
                onPress={() => onAnswer(true)}
                variant="primary"
                style={styles.actionButton}
                testID="notification-prompt-yes"
              />
              <Button
                label={t('notifications.prompt.no')}
                onPress={() => onAnswer(false)}
                variant="secondary"
                style={styles.actionButton}
                testID="notification-prompt-no"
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
  bell: {
    width: scaled(64),
    height: scaled(64),
    borderRadius: scaled(32),
    backgroundColor: c.surfaceRaised,
    borderWidth: 1,
    borderColor: c.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellEmoji: {
    fontSize: scaled(30),
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  streak: {
    ...typography.bodyStrong,
    color: c.gold,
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
