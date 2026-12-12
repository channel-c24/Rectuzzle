import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import {
  ADS_SUPPORTED,
  continueRewardedAd,
  MAX_AD_CONTINUES_PER_RUN,
  type RewardedAdController,
} from '../ads';
import { useTranslation } from '../i18n';
import {
  canContinueWithAd,
  createEndlessRun,
  endlessReducer,
  isAwaitingNext,
  remainingMsAt,
  type EndlessRunAction,
  type EndlessRunState,
} from '../state/endlessRun';
import type { ScoreBreakdown } from '../state/endlessScore';
import type { KeyValueStorage } from '../storage/keyValue';
import type { PersonalBestOutcome } from '../storage/personalBest';
import { asyncStorageAdapter } from '../storage/asyncStorageAdapter';
import {
  enqueuePersonalBestLoad,
  enqueuePersonalBestRecord,
  type PersonalBestOperation,
} from '../storage/personalBestQueue';
import {
  enqueueSuspendedEndlessRunClear,
  enqueueSuspendedEndlessRunLoad,
  enqueueSuspendedEndlessRunSave,
} from '../storage/suspendedEndlessRunQueue';
import { Button } from './components/Button';
import { HudPanel } from './components/HudPanel';
import { EndlessPuzzle } from './EndlessPuzzle';
import { EndlessResultScreen, type ContinueAdStatus } from './EndlessResultScreen';
import { PuzzleCompletePopup } from './PuzzleCompletePopup';
import {
  formatClock,
  formatPersonalBestValue,
  shouldFinalizeRun,
} from './endlessPresentation';
import {
  applyLoadFailure,
  applyLoadSuccess,
  applySaveFailure,
  applySaveSuccess,
  beginResultSave,
  beginResultSession,
  createEndlessResultUiState,
} from './endlessResultState';
import { quitResultIntroTiming } from './endlessQuitTransition';
import { ScreenIntro } from './ScreenIntro';
import { spacing, twilightColors, typography } from './theme';
import { scaled } from './tabletScale';
import { useUiSounds } from './uiSounds';

interface EndlessScreenProps {
  readonly onExitToModes: () => void;
  /**
   * Defaults to the production adapter. AppRoot passes its injected storage so
   * personal-best reads and writes use the same backend as the rest of the app.
   */
  readonly storage?: KeyValueStorage;
  /**
   * Rewarded ad behind the Time's Up "Continue" button. `null` hides the
   * button (web build, or tests that do not exercise ads).
   */
  readonly rewardedAd?: RewardedAdController | null;
}

const SCREEN_HORIZONTAL_PADDING = scaled(32);
const CHROME_HEIGHT = scaled(360);
const MIN_BOARD_SIZE = 160;
const MAX_BOARD_SIZE = scaled(460);
const TICK_INTERVAL_MS = 250;

function createRunAt(nowMs: number): EndlessRunState | null {
  try {
    return createEndlessRun(nowMs >>> 0, nowMs);
  } catch {
    return null;
  }
}

export function shouldPauseForAppState(
  run: EndlessRunState | null,
  appState: string | null | undefined,
): boolean {
  return (
    run !== null &&
    run.phase === 'playing' &&
    run.pausedAtMs === null &&
    appState !== null &&
    appState !== undefined &&
    appState !== 'active' &&
    appState !== 'unknown'
  );
}

export function isAcceptedSolve(
  previous: EndlessRunState | null,
  next: EndlessRunState | null,
): boolean {
  return (
    previous !== null &&
    next !== null &&
    next.phase === 'playing' &&
    next.ordinal === previous.ordinal &&
    next.completedCount === previous.completedCount + 1 &&
    next.awardedOrdinal === previous.ordinal
  );
}

export function isAcceptedNext(
  previous: EndlessRunState | null,
  next: EndlessRunState | null,
): boolean {
  return (
    previous !== null &&
    next !== null &&
    isAwaitingNext(previous) &&
    next.phase === 'playing' &&
    next.ordinal === previous.ordinal + 1 &&
    next.pausedAtMs === null &&
    next.seed === previous.seed &&
    next.score === previous.score &&
    next.completedCount === previous.completedCount &&
    next.awardedOrdinal === previous.awardedOrdinal
  );
}

