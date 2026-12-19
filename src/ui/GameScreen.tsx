import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import {
  ADS_SUPPORTED,
  HINTS_PER_AD,
  hintRewardedAd,
  levelInterstitialAd,
  levelInterstitialPacer,
  skipLevelRewardedAd,
  type InterstitialPacer,
  type RewardedAdController,
} from '../ads';
import type { Coord, Puzzle, Rect } from '../domain/types';
import { findHint } from '../domain/hint';
import { containsCell } from '../domain/rules';
import type { HintWallet } from '../storage/hintBalance';
import type { ReviewPrompter } from '../review/reviewPrompt';
import { requestStoreReview } from '../review/storeReview';
import { useHintCount } from '../state/hintWallet';
import { useTranslation } from '../i18n';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { starsForRemovals, type StarRating } from '../state/starRating';
import { Board } from './Board';
import { AdBadge } from './components/AdBadge';
import { Button } from './components/Button';
import { DailyGoalBar } from './components/DailyStreak';
import type { DailyStreakView } from '../state/dailyStreak';
import { GameStatusRow } from './components/GameStatusRow';
import { IconButton } from './components/IconButton';
import { GridIcon, RestartIcon } from './components/Icons';
import { StarRating as StarRatingView } from './components/StarRating';
import { useRemovalCountSound, useSoundFeedback } from './audio';
import { CompletionModal } from './CompletionModal';
import { shouldReportCompletion } from './completion';
import { useHapticFeedback, useRemovalCountHaptic } from './haptics';
import { usePlacementFeedback } from './placementFeedback';
import { fontFamilies } from './fonts';
import { radii, spacing, typography, type ThemeColors } from './theme';
import { useThemeColors, useThemedStyles } from './ThemeProvider';
import type { RemovalEffect } from './endlessRemoval';
import { scaled } from './tabletScale';
import { useSolveStopwatch } from './solveStopwatch';

interface GameScreenProps {
  readonly puzzle: Puzzle;
  readonly onExit: () => void;
  readonly onSolved: (puzzleId: string, stars: StarRating | null) => void;
  /**
   * Called once per self-solved level with the time actively spent on it, for
   * the Statistics screen. Skipped levels report no time.
   */
  readonly onSolveTime?: (puzzleId: string, solveMs: number) => void;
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
  /**
   * Rewarded ad behind the Hint button when no hints are left; each watched
   * ad gives HINTS_PER_AD hints. `null` hides the button. Tests inject fakes.
   */
  readonly hintAd?: RewardedAdController | null;
  /** The player's saved hints. `null` (the default) hides the Hint button. */
  readonly hintWallet?: HintWallet | null;
  /**
   * Decides when to ask for an App Store / Google Play rating after a Classic
   * level. `null` (the default) never asks. Tests inject fakes for both.
   */
  readonly reviewPrompter?: ReviewPrompter | null;
  readonly requestReview?: () => Promise<void>;
  /** Today's daily star goal for the bar above the board. `null` hides it. */
  readonly dailyStreak?: DailyStreakView | null;
}

/** The rating window waits this long after the completion card appears. */
export const REVIEW_PROMPT_DELAY_MS = 1500;

type SkipAdStatus = 'idle' | 'loading' | 'unavailable' | 'dismissed';

/** A level skipped with a rewarded ad always counts as a one-star completion. */
const SKIPPED_LEVEL_STARS: StarRating = 1;

