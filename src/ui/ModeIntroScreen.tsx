import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../i18n';
import type { IntroMode } from '../settings/useSettings';
import { Button } from './components/Button';
import { Surface } from './components/Surface';
import { spacing, typography, type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
import { scaled } from './tabletScale';

interface ModeIntroScreenProps {
  readonly mode: IntroMode;
  readonly onContinue: () => void;
  /** An optional first sentence, such as the tutorial's completion line. */
  readonly lead?: string;
  readonly screenTestID?: string;
  readonly cardTestID?: string;
  readonly buttonTestID?: string;
}

const MODE_TEXT = {
  classic: {
    title: 'modeIntro.classic.title',
    body: 'modeIntro.classic.body',
    button: 'tutorial.goToLevels',
    buttonHint: 'tutorial.goToLevelsHint',
  },
  endless: {
    title: 'modeIntro.endless.title',
    body: 'modeIntro.endless.body',
    button: 'tutorial.endless.goToGame',
    buttonHint: 'tutorial.endless.goToGameHint',
  },
} as const;

/**
 * Explains how a mode works: the timer and points in Endless, the stars in
 * Classic. It closes the tutorial, and it also opens the first visit to the
 * other mode, since the tutorial itself is shared by both modes.
 */
export function ModeIntroScreen({
  mode,
  onContinue,
  lead,
  screenTestID = 'mode-intro-screen',
  cardTestID = 'mode-intro-card',
  buttonTestID = 'mode-intro-continue-button',
}: ModeIntroScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const text = MODE_TEXT[mode];
  const body = lead === undefined ? t(text.body) : `${lead} ${t(text.body)}`;

  return (
    <View style={styles.screen} testID={screenTestID}>
      <Surface elevated padding={spacing.xxl} style={styles.card} testID={cardTestID}>
        <Text accessibilityRole="header" style={styles.title}>
          {t(text.title)}
        </Text>
        <Text style={styles.body}>{body}</Text>
        <Button
          accessibilityHint={t(text.buttonHint)}
          label={t(text.button)}
          onPress={onContinue}
          style={styles.button}
          testID={buttonTestID}
        />
      </Surface>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
  },
  card: {
    width: '100%',
    maxWidth: scaled(420),
    alignItems: 'center',
    gap: spacing.lg,
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  body: {
    ...typography.body,
    color: c.textSecondary,
    textAlign: 'center',
  },
  button: {
    alignSelf: 'stretch',
  },
});
