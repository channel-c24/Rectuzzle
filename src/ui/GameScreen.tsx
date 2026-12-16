import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import {
  ADS_SUPPORTED,
  levelInterstitialAd,
  levelInterstitialPacer,
  skipLevelRewardedAd,
  type InterstitialPacer,
  type RewardedAdController,
} from '../ads';
import type { Coord, Puzzle } from '../domain/types';
import { containsCell } from '../domain/rules';
import { useTranslation } from '../i18n';
import { canRedo, canUndo, createInitialState, gameReducer } from '../state/gameReducer';
import { starsForRemovals, type StarRating } from '../state/starRating';
import { Board } from './Board';
import { AdBadge } from './components/AdBadge';
import { Button } from './components/Button';
import { GameStatusRow } from './components/GameStatusRow';
import { StarRating as StarRatingView } from './components/StarRating';
import { UNDO_REDO_CHROME_HEIGHT, UndoRedoControls } from './components/UndoRedoControls';
import { useRemovalCountSound, useSoundFeedback } from './audio';
import { CompletionModal } from './CompletionModal';
import { shouldReportCompletion } from './completion';
import { useHapticFeedback, useRemovalCountHaptic } from './haptics';
import { usePlacementFeedback } from './placementFeedback';
import { spacing, typography, type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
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
  /**
   * Rewarded ad behind the Classic "Skip Level" button. `null` hides the
   * button. Tests inject a fake controller.
   */
  readonly rewardedAd?: RewardedAdController | null;
  /**
   * Interstitial ad shown before the completion card after every few solved
   * Classic levels. `null` turns it off. Tests inject fakes for both.
   */
  readonly interstitialAd?: RewardedAdController | null;
  readonly interstitialPacer?: InterstitialPacer;
}

type SkipAdStatus = 'idle' | 'loading' | 'unavailable' | 'dismissed';

/** A level skipped with a rewarded ad always counts as a one-star completion. */
const SKIPPED_LEVEL_STARS: StarRating = 1;

