import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { Coord } from '../domain/types';
import { containsCell } from '../domain/rules';
import { useTranslation } from '../i18n';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { TUTORIAL_PUZZLE } from '../tutorial/tutorialPuzzle';
import { tutorialStage } from '../tutorial/tutorialFlow';
import { useRemovalCountSound, useSoundFeedback } from './audio';
import { Board } from './Board';
import { Button } from './components/Button';
import { GameStatusRow, type HudTone } from './components/GameStatusRow';
import { ModeIntroScreen } from './ModeIntroScreen';
import { Surface } from './components/Surface';
import type { RemovalEffect } from './endlessRemoval';
import { feedbackText } from './gameFeedback';
import { useHapticFeedback, useRemovalCountHaptic } from './haptics';
import { usePlacementFeedback } from './placementFeedback';
import { spacing, typography, type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
import { scaled } from './tabletScale';

interface TutorialScreenProps {
  /** Called exactly once after the final accepted placement. */
  readonly onCompleted: () => void;
  /** Marks the tutorial completed and leaves. */
  readonly onSkip: () => void;
  /** Leaves without marking completion. */
  readonly onExit: () => void;
  /**
   * The mode the player picked. The board and steps are the same; only the
   * welcome, completion and button texts name the mode that opens next.
   */
  readonly mode?: TutorialMode;
}

export type TutorialMode = 'classic' | 'endless';

type ModeTextKey =
  | 'welcome.title'
  | 'welcome.body'
  | 'startHint'
  | 'skipHint'
  | 'playing.title'
  | 'exitHint';

const MODE_TEXT_KEYS = {
  classic: {
    'welcome.title': 'tutorial.welcome.title',
    'welcome.body': 'tutorial.welcome.body',
    startHint: 'tutorial.startHint',
    skipHint: 'tutorial.skipHint',
    'playing.title': 'tutorial.playing.title',
    exitHint: 'tutorial.exitHint',
  },
  endless: {
    'welcome.title': 'tutorial.endless.welcome.title',
    'welcome.body': 'tutorial.endless.welcome.body',
    startHint: 'tutorial.endless.startHint',
    skipHint: 'tutorial.endless.skipHint',
    'playing.title': 'tutorial.endless.playing.title',
    exitHint: 'tutorial.endless.exitHint',
  },
} as const satisfies Record<TutorialMode, Record<ModeTextKey, string>>;

const SCREEN_HORIZONTAL_PADDING = scaled(32);
const CHROME_HEIGHT = scaled(380);
const MIN_BOARD_SIZE = 160;
const MAX_BOARD_SIZE = scaled(460);

export function TutorialScreen({
  onCompleted,
  onSkip,
  onExit,
  mode = 'classic',
}: TutorialScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const modeText = (key: ModeTextKey) => t(MODE_TEXT_KEYS[mode][key]);
  const [started, setStarted] = useState(false);
  const [state, dispatch] = useReducer(gameReducer, TUTORIAL_PUZZLE, createInitialState);
  const haptics = useHapticFeedback();
  const sound = useSoundFeedback();
  const placementFeedback = usePlacementFeedback(state, haptics, {
    onEvent: (event) => {
      // The tutorial is not a Classic level completion. It uses only the
      // ordinary placement feedback and never the Classic completion cue.
      if (event.kind === 'accepted') {
        sound.placement();
      }
    },
  });
  useRemovalCountHaptic(state.removalCount, haptics);
  useRemovalCountSound(state.removalCount, sound);

  const { width, height } = useWindowDimensions();
  const boardSize = Math.max(
    MIN_BOARD_SIZE,
    Math.min(width - SCREEN_HORIZONTAL_PADDING, height - CHROME_HEIGHT, MAX_BOARD_SIZE),
  );

  const completedRef = useRef(false);
  useEffect(() => {
    if (!state.won || completedRef.current) {
      return;
    }
    completedRef.current = true;
    onCompleted();
  }, [onCompleted, state.won]);

  const [removalEffect, setRemovalEffect] = useState<RemovalEffect | null>(null);

  const handleRemovalEffectFinished = useCallback(
    (id: number) => {
      const current = removalEffect;
      if (current !== null && current.id === id) {
        setRemovalEffect(null);
        if (current.kind === 'clear') {
          dispatch({ type: 'restart' });
          return;
        }
        dispatch({ type: 'tapCell', coord: current.rect });
      }
    },
    [dispatch, removalEffect],
  );

  const handleTapCell = useCallback(
    (coord: Coord) => {
      const target = state.placed.find((entry) => containsCell(entry.rect, coord));
      if (target === undefined) {
        dispatch({ type: 'tapCell', coord });
        return;
      }
      setRemovalEffect({
        id: target.rect.row * 1000 + target.rect.col,
        rect: target.rect,
      });
    },
    [dispatch, state.placed],
  );

  const handleRestart = useCallback(() => {
    if (removalEffect?.kind === 'clear') {
      return;
    }
    const [first, ...rest] = state.placed;
    if (first === undefined) {
      setRemovalEffect(null);
      dispatch({ type: 'restart' });
      return;
    }
    // Pop the tiles away first; the reset runs when the clear finishes.
    setRemovalEffect({
      id: -Date.now(),
      rect: first.rect,
      alsoRects: rest.map((entry) => entry.rect),
      kind: 'clear',
    });
  }, [dispatch, removalEffect, state.placed]);

  const stage = tutorialStage(state.placed, t);
  const feedbackTone: HudTone =
    state.feedback?.kind === 'error'
      ? 'error'
      : state.feedback?.kind === 'success'
        ? 'success'
        : 'info';
  const feedbackMessage = feedbackText(t, state.feedback);

  if (!started) {
    return (
      <View style={styles.screen} testID="tutorial-screen">
        <Surface
          elevated
          padding={spacing.xxl}
          style={styles.welcomeCard}
          testID="tutorial-welcome"
        >
          <Text accessibilityRole="header" style={styles.title}>
            {modeText('welcome.title')}
          </Text>
          <Text style={styles.body}>{modeText('welcome.body')}</Text>
          <Button
            accessibilityHint={modeText('startHint')}
            label={t('tutorial.start')}
            onPress={() => setStarted(true)}
            style={styles.welcomeButton}
            testID="tutorial-start-button"
          />
          <Button
            accessibilityHint={modeText('skipHint')}
            label={t('tutorial.skip')}
            onPress={onSkip}
            style={styles.welcomeButton}
            testID="tutorial-skip-button"
            variant="secondary"
          />
        </Surface>
      </View>
    );
  }

  if (state.won) {
    return (
      <ModeIntroScreen
        mode={mode}
        lead={t('tutorial.complete.lead')}
        onContinue={onExit}
        screenTestID="tutorial-screen"
        cardTestID="tutorial-complete"
        buttonTestID="tutorial-continue-button"
      />
    );
  }

  return (
    <View style={styles.screen} testID="tutorial-screen">
      <View style={styles.header} testID="tutorial-playing">
        <Text accessibilityRole="header" style={styles.title}>
          {modeText('playing.title')}
        </Text>
        <Text style={styles.step} testID="tutorial-step">
          {t('tutorial.step', { number: stage.number, total: stage.total })}
        </Text>
        <Text
          accessibilityLiveRegion="polite"
          style={styles.instruction}
          testID="tutorial-instruction"
        >
          {stage.instruction}
        </Text>
      </View>

      <GameStatusRow
        placedCount={state.placed.length}
        message={feedbackMessage}
        tone={feedbackTone}
        width="100%"
        maxWidth={boardSize - spacing.md * 2}
        testID="tutorial-status"
      />

      <Board
        puzzle={state.puzzle}
        placed={state.placed}
        boardSize={boardSize}
        hintRect={stage.hintRect}
        placementEffects={placementFeedback.effects}
        onPlacementEffectFinished={placementFeedback.removeEffect}
        removalEffect={removalEffect}
        onRemovalEffectFinished={handleRemovalEffectFinished}
        interactionDisabled={removalEffect !== null}
        onPlaceRect={(rect) => {
          placementFeedback.registerAttempt(rect);
          dispatch({ type: 'placeRect', rect });
        }}
        onTapCell={handleTapCell}
      />

      <View style={styles.actions}>
        <Button
          accessibilityHint={modeText('exitHint')}
          label={t('tutorial.exit')}
          onPress={onExit}
          style={styles.actionButton}
          testID="tutorial-exit-button"
          variant="secondary"
        />
        <Button
          accessibilityHint={t('tutorial.restartHint')}
          label={t('common.restart')}
          onPress={handleRestart}
          style={styles.actionButton}
          testID="tutorial-restart-button"
          variant="secondary"
        />
      </View>
      <Button
        accessibilityHint={t('tutorial.skipPlayingHint')}
        label={t('tutorial.skip')}
        onPress={onSkip}
        style={styles.skipButton}
        testID="tutorial-play-skip-button"
        variant="ghost"
      />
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
    gap: spacing.lg,
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  step: {
    ...typography.label,
    color: c.primary,
    textAlign: 'center',
  },
  instruction: {
    ...typography.body,
    color: c.textSecondary,
    textAlign: 'center',
    maxWidth: scaled(420),
  },
  body: {
    ...typography.body,
    color: c.textSecondary,
    textAlign: 'center',
  },
  welcomeCard: {
    width: '100%',
    maxWidth: scaled(420),
    alignItems: 'center',
    gap: spacing.md,
  },
  welcomeButton: {
    alignSelf: 'stretch',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionButton: {
    minHeight: scaled(44),
    minWidth: scaled(120),
  },
  skipButton: {
    alignSelf: 'stretch',
    maxWidth: scaled(420),
  },
});
