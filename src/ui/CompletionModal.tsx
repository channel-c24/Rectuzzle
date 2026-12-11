import { Modal, StyleSheet, Text, View } from 'react-native';

import type { StarRating as StarRatingValue } from '../state/starRating';
import { useTranslation } from '../i18n';
import { completionModalContent } from './completion';
import { Button } from './components/Button';
import { StarRating } from './components/StarRating';
import { Surface } from './components/Surface';
import { radii, shadows, spacing, twilightColors, typography } from './theme';
import { useReducedMotion } from './useReducedMotion';
import { scaled } from './tabletScale';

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
      <View style={styles.backdrop}>
        <Surface
          padding={spacing.xxl}
          radius={radii.lg}
          style={[styles.card, shadows.modal]}
          testID="completion-modal-card"
        >
          <Text style={styles.title}>{content.title}</Text>
          <Text style={styles.message}>{content.message}</Text>
          <StarRating stars={stars} size={scaled(30)} testID="completion-stars" />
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
              variant="secondary"
              style={styles.actionButton}
              testID="completion-levels-button"
            />
          </View>
        </Surface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: twilightColors.modalBackdrop,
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
    color: twilightColors.text,
    textAlign: 'center',
  },
  message: {
    ...typography.body,
    color: twilightColors.textSecondary,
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
