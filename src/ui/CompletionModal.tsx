import { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, View } from 'react-native';

import type { StarRating as StarRatingValue } from '../state/starRating';
import { useTranslation } from '../i18n';
import { completionModalContent } from './completion';
import { Button } from './components/Button';
import { BottomSheet } from './components/BottomSheet';
import { CelebrationStars } from './components/CelebrationStars';
import { radii, spacing, typography, type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
import { useReducedMotion } from './useReducedMotion';

interface CompletionModalProps {
  readonly visible: boolean;
  readonly hasNextLevel: boolean;
  readonly stars?: StarRatingValue | null;
  readonly onNextLevel: () => void;
  readonly onLevels: () => void;
  /** Extra highlighted line, such as the finished daily goal. */
  readonly note?: string;
}

export function CompletionModal({
  visible,
  hasNextLevel,
  stars = null,
  onNextLevel,
  onLevels,
  note,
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
        {note === undefined ? null : (
          <CompletionNote note={note} reduceMotion={reduceMotion} />
        )}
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

/** The daily goal line pops in after the stars have landed. */
function CompletionNote({ note, reduceMotion }: { readonly note: string; readonly reduceMotion: boolean }) {
  const styles = useThemedStyles(createStyles);
  const scale = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    const animation = Animated.sequence([
      Animated.delay(550),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, scale]);
  return (
    <Animated.View
      style={[styles.note, { opacity: scale, transform: [{ scale }] }]}
      accessibilityLiveRegion="polite"
      testID="completion-note"
    >
      <Text style={styles.noteText}>{`🔥 ${note}`}</Text>
    </Animated.View>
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
  note: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: c.gold,
    backgroundColor: `${c.gold}1F`,
  },
  noteText: {
    ...typography.bodyStrong,
    color: c.text,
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
