import { Modal, StyleSheet, Text, View } from 'react-native';

import type { StarRating as StarRatingValue } from '../state/starRating';
import { useTranslation } from '../i18n';
import { completionModalContent } from './completion';
import { Button } from './components/Button';
import { BottomSheet } from './components/BottomSheet';
import { CelebrationStars } from './components/CelebrationStars';
import { spacing, typography, type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
import { useReducedMotion } from './useReducedMotion';

interface CompletionModalProps {
  readonly visible: boolean;
  readonly hasNextLevel: boolean;
  readonly stars?: StarRatingValue | null;
  readonly onNextLevel: () => void;
  readonly onLevels: () => void;
}

export function CompletionModal({
  visible,
  hasNextLevel,
  stars = null,
  onNextLevel,
  onLevels,
}: CompletionModalProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const content = completionModalContent(hasNextLevel, t);
  const reduceMotion = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onLevels}
    >
      <BottomSheet style={styles.card} testID="completion-modal-card">
        <CelebrationStars stars={stars} testID="completion-stars" />
        <View style={styles.copy}>
          <Text style={styles.title}>{content.title}</Text>
          <Text style={styles.message}>{content.message}</Text>
        </View>
        <View style={styles.actions}>
          {content.showNextLevel ? (
            <Button
              label={t('completion.nextLevel')}
              onPress={onNextLevel}
              variant="primary"
              style={styles.actionButton}
              testID="completion-next-button"
            />
          ) : null}
          <Button
            label={t('common.levels')}
            onPress={onLevels}
            variant={content.showNextLevel ? 'ghost' : 'secondary'}
            style={styles.actionButton}
            testID="completion-levels-button"
          />
        </View>
      </BottomSheet>
    </Modal>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  copy: {
    alignItems: 'center',
    gap: spacing.xs,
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
    gap: spacing.sm,
  },
  actionButton: {
    alignSelf: 'stretch',
  },
});