const SCREEN_HORIZONTAL_PADDING = scaled(32);
const CHROME_HEIGHT = scaled(300);
// Extra vertical room taken by the Skip Level button and its status line.
const SKIP_CHROME_HEIGHT = scaled(72);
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
  rewardedAd = ADS_SUPPORTED ? skipLevelRewardedAd : null,
  interstitialAd = ADS_SUPPORTED ? levelInterstitialAd : null,
  interstitialPacer = levelInterstitialPacer,
}: GameScreenProps) {
  const styles = useThemedStyles(createStyles);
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
  const [skipped, setSkipped] = useState(false);
  const [skipAdStatus, setSkipAdStatus] = useState<SkipAdStatus>('idle');
  const skipInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const wonRef = useRef(state.won);
  wonRef.current = state.won;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // The button stays in place after the level ends so the board does not
  // jump behind the completion card; it is only disabled then.
  const showSkip = !isEndless && rewardedAd !== null;
  const canOfferSkip = showSkip && !state.won && !skipped;

  // Warm up an ad while the level is being played, so pressing Skip Level
  // usually shows the ad without a loading wait.
  useEffect(() => {
    if (canOfferSkip && rewardedAd !== null) {
      rewardedAd.preload();
    }
  }, [canOfferSkip, rewardedAd]);

  // While the between-levels interstitial is on screen the completion card
  // waits behind it, and appears once the ad is closed.
  const [interstitialShowing, setInterstitialShowing] = useState(false);
  const useInterstitial = !isEndless && interstitialAd !== null;

  // Load the interstitial during the level that will make it due, so it is
  // ready the moment that level is solved.
  useEffect(() => {
    if (useInterstitial && !state.won && interstitialPacer.isNextSolveDue()) {
      interstitialAd?.preload();
    }
  }, [useInterstitial, state.won, interstitialAd, interstitialPacer]);

  const { width, height } = useWindowDimensions();
  const chromeHeight =
    CHROME_HEIGHT + UNDO_REDO_CHROME_HEIGHT + (showSkip ? SKIP_CHROME_HEIGHT : 0);
  const boardSize = Math.max(
    MIN_BOARD_SIZE,
    Math.min(width - SCREEN_HORIZONTAL_PADDING, height - chromeHeight, MAX_BOARD_SIZE),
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

    if (!useInterstitial || interstitialAd === null || !interstitialPacer.recordSolve()) {
      return;
    }
    if (!interstitialAd.isReady()) {
      // Never make the player wait for an ad: show the card now and try
      // again after the next solved level.
      interstitialAd.preload();
      return;
    }
    setInterstitialShowing(true);
    const finished = (outcome: string) => {
      if (outcome !== 'unavailable') {
        interstitialPacer.markShown();
      }
      if (mountedRef.current) {
        setInterstitialShowing(false);
      }
    };
    interstitialAd.show().then(finished, () => finished('unavailable'));
  }, [
    state.won,
    puzzle.id,
    stars,
    onSolved,
    sound,
    useInterstitial,
    interstitialAd,
    interstitialPacer,
  ]);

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
      setRemovalEffect({
        id: nextRemovalEffectIdRef.current,
        rect: target.rect,
      });
    },
    [isEndless, state.placed, dispatch, setRemovalEffect],
  );

  const handleSkipWithAd = useCallback(() => {
    if (rewardedAd === null || skipInFlightRef.current || wonRef.current) {
      return;
    }
    skipInFlightRef.current = true;
    setSkipAdStatus('loading');

    rewardedAd.show().then(
      (outcome) => {
        skipInFlightRef.current = false;
        if (!mountedRef.current) {
          return;
        }
        if (outcome !== 'rewarded') {
          setSkipAdStatus(outcome === 'dismissed' ? 'dismissed' : 'unavailable');
          return;
        }
        setSkipAdStatus('idle');
        // Solving the board while the ad loaded already completed the level.
        if (wonRef.current) {
          return;
        }
        setRemovalEffect(null);
        setSkipped(true);
        sound.classicCompletion();
        // Progress keeps the best rating, so a level that already has more
        // stars never drops to one.
        onSolved(puzzle.id, SKIPPED_LEVEL_STARS);
      },
      () => {
        skipInFlightRef.current = false;
        if (mountedRef.current) {
          setSkipAdStatus('unavailable');
        }
      },
    );
  }, [rewardedAd, onSolved, puzzle.id, setRemovalEffect, sound]);

  const boardLocked = removalEffect !== null || skipped || skipAdStatus === 'loading';

  const handleUndo = useCallback(() => {
    // Undo is instant; it never starts while a tap removal is animating.
    if (activeRemovalEffectRef.current !== null) {
      return;
    }
    dispatch({ type: 'undo' });
  }, [dispatch]);

  const handleRedo = useCallback(() => {
    if (activeRemovalEffectRef.current !== null) {
      return;
    }
    dispatch({ type: 'redo' });
  }, [dispatch]);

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
        accessory={isEndless ? undefined : <StarRatingView stars={stars} testID="classic-stars" />}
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
        interactionDisabled={boardLocked}
        onPlaceRect={(rect) => {
          placementFeedback.registerAttempt(rect);
          dispatch({ type: 'placeRect', rect });
        }}
        onTapCell={handleTapCell}
      />

      <UndoRedoControls
        canUndo={!boardLocked && canUndo(state)}
        canRedo={!boardLocked && canRedo(state)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        testIDPrefix="classic"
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

      {showSkip ? (
        <View style={styles.skipGroup}>
          <Button
            label={skipAdStatus === 'loading' ? t('game.skipLoading') : t('game.skip')}
            onPress={handleSkipWithAd}
            disabled={!canOfferSkip || skipAdStatus === 'loading'}
            variant="ghost"
            accessibilityLabel={t('game.skipA11y')}
            accessibilityHint={t('game.skipHint')}
            leadingIcon={<AdBadge testID="classic-skip-ad-badge" />}
            style={styles.skipButton}
            testID="classic-skip-button"
          />
          {skipAdStatus === 'unavailable' || skipAdStatus === 'dismissed' ? (
            <Text
              style={styles.skipError}
              accessibilityLiveRegion="polite"
              testID="classic-skip-ad-error"
            >
              {t(skipAdStatus === 'dismissed' ? 'game.skipDismissed' : 'game.skipUnavailable')}
            </Text>
          ) : null}
        </View>
      ) : null}

      <CompletionModal
        visible={(state.won && !interstitialShowing) || skipped}
        hasNextLevel={hasNextLevel}
        stars={isEndless ? null : skipped ? SKIPPED_LEVEL_STARS : stars}
        onNextLevel={onNextLevel}
        onLevels={onExit}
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
  titleGroup: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  brandSubtitle: {
    ...typography.caption,
    color: c.textTertiary,
    textAlign: 'center',
  },
  level: {
    ...typography.caption,
    color: c.primary,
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
  skipGroup: {
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  skipButton: {
    minHeight: scaled(40),
    paddingHorizontal: spacing.xl,
  },
  skipError: {
    ...typography.caption,
    color: c.error,
    textAlign: 'center',
  },
});