const SCREEN_HORIZONTAL_PADDING = scaled(32);
const CHROME_HEIGHT = scaled(260);
// Extra vertical room taken by the Skip Level button and its status line.
const SKIP_CHROME_HEIGHT = scaled(72);
// Extra vertical room taken by the daily goal bar.
const DAILY_GOAL_CHROME_HEIGHT = scaled(30);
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
  onSolveTime,
  hasNextLevel,
  onNextLevel,
  isEndless = false,
  levelNumber,
  rewardedAd = ADS_SUPPORTED ? skipLevelRewardedAd : null,
  interstitialAd = ADS_SUPPORTED ? levelInterstitialAd : null,
  interstitialPacer = levelInterstitialPacer,
  hintAd = ADS_SUPPORTED ? hintRewardedAd : null,
  hintWallet = null,
  reviewPrompter = null,
  requestReview = requestStoreReview,
  dailyStreak = null,
}: GameScreenProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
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
  const [hintAdStatus, setHintAdStatus] = useState<SkipAdStatus>('idle');
  const hintInFlightRef = useRef(false);
  const hintCount = useHintCount(hintWallet);
  const stateRef = useRef(state);
  stateRef.current = state;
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
  const showHint = !isEndless && hintAd !== null && hintWallet !== null;
  const canOfferHint = showHint && hintCount !== null && !state.won && !skipped;
  const adLoading = skipAdStatus === 'loading' || hintAdStatus === 'loading';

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

  // Classic has no visible timer; this only measures the level for the best
  // times. Ads and the finished level do not count.
  const stopwatch = useSolveStopwatch(state.won || skipped || adLoading || interstitialShowing);
  const wasWonRef = useRef(state.won);
  useEffect(() => {
    // Playing a finished level again measures the new attempt from zero.
    if (wasWonRef.current && !state.won) {
      stopwatch.reset();
    }
    wasWonRef.current = state.won;
  }, [state.won, stopwatch]);

  const { width, height } = useWindowDimensions();
  // The level that completes today's goal says so on its completion card.
  const [dailyGoalStreak, setDailyGoalStreak] = useState<number | null>(null);
  // Once today's goal is met the bar is gone from the next levels; the level
  // that met it keeps the bar (turned gold) until the player moves on.
  const showDailyGoal =
    !isEndless &&
    dailyStreak !== null &&
    (!dailyStreak.goalMetToday || dailyGoalStreak !== null);
  const chromeHeight =
    CHROME_HEIGHT +
    (showSkip || showHint ? SKIP_CHROME_HEIGHT : 0) +
    (showDailyGoal ? DAILY_GOAL_CHROME_HEIGHT : 0);

  const goalMetRef = useRef<boolean | null>(dailyStreak?.goalMetToday ?? null);
  useEffect(() => {
    if (dailyStreak === null) {
      return;
    }
    const before = goalMetRef.current;
    goalMetRef.current = dailyStreak.goalMetToday;
    if (before === false && dailyStreak.goalMetToday) {
      setDailyGoalStreak(dailyStreak.streak);
    }
  }, [dailyStreak]);
  useEffect(() => {
    if (!state.won && !skipped) {
      setDailyGoalStreak(null);
    }
  }, [state.won, skipped]);
  const boardSize = Math.max(
    MIN_BOARD_SIZE,
    Math.min(width - SCREEN_HORIZONTAL_PADDING, height - chromeHeight, MAX_BOARD_SIZE),
  );

  const reviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (reviewTimerRef.current !== null) {
        clearTimeout(reviewTimerRef.current);
      }
    },
    [],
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
    if (!isEndless) {
      onSolveTime?.(puzzle.id, stopwatch.elapsedMs());
    }

    const adDue = useInterstitial && interstitialAd !== null && interstitialPacer.recordSolve();
    const adReady = adDue && interstitialAd !== null && interstitialAd.isReady();
    const askForReview =
      !isEndless &&
      reviewPrompter !== null &&
      reviewPrompter.recordSolve({ stars, adShown: adReady });
    if (askForReview) {
      // Let the completion card settle first, then ask for a rating on top.
      if (reviewTimerRef.current !== null) {
        clearTimeout(reviewTimerRef.current);
      }
      reviewTimerRef.current = setTimeout(() => {
        reviewTimerRef.current = null;
        if (mountedRef.current) {
          void requestReview();
        }
      }, REVIEW_PROMPT_DELAY_MS);
    }

    if (!adDue || interstitialAd === null) {
      return;
    }
    if (!adReady) {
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
    onSolveTime,
    isEndless,
    stopwatch,
    sound,
    useInterstitial,
    interstitialAd,
    interstitialPacer,
    isEndless,
    reviewPrompter,
    requestReview,
  ]);

  const [removalEffect, setRemovalEffectState] = useState<RemovalEffect | null>(null);
  // Authoritative mirror of the pending removal effect plus a monotonic id.
  // The animation completion callback reads these at call time, so a callback
  // from a pre-restart board can never clear a newer effect or remove a
  // rectangle placed after the restart.
  const activeRemovalEffectRef = useRef<RemovalEffect | null>(null);
  const nextRemovalEffectIdRef = useRef(0);
  // A hint waiting for its wrong rectangles' removal effect to finish.
  const pendingHintRef = useRef<{ readonly effectId: number; readonly rect: Rect } | null>(null);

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
      const hint = pendingHintRef.current;
      if (hint !== null && hint.effectId === id) {
        // The wrong rectangles have played the removal effect; the hint now
        // takes them off (no star cost) and puts the right one in place.
        pendingHintRef.current = null;
        dispatch({ type: 'applyHint', rect: hint.rect });
        return;
      }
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
    if (
      rewardedAd === null ||
      skipInFlightRef.current ||
      hintInFlightRef.current ||
      wonRef.current
    ) {
      return;
    }
    skipInFlightRef.current = true;
    setHintAdStatus('idle');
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
        if (pendingHintRef.current !== null) {
          // The hint never reached the board, so it is given back.
          pendingHintRef.current = null;
          hintWallet?.add(1);
        }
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
  }, [rewardedAd, onSolved, puzzle.id, setRemovalEffect, sound, hintWallet]);

  const placeHint = useCallback((): boolean => {
    const current = stateRef.current;
    if (current.won) {
      return false;
    }
    const hint = findHint(
      current.puzzle,
      current.placed.map((entry) => entry.rect),
    );
    if (hint === null) {
      return false;
    }
    if (activeRemovalEffectRef.current !== null) {
      return false;
    }
    const [first, ...others] = hint.conflicts;
    if (first !== undefined) {
      // Wrong rectangles in the way first play the usual removal effect; the
      // hint is placed once it finishes.
      nextRemovalEffectIdRef.current += 1;
      const effectId = nextRemovalEffectIdRef.current;
      pendingHintRef.current = { effectId, rect: hint.rect };
      setRemovalEffect({ id: effectId, rect: first, alsoRects: others });
      return true;
    }
    // Same placement animation and haptic as a drawn rectangle.
    placementFeedback.registerAttempt(hint.rect);
    dispatch({ type: 'applyHint', rect: hint.rect });
    return true;
  }, [placementFeedback, setRemovalEffect]);

  const handleHint = useCallback(() => {
    if (
      hintWallet === null ||
      !hintWallet.isLoaded() ||
      hintInFlightRef.current ||
      skipInFlightRef.current ||
      wonRef.current
    ) {
      return;
    }
    if (hintWallet.get() > 0) {
      if (placeHint()) {
        hintWallet.spend();
      }
      return;
    }
    if (hintAd === null) {
      return;
    }
    hintInFlightRef.current = true;
    setSkipAdStatus('idle');
    setHintAdStatus('loading');
    hintAd.show().then(
      (outcome) => {
        hintInFlightRef.current = false;
        if (outcome !== 'rewarded') {
          if (mountedRef.current) {
            setHintAdStatus(outcome === 'dismissed' ? 'dismissed' : 'unavailable');
          }
          return;
        }
        // The hints are earned even if the player left the level meanwhile.
        hintWallet.add(HINTS_PER_AD);
        if (!mountedRef.current) {
          return;
        }
        // The earned hints wait on the button; the player uses them by pressing it.
        setHintAdStatus('idle');
      },
      () => {
        hintInFlightRef.current = false;
        if (mountedRef.current) {
          setHintAdStatus('unavailable');
        }
      },
    );
  }, [hintAd, hintWallet, placeHint]);

  const [clearKey, setClearKey] = useState(0);

  const handleRestart = useCallback(() => {
    // Invalidate any in-flight removal before the board resets. The completion
    // callback checks the ref at call time, so it becomes a no-op and cannot
    // touch a rectangle placed after the restart.
    setRemovalEffect(null);
    if (pendingHintRef.current !== null) {
      // The hint never reached the board, so it is given back.
      pendingHintRef.current = null;
      hintWallet?.add(1);
    }
    dispatch({ type: 'restartWithRemovalPenalty' });
    setClearKey((key) => key + 1);
  }, [dispatch, setRemovalEffect, hintWallet]);

  return (
    <View style={styles.screen} testID="classic-game-screen">
      <View style={[styles.topBar, { width: boardSize }]}>
        <IconButton
          icon={<GridIcon color={colors.text} />}
          onPress={onExit}
          accessibilityLabel={t('common.levels')}
          testID="classic-levels-button"
        />
        <View style={styles.titleGroup}>
          <Text style={styles.level} numberOfLines={1} adjustsFontSizeToFit>
            {levelNumber === undefined ? puzzle.id : t('game.levelTitle', { number: levelNumber })}
          </Text>
          <Text style={styles.boardDimensions}>
            {`${puzzle.width} × ${puzzle.height}`}
          </Text>
        </View>
        <IconButton
          icon={<RestartIcon color={colors.text} />}
          onPress={handleRestart}
          accessibilityLabel={t('common.restart')}
          testID="classic-restart-button"
        />
      </View>

      {showDailyGoal && dailyStreak !== null ? (
        <DailyGoalBar view={dailyStreak} width={boardSize - spacing.md * 2} />
      ) : null}

      <GameStatusRow
        placedCount={state.placed.length}
        width="100%"
        maxWidth={boardSize - spacing.md * 2}
        accessory={isEndless ? undefined : <StarRatingView stars={stars} testID="classic-stars" />}
        testID="classic-status"
      />

      <Board
        puzzle={state.puzzle}
        placed={state.placed}
        clearKey={clearKey}
        boardSize={boardSize}
        placementEffects={placementFeedback.effects}
        onPlacementEffectFinished={placementFeedback.removeEffect}
        removalEffect={removalEffect}
        onRemovalEffectFinished={handleRemovalEffectFinished}
        interactionDisabled={removalEffect !== null || skipped || adLoading}
        onPlaceRect={(rect) => {
          placementFeedback.registerAttempt(rect);
          dispatch({ type: 'placeRect', rect });
        }}
        onTapCell={handleTapCell}
      />

      {showSkip || showHint ? (
        <View style={[styles.skipGroup, { width: boardSize }]}>
          <View style={[styles.extraActions, { width: boardSize }]}>
            {showHint ? (
              <Button
                label={
                  hintCount !== null && hintCount <= 0
                    ? t('game.hintGet', { count: HINTS_PER_AD })
                    : t('game.hint')
                }
                onPress={handleHint}
                disabled={!canOfferHint || adLoading}
                variant="secondary"
                accessibilityLabel={
                  hintCount !== null && hintCount > 0
                    ? t('game.hintA11y', { count: hintCount })
                    : t('game.hintGetA11y', { count: HINTS_PER_AD })
                }
                accessibilityHint={t('game.hintHint')}
                leadingIcon={
                  hintCount !== null && hintCount > 0 ? (
                    <View style={styles.hintDot} />
                  ) : (
                    <AdBadge testID="classic-hint-ad-badge" loading={hintAdStatus === 'loading'} />
                  )
                }
                trailingIcon={
                  hintCount !== null && hintCount > 0 ? (
                    <View style={styles.hintCountPill} testID="classic-hint-count">
                      <Text style={styles.hintCountText}>{hintCount}</Text>
                    </View>
                  ) : undefined
                }
                style={styles.skipButton}
                testID="classic-hint-button"
              />
            ) : null}
            {showSkip ? (
              <Button
                label={t('game.skip')}
                onPress={handleSkipWithAd}
                disabled={!canOfferSkip || adLoading}
                variant="secondary"
                accessibilityLabel={t('game.skipA11y')}
                accessibilityHint={t('game.skipHint')}
                leadingIcon={<AdBadge testID="classic-skip-ad-badge" loading={skipAdStatus === 'loading'} />}
                style={styles.skipButton}
                testID="classic-skip-button"
              />
            ) : null}
          </View>
          {/* Room for the ad message is kept even when it is empty, so it never moves the board. */}
          <View style={styles.skipErrorSlot}>
          {hintAdStatus === 'unavailable' || hintAdStatus === 'dismissed' ? (
            <Text
              style={styles.skipError}
              accessibilityLiveRegion="polite"
              testID="classic-hint-ad-error"
            >
              {t(hintAdStatus === 'dismissed' ? 'game.hintDismissed' : 'game.skipUnavailable')}
            </Text>
          ) : skipAdStatus === 'unavailable' || skipAdStatus === 'dismissed' ? (
            <Text
              style={styles.skipError}
              accessibilityLiveRegion="polite"
              testID="classic-skip-ad-error"
            >
              {t(skipAdStatus === 'dismissed' ? 'game.skipDismissed' : 'game.skipUnavailable')}
            </Text>
          ) : null}
          </View>
        </View>
      ) : null}

      <CompletionModal
        visible={(state.won && !interstitialShowing) || skipped}
        hasNextLevel={hasNextLevel}
        stars={isEndless ? null : skipped ? SKIPPED_LEVEL_STARS : stars}
        onNextLevel={onNextLevel}
        onLevels={onExit}
        note={
          dailyGoalStreak === null ? undefined : t('streak.completion', { count: dailyGoalStreak })
        }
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titleGroup: {
    flex: 1,
    alignItems: 'center',
  },
  level: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  boardDimensions: {
    ...typography.caption,
    color: c.textTertiary,
    textAlign: 'center',
  },
  skipGroup: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  extraActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
  },
  skipButton: {
    flex: 1,
    minHeight: scaled(50),
    paddingHorizontal: spacing.md,
  },
  hintDot: {
    width: scaled(9),
    height: scaled(9),
    borderRadius: scaled(5),
    backgroundColor: c.primary,
  },
  hintCountPill: {
    minWidth: scaled(22),
    paddingHorizontal: scaled(7),
    borderRadius: radii.pill,
    backgroundColor: c.primary,
    alignItems: 'center',
  },
  hintCountText: {
    ...typography.label,
    fontFamily: fontFamilies.numeral,
    color: c.textOnAccent,
  },
  skipErrorSlot: {
    minHeight: typography.caption.lineHeight * 2,
    justifyContent: 'flex-start',
  },
  skipError: {
    ...typography.caption,
    color: c.error,
    textAlign: 'center',
  },
});