export function shouldResumeForAppState(
  run: EndlessRunState | null,
  appState: string | null | undefined,
  popupVisible: boolean,
): boolean {
  return (
    run !== null &&
    run.phase === 'playing' &&
    run.pausedAtMs !== null &&
    appState === 'active' &&
    !popupVisible
  );
}

export interface CompletionPopupState {
  readonly puzzleNumber: number;
  readonly scoreBreakdown: ScoreBreakdown;
  readonly runScore: number;
  readonly completedCount: number;
}

const ZERO_SCORE_BREAKDOWN: ScoreBreakdown = {
  basePoints: 0,
  speedBonus: 0,
  removalCount: 0,
  removalPenalty: 0,
  total: 0,
};

/**
 * Builds the popup payload from the already-scored run state. The breakdown is
 * the exact `lastScore` produced by the run reducer, so the popup never
 * recalculates points independently. The active ordinal is still the solved
 * puzzle's index while the popup is open, so display it 1-based.
 */
export function completionPopupFromRun(run: EndlessRunState): CompletionPopupState {
  return {
    puzzleNumber: run.ordinal + 1,
    scoreBreakdown: run.lastScore ?? ZERO_SCORE_BREAKDOWN,
    runScore: run.score,
    completedCount: run.completedCount,
  };
}

export function showCompletionPopup(
  popupVisibleRef: { current: boolean },
  setCompletionPopup: (popup: CompletionPopupState) => void,
  popup: CompletionPopupState,
): void {
  popupVisibleRef.current = true;
  setCompletionPopup(popup);
}

export function clearCompletionPopup(
  popupVisibleRef: { current: boolean },
  setCompletionPopup: (popup: null) => void,
): void {
  popupVisibleRef.current = false;
  setCompletionPopup(null);
}

/**
 * Identity for the shared board entrance. It only changes when the active
 * puzzle actually changes, which now happens exclusively on Next. Solving
 * keeps the completed puzzle active behind the popup, so no entrance plays
 * before the player advances. The seed and ordinal keep repeated puzzle IDs
 * distinct across ladder steps and separate runs.
 */
export function endlessBoardEntranceKey(run: EndlessRunState): string {
  return `${run.seed}:${run.ordinal}:${run.puzzle.id}`;
}

/**
 * Preserves the existing timer urgency threshold while sourcing the colors
 * from the accepted Twilight palette.
 */
export function timerValueColor(remainingMs: number): string {
  return remainingMs <= 10_000 ? twilightColors.error : twilightColors.text;
}

export interface FinalizeRunEffectParams {
  readonly run: EndlessRunState | null;
  readonly sessionId: number;
  readonly lastFinalizedSessionId: number;
  readonly enqueueRecord: (
    score: number,
  ) => PersonalBestOperation<PersonalBestOutcome>;
  readonly onFinalized: (
    sessionId: number,
    operation: PersonalBestOperation<PersonalBestOutcome>,
  ) => void;
  readonly exitRequested: boolean;
  readonly onExit: () => void;
}

export function runFinalizationEffect({
  run,
  sessionId,
  lastFinalizedSessionId,
  enqueueRecord,
  onFinalized,
  exitRequested,
  onExit,
}: FinalizeRunEffectParams): void {
  if (run === null || run.phase !== 'finished') {
    return;
  }

  if (shouldFinalizeRun(lastFinalizedSessionId, sessionId, run.phase)) {
    const operation = enqueueRecord(run.score);
    onFinalized(sessionId, operation);
  }

  if (exitRequested) {
    onExit();
  }
}

