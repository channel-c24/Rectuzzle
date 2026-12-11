import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { Coord, Puzzle } from '../domain/types';
import { containsCell } from '../domain/rules';
import { useTranslation } from '../i18n';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { starsForRemovals, type StarRating } from '../state/starRating';
import { Board } from './Board';
import { Button } from './components/Button';
import { GameStatusRow } from './components/GameStatusRow';
import { StarRating as StarRatingView } from './components/StarRating';
import { useRemovalCountSound, useSoundFeedback } from './audio';
import { CompletionModal } from './CompletionModal';
import { shouldReportCompletion } from './completion';
import { useHapticFeedback, useRemovalCountHaptic } from './haptics';
import { usePlacementFeedback } from './placementFeedback';
import { spacing, twilightColors, typography } from './theme';
import type { RemovalEffect } from './endlessRemoval';
import { scaled } from './tabletScale';

interface GameScreenProps {
  readonly puzzle: Puzzle;
  readonly onExit: () => void;
  readonly onSolved: (puzzleId: string, stars: StarRating | null) => void;
  readonly hasNextLevel: boolean;
  readonly onNextLevel: () => void;
  readonly isEndless?: boolean;
  /** 1-based Classic level number shown above the board. */
  readonly levelNumber?: number;
}

const SCREEN_HORIZONTAL_PADDING = scaled(32);
const CHROME_HEIGHT = scaled(300);
const MIN_BOARD_SIZE = 160;
const MAX_BOARD_SIZE = scaled(460);

// Classic swaps the winning placement's ordinary Light feedback for the
// completion notification. Endless uses the hook default so its winning
// placement keeps Light.
const CLASSIC_PLACEMENT_OPTIONS = { winningPlacement: 'completion' } as const;