export function EndlessScreen({
  onExitToModes,
  storage = asyncStorageAdapter,
  rewardedAd = ADS_SUPPORTED ? continueRewardedAd : null,
}: EndlessScreenProps) {
  const { t } = useTranslation();
  const [run, setRun] = useState<EndlessRunState | null>(() => createRunAt(Date.now()));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [resultState, setResultState] = useState(() => createEndlessResultUiState(0));
  const [completionPopup, setCompletionPopup] = useState<CompletionPopupState | null>(null);
  const [isLeavingToModes, setIsLeavingToModes] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  /**
   * Gameplay and the run timer stay inert until the suspension lookup resolves,
   * so a restored popup can never race an already-started fresh run.
   */
  const [hydrationStatus, setHydrationStatus] = useState<'loading' | 'ready'>('loading');
  const [isSuspendingHome, setIsSuspendingHome] = useState(false);
  const [continueAdStatus, setContinueAdStatus] = useState<ContinueAdStatus>('idle');
  const continueInFlightRef = useRef(false);
  const [homeSuspendError, setHomeSuspendError] = useState(false);
  const suspensionEnabledRef = useRef(true);
  const homeNavigationRef = useRef(false);
  const runRef = useRef(run);
  const uiSounds = useUiSounds();
  const uiSoundsRef = useRef(uiSounds);
  uiSoundsRef.current = uiSounds;
  const sessionIdRef = useRef(0);
  const lastFinalizedSessionIdRef = useRef(-1);
  const mountedRef = useRef(true);
  const popupVisibleRef = useRef(false);
  const { width, height } = useWindowDimensions();

  const boardSize = Math.max(
    MIN_BOARD_SIZE,
    Math.min(width - SCREEN_HORIZONTAL_PADDING, height - CHROME_HEIGHT, MAX_BOARD_SIZE),
  );

  // Resolve a suspended between-puzzles run before any fresh run can start.
  // A failed read disables suspension writes for this session so an unreadable
  // record is never overwritten or cleared.
  useEffect(() => {
    let cancelled = false;

    const startFresh = () => {
      const now = Date.now();
      const fresh = createRunAt(now);
      runRef.current = fresh;
      setRun(fresh);
      setNowMs(now);
      setHydrationStatus('ready');
    };

    const operation = enqueueSuspendedEndlessRunLoad(storage);
    operation.promise.then(
      (result) => {
        if (cancelled || !mountedRef.current) {
          return;
        }

        if (result.status === 'loaded') {
          const restored = result.run;
          runRef.current = restored;
          setRun(restored);
          setNowMs(restored.pausedAtMs ?? Date.now());
          popupVisibleRef.current = true;
          setCompletionPopup(completionPopupFromRun(restored));
          setHasStarted(true);
          setHydrationStatus('ready');
          return;
        }

        if (result.status === 'invalid') {
          // Structurally unusable records are removed; a fresh run replaces it.
          void enqueueSuspendedEndlessRunClear(storage).promise.catch(() => {});
        } else if (result.status === 'error') {
          suspensionEnabledRef.current = false;
        }

        startFresh();
      },
      () => {
        if (cancelled || !mountedRef.current) {
          return;
        }
        suspensionEnabledRef.current = false;
        startFresh();
      },
    );

    return () => {
      cancelled = true;
    };
  }, [storage]);

  // Persist exactly the awaiting-next transition state. Every other run state
  // clears the record: fresh run, Next, Quit Run, and timeout/finish.
  useEffect(() => {
    if (hydrationStatus !== 'ready' || !suspensionEnabledRef.current || run === null) {
      return;
    }

    if (isAwaitingNext(run)) {
      void enqueueSuspendedEndlessRunSave(storage, run).promise.catch(() => {});
      return;
    }

    void enqueueSuspendedEndlessRunClear(storage).promise.catch(() => {});
  }, [hydrationStatus, run, storage]);

  const applyRun = useCallback((action: EndlessRunAction): EndlessRunState | null => {
    const current = runRef.current;
    if (current === null) {
      return null;
    }

    try {
      const next = endlessReducer(current, action);
      runRef.current = next;
      setRun(next);
      if (
        current.phase === 'playing' &&
        next.phase === 'finished' &&
        next.endReason === 'timeout'
      ) {
        uiSoundsRef.current.timeUp();
      }
      return next;
    } catch {
      runRef.current = null;
      setRun(null);
      return null;
    }
  }, []);

  const pauseIfInactive = useCallback(() => {
    if (!shouldPauseForAppState(runRef.current, AppState.currentState)) {
      return;
    }

    const pausedAtMs = Date.now();
    setNowMs(pausedAtMs);
    applyRun({ type: 'pause', nowMs: pausedAtMs });
  }, [applyRun]);

  const clearPopup = useCallback(() => {
    clearCompletionPopup(popupVisibleRef, setCompletionPopup);
  }, []);

  const showPopup = useCallback((popup: CompletionPopupState) => {
    showCompletionPopup(popupVisibleRef, setCompletionPopup, popup);
  }, []);

  const startRun = useCallback(() => {
    clearPopup();
    setContinueAdStatus('idle');
    setIsLeavingToModes(false);
    // Play Again returns straight to gameplay; the launch entrance is only for
    // the first time Endless is opened.
    setHasStarted(true);

    const nextSessionId = sessionIdRef.current + 1;
    sessionIdRef.current = nextSessionId;
    setResultState((state) => beginResultSession(state, nextSessionId));

    const now = Date.now();
    const next = createRunAt(now);
    runRef.current = next;
    setRun(next);
    setNowMs(now);
    pauseIfInactive();
  }, [clearPopup, pauseIfInactive]);

  useEffect(() => {
    mountedRef.current = true;
    const operation = enqueuePersonalBestLoad(storage);
    operation.promise.then(
      (personalBest) => {
        if (!mountedRef.current) {
          return;
        }
        setResultState((state) =>
          applyLoadSuccess(state, operation.version, personalBest),
        );
      },
      () => {
        if (!mountedRef.current) {
          return;
        }
        setResultState((state) => applyLoadFailure(state, operation.version));
      },
    );

    return () => {
      mountedRef.current = false;
    };
  }, [storage]);

  useEffect(() => {
    if (run === null || run.phase !== 'finished') {
      return;
    }

    runFinalizationEffect({
      run,
      sessionId: sessionIdRef.current,
      lastFinalizedSessionId: lastFinalizedSessionIdRef.current,
      enqueueRecord: (score) => enqueuePersonalBestRecord(storage, score),
      onFinalized: (sessionId, operation) => {
        lastFinalizedSessionIdRef.current = sessionId;
        setResultState((state) => beginResultSave(state, sessionId));

        operation.promise.then(
          (outcome) => {
            if (!mountedRef.current) {
              return;
            }
            setResultState((state) =>
              applySaveSuccess(state, sessionId, operation.version, outcome),
            );
          },
          () => {
            if (!mountedRef.current) {
              return;
            }
            setResultState((state) => applySaveFailure(state, sessionId));
          },
        );
      },
      exitRequested: isLeavingToModes,
      onExit: () => {
        // Clear the request before navigating so a re-run cannot navigate twice.
        setIsLeavingToModes(false);
        onExitToModes();
      },
    });
  }, [run, isLeavingToModes, onExitToModes, storage]);

  useEffect(() => {
    if (
      hydrationStatus !== 'ready' ||
      run === null ||
      run.phase !== 'playing' ||
      run.pausedAtMs !== null
    ) {
      return;
    }

    const tick = () => {
      const now = Date.now();
      setNowMs(now);
      applyRun({ type: 'tick', nowMs: now });
    };

    const interval = setInterval(tick, TICK_INTERVAL_MS);
    return () => clearInterval(interval);
    // Only phase and pause changes should restart the ticker, not every tick's new run object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrationStatus, run?.phase, run?.pausedAtMs, applyRun]);

  useEffect(() => {
    if (hydrationStatus !== 'ready') {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      const current = runRef.current;
      if (current === null) {
        return;
      }

      // Backgrounding while the completion popup is visible retries the same
      // suspended snapshot; the run is already paused, so no pause is needed.
      if (nextState !== 'active' && isAwaitingNext(current)) {
        if (suspensionEnabledRef.current) {
          void enqueueSuspendedEndlessRunSave(storage, current).promise.catch(() => {});
        }
        return;
      }

      if (current.phase !== 'playing') {
        return;
      }

      const now = Date.now();
      if (nextState === 'active') {
        if (!shouldResumeForAppState(current, nextState, popupVisibleRef.current)) {
          return;
        }
        setNowMs(now);
        applyRun({ type: 'resume', nowMs: now });
        return;
      }

      if (current.pausedAtMs !== null) {
        return;
      }
      setNowMs(now);
      applyRun({ type: 'pause', nowMs: now });
    });

    pauseIfInactive();
    return () => subscription.remove();
  }, [applyRun, hydrationStatus, pauseIfInactive, storage]);

  const handleRemovalCountChange = useCallback(
    (count: number) => {
      // applyRun updates runRef synchronously, so a removal committed before
      // the next timeout tick is always part of the penalty calculation.
      applyRun({ type: 'recordRemoval', count });
    },
    [applyRun],
  );

  const handleSolved = useCallback(
    (ordinal: number, rectCount: number, removalCount: number): boolean => {
      const current = runRef.current;
      if (current === null || current.phase !== 'playing') {
        return false;
      }

      const solvedAtMs = Date.now();
      setNowMs(solvedAtMs);
      const next = applyRun({
        type: 'solve',
        ordinal,
        nowMs: solvedAtMs,
        rectCount,
        removalCount,
      });
      const accepted = isAcceptedSolve(current, next);

      if (accepted && next !== null) {
        // The solve action pauses the timer and records the completed score
        // without advancing. The solved board therefore stays visible behind
        // the popup until the player explicitly chooses Next.
        setNowMs(next.pausedAtMs ?? solvedAtMs);
        showPopup(completionPopupFromRun(next));
      }

      return accepted;
    },
    [applyRun, showPopup],
  );

  const canOfferContinue = rewardedAd !== null && canContinueWithAd(run);

  // Warm up an ad as soon as the Time's Up screen can offer Continue, so the
  // button usually shows the ad without a loading wait.
  useEffect(() => {
    if (canOfferContinue && rewardedAd !== null) {
      rewardedAd.preload();
    }
  }, [canOfferContinue, rewardedAd]);

  const handleContinueWithAd = useCallback(() => {
    const atPress = runRef.current;
    if (rewardedAd === null || continueInFlightRef.current || !canContinueWithAd(atPress)) {
      return;
    }

    continueInFlightRef.current = true;
    setContinueAdStatus('loading');

    rewardedAd.show().then(
      (outcome) => {
        continueInFlightRef.current = false;
        if (!mountedRef.current) {
          return;
        }
        // Play Again or leaving during the ad replaced the run: no reward.
        if (runRef.current !== atPress) {
          setContinueAdStatus('idle');
          return;
        }
        if (outcome !== 'rewarded') {
          setContinueAdStatus(outcome === 'dismissed' ? 'dismissed' : 'unavailable');
          return;
        }

        const now = Date.now();
        const next = applyRun({ type: 'continueAfterAd', nowMs: now });
        if (next === null || next.phase !== 'playing') {
          setContinueAdStatus('unavailable');
          return;
        }

        // The continued run ends again later and must record its new score,
        // so it gets a fresh result session.
        const nextSessionId = sessionIdRef.current + 1;
        sessionIdRef.current = nextSessionId;
        setResultState((state) => beginResultSession(state, nextSessionId));
        setContinueAdStatus('idle');
        setNowMs(now);
        pauseIfInactive();
      },
      () => {
        continueInFlightRef.current = false;
        if (mountedRef.current) {
          setContinueAdStatus('unavailable');
        }
      },
    );
  }, [applyRun, pauseIfInactive, rewardedAd]);

  const handleQuit = useCallback(() => {
    if (homeNavigationRef.current) {
      return;
    }

    const current = runRef.current;
    if (current === null || current.phase !== 'playing') {
      // A duplicate press or an already-finished run must not quit again.
      return;
    }

    const quitAtMs = Date.now();
    setNowMs(quitAtMs);
    applyRun({ type: 'quit', nowMs: quitAtMs });
    clearPopup();
  }, [applyRun, clearPopup]);

  const handleNextPuzzle = useCallback(() => {
    if (homeNavigationRef.current) {
      // Home is persisting the suspended run; advancing now would race it.
      return;
    }

    const current = runRef.current;
    if (!isAwaitingNext(current)) {
      // A stale or duplicate Next press must never skip a puzzle.
      return;
    }

    const nextAtMs = Date.now();
    setNowMs(nextAtMs);
    const next = applyRun({ type: 'next', nowMs: nextAtMs });
    if (isAcceptedNext(current, next)) {
      clearPopup();
      setHomeSuspendError(false);
      if (suspensionEnabledRef.current) {
        // Advancing leaves the transition screen, so nothing may be restored.
        void enqueueSuspendedEndlessRunClear(storage).promise.catch(() => {});
      }
    }
  }, [applyRun, clearPopup, storage]);

  const handleHomeFromPopup = useCallback(() => {
    const current = runRef.current;
    if (current === null || !isAwaitingNext(current) || homeNavigationRef.current) {
      // Repeated presses must never navigate or persist twice.
      return;
    }

    if (!suspensionEnabledRef.current) {
      setHomeSuspendError(true);
      return;
    }

    homeNavigationRef.current = true;
    setIsSuspendingHome(true);
    setHomeSuspendError(false);

    // Persist the transition snapshot before leaving. Navigation happens only
    // after the write resolves so a failed save keeps the player on the popup.
    enqueueSuspendedEndlessRunSave(storage, current).promise.then(
      () => {
        if (!mountedRef.current) {
          return;
        }
        onExitToModes();
      },
      () => {
        if (!mountedRef.current) {
          return;
        }
        homeNavigationRef.current = false;
        setIsSuspendingHome(false);
        setHomeSuspendError(true);
      },
    );
  }, [onExitToModes, storage]);

  if (run === null) {
    return (
      <ScreenIntro key="endless-error">
        <View style={styles.screen} testID="endless-error-screen">
          <Text style={styles.title}>{t('mode.endless.title')}</Text>
          <Text style={styles.message}>{t('endless.unavailable')}</Text>
          <Button
            label={t('common.modes')}
            onPress={onExitToModes}
            variant="secondary"
            testID="endless-error-modes-button"
          />
        </View>
      </ScreenIntro>
    );
  }

  if (run.phase === 'finished') {
    if (isLeavingToModes) {
      return <View style={styles.screen} />;
    }

    const result = (
      <EndlessResultScreen
        endReason={run.endReason ?? 'quit'}
        score={run.score}
        completedCount={run.completedCount}
        personalBest={resultState.best}
        loadStatus={resultState.loadStatus}
        saveStatus={resultState.saveStatus}
        isNewBest={resultState.isNewBest}
        onPlayAgain={startRun}
        onExitToModes={onExitToModes}
        continueOffer={
          canOfferContinue
            ? {
                remaining: MAX_AD_CONTINUES_PER_RUN - run.adContinuesUsed,
                status: continueAdStatus,
                onContinue: handleContinueWithAd,
              }
            : null
        }
        revealContent={run.endReason === 'quit'}
      />
    );
    const quitIntro = quitResultIntroTiming(run.endReason);

    if (quitIntro === null) {
      return result;
    }

    return (
      <ScreenIntro
        key={`endless-result-${sessionIdRef.current}`}
        durationMs={quitIntro.durationMs}
        initialScale={quitIntro.initialScale}
      >
        {result}
      </ScreenIntro>
    );
  }

  const remainingMs = remainingMsAt(run, nowMs);
  const boardEntranceKey = endlessBoardEntranceKey(run);

  // The gate covers the whole gameplay surface while the suspended-run lookup
  // is unresolved. It is opaque and captures every touch, so the board, timer,
  // and Quit Run cannot be used before the run is safely established.
  const hydrationGate =
    hydrationStatus === 'ready' ? null : (
      <View
        style={styles.hydrationGate}
        testID="endless-hydration-gate"
        accessibilityViewIsModal
      >
        <ActivityIndicator color={twilightColors.primary} />
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {t('common.loading')}
        </Text>
      </View>
    );

  const gameplay = (
    <View style={styles.screen} testID="endless-game-screen">
      <Text style={styles.title}>{t('mode.endless.title')}</Text>
      <Text style={styles.subtitle}>
        {t('endless.puzzleMeta', {
          number: run.ordinal + 1,
          id: run.puzzle.id,
          width: run.puzzle.width,
          height: run.puzzle.height,
        })}
      </Text>
      <Text style={styles.personalBest}>
        {t('endless.bestLabel')}{' '}
        <Text style={styles.personalBestValue}>
          {formatPersonalBestValue(resultState.best, resultState.loadStatus, t)}
        </Text>
      </Text>

      <HudPanel style={styles.statsRow} testID="endless-stats">
        <Stat
          label={t('endless.stat.time')}
          value={formatClock(remainingMs)}
          valueColor={timerValueColor(remainingMs)}
        />
        <Stat label={t('endless.stat.score')} value={run.score} />
        <Stat label={t('endless.stat.solved')} value={run.completedCount} />
      </HudPanel>

      <EndlessPuzzle
        puzzle={run.puzzle}
        ordinal={run.ordinal}
        boardSize={boardSize}
        onSolved={handleSolved}
        onRemovalCountChange={handleRemovalCountChange}
        boardEntranceKey={boardEntranceKey}
      />

      <Button
        label={t('endless.quit')}
        onPress={handleQuit}
        variant="destructive"
        style={styles.quitButton}
        testID="endless-quit-button"
      />

      {completionPopup !== null && (
        <PuzzleCompletePopup
          puzzleNumber={completionPopup.puzzleNumber}
          scoreBreakdown={completionPopup.scoreBreakdown}
          runScore={completionPopup.runScore}
          completedCount={completionPopup.completedCount}
          personalBest={resultState.best}
          loadStatus={resultState.loadStatus}
          busy={isSuspendingHome}
          homeError={homeSuspendError}
          onNext={handleNextPuzzle}
          onHome={handleHomeFromPopup}
        />
      )}

      {hydrationGate}
    </View>
  );

  if (!hasStarted) {
    return <ScreenIntro key="endless-play">{gameplay}</ScreenIntro>;
  }

  return gameplay;
}

interface StatProps {
  readonly label: string;
  readonly value: string | number;
  readonly valueColor?: string;
}

function Stat({ label, value, valueColor = twilightColors.text }: StatProps) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { color: valueColor }]}>{value}</Text>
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
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  hydrationGate: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: twilightColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    zIndex: 1,
  },
  title: {
    ...typography.title,
    color: twilightColors.text,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.caption,
    color: twilightColors.textTertiary,
    fontSize: scaled(13),
    fontWeight: '700',
    letterSpacing: scaled(1),
    textAlign: 'center',
  },
  personalBest: {
    ...typography.caption,
    color: twilightColors.textTertiary,
    fontWeight: '600',
    textAlign: 'center',
  },
  personalBestValue: {
    color: twilightColors.primary,
    fontVariant: ['tabular-nums'],
  },
  message: {
    ...typography.body,
    color: twilightColors.textSecondary,
    textAlign: 'center',
  },
  statsRow: {
    width: '100%',
    maxWidth: scaled(460),
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: spacing.md,
  },
  stat: {
    alignItems: 'center',
    gap: scaled(2),
  },
  statLabel: {
    ...typography.label,
    color: twilightColors.textTertiary,
    fontSize: scaled(11),
    lineHeight: scaled(14),
    letterSpacing: scaled(1),
  },
  statValue: {
    ...typography.heading,
    lineHeight: scaled(24),
    fontVariant: ['tabular-nums'],
  },
  quitButton: {
    minHeight: scaled(44),
    paddingHorizontal: spacing.xxl,
  },
});