export function GameScreen({
  puzzle,
  onExit,
  onSolved,
  hasNextLevel,
  onNextLevel,
  isEndless = false,
  levelNumber,
}: GameScreenProps) {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(gameReducer, puzzle, createInitialState);
  const haptics = useHapticFeedback();
  const sound = useSoundFeedback();
  const placementFeedback = usePlacementFeedback(state, haptics, {
    ...CLASSIC_PLACEMENT_OPTIONS,
    // A winning placement is reported as a completion below, so only ordinary
    // accepted placements use the placement sound.
    onEvent: (event, next) => {
      if (event.kind === 'accepted' && !next.won) {
        sound.placement();
      }
    },
  });
  useRemovalCountHaptic(state.removalCount, haptics);
  // Restart penalties increase `removalCount` but not `audibleRemovalCount`,
  // so a restart is scored and haptically counted without playing removal audio.
  useRemovalCountSound(state.audibleRemovalCount, sound);
  const { width, height } = useWindowDimensions();
  const boardSize = Math.max(
    MIN_BOARD_SIZE,
    Math.min(width - SCREEN_HORIZONTAL_PADDING, height - CHROME_HEIGHT, MAX_BOARD_SIZE),
  );

  const lastReportedRef = useRef<string | null>(null);
  const stars = starsForRemovals(puzzle.solution.length, state.removalCount);
  useEffect(() => {
    if (!state.won) {
      lastReportedRef.current = null;
      return;
    }
    if (!shouldReportCompletion(lastReportedRef.current, puzzle.id, state.won)) {
      return;
    }
    lastReportedRef.current = puzzle.id;
    // `shouldReportCompletion` has already confirmed this committed state is a
    // new completion, so this is exactly one accepted completion sound. A
    // replay resets the guard when the board restarts and sounds again.
    sound.classicCompletion();
    onSolved(puzzle.id, stars);
  }, [state.won, puzzle.id, stars, onSolved, sound]);

  const [removalEffect, setRemovalEffectState] = useState<RemovalEffect | null>(null);
  // Authoritative mirror of the pending removal effect plus a monotonic id.
  // The animation completion callback reads these at call time, so a callback
  // from a pre-restart board can never clear a newer effect or remove a
  // rectangle placed after the restart.
  const activeRemovalEffectRef = useRef<RemovalEffect | null>(null);
  const nextRemovalEffectIdRef = useRef(0);

  const setRemovalEffect = useCallback((effect: RemovalEffect | null) => {
    activeRemovalEffectRef.current = effect;
    setRemovalEffectState(effect);
  }, []);

  const handleRemovalEffectFinished = useCallback(
    (id: number) => {
      const current = activeRemovalEffectRef.current;
      if (current === null || current.id !== id) {
        return;
      }
      setRemovalEffect(null);
      dispatch({ type: 'tapCell', coord: current.rect });
    },
    [dispatch, setRemovalEffect],
  );

  const handleTapCell = useCallback(
    (coord: Coord) => {
      if (isEndless) {
        dispatch({ type: 'tapCell', coord });
        return;
      }

      // Classic mode: check if the tapped cell has a placed rectangle
      const target = state.placed.find((entry) => containsCell(entry.rect, coord));
      if (!target) {
        // No placed rectangle at this cell: normal tap on empty/clue cell
        dispatch({ type: 'tapCell', coord });
        return;
      }

      // Initiate pending removal: show visual effect (red fill + shake) for 200ms,
      // then remove the rectangle via tapCell after the animation completes.
      // A fresh id per removal means a stale callback cannot match a newer one.
      nextRemovalEffectIdRef.current += 1;
      setRemovalEffect({ id: nextRemovalEffectIdRef.current, rect: target.rect });
    },
    [isEndless, state.placed, dispatch, setRemovalEffect],
  );

  const handleRestart = useCallback(() => {
    // Invalidate any in-flight removal before the board resets. The completion
    // callback checks the ref at call time, so it becomes a no-op and cannot
    // touch a rectangle placed after the restart.
    setRemovalEffect(null);
    dispatch({ type: 'restartWithRemovalPenalty' });
  }, [dispatch, setRemovalEffect]);

  return (
    <View style={styles.screen} testID="classic-game-screen">
      <View style={styles.titleGroup}>
        <Text style={styles.title}>{t('app.name')}</Text>
        <Text style={styles.brandSubtitle}>{t('brand.subtitle')}</Text>
      </View>
      <Text style={styles.level}>
        {levelNumber === undefined ? puzzle.id : t('game.levelTitle', { number: levelNumber })}
      </Text>

      <GameStatusRow
        placedCount={state.placed.length}
        width="100%"
        maxWidth={MAX_BOARD_SIZE}
        accessory={
          isEndless ? undefined : <StarRatingView stars={stars} testID="classic-stars" />
        }
        testID="classic-status"
      />

      <Board
        puzzle={state.puzzle}
        placed={state.placed}
        boardSize={boardSize}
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
          label={t('common.levels')}
          onPress={onExit}
          variant="secondary"
          style={styles.actionButton}
          testID="classic-levels-button"
        />
        <Button
          label={t('common.restart')}
          onPress={handleRestart}
          variant="secondary"
          style={styles.actionButton}
          testID="classic-restart-button"
        />
      </View>

      <CompletionModal
        visible={state.won}
        hasNextLevel={hasNextLevel}
        stars={isEndless ? null : stars}
        onNextLevel={onNextLevel}
        onLevels={onExit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: twilightColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
    gap: spacing.lg,
  },
  titleGroup: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    ...typography.title,
    color: twilightColors.text,
    textAlign: 'center',
  },
  brandSubtitle: {
    ...typography.caption,
    color: twilightColors.textTertiary,
    textAlign: 'center',
  },
  level: {
    ...typography.caption,
    color: twilightColors.primary,
    fontSize: scaled(13),
    fontWeight: '700',
    letterSpacing: scaled(1),
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionButton: {
    minHeight: scaled(44),
    paddingHorizontal: spacing.xxl,
  },
});
