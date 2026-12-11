import { endlessPuzzleAt, normalizeEndlessSeed, squareTier } from '../data/endlessLadder';
import type { Puzzle } from '../domain/types';
import { MAX_AD_CONTINUES_PER_RUN } from '../ads/adConfig';
import { timeLimitForPuzzle } from './endlessDifficulty';
import {
  computeScore,
  REMOVAL_PENALTY_POINTS,
  type ScoreBreakdown,
} from './endlessScore';

export type EndlessPhase = 'playing' | 'finished';
export type EndlessEndReason = 'timeout' | 'quit';

export interface EndlessRunState {
  readonly seed: number;
  readonly ordinal: number;
  readonly puzzle: Puzzle;
  readonly timeLimitMs: number;
  readonly deadlineMs: number;
  readonly score: number;
  readonly currentRemovalCount: number;
  readonly completedCount: number;
  readonly lastScore: ScoreBreakdown | null;
  readonly phase: EndlessPhase;
  readonly endReason: EndlessEndReason | null;
  readonly pausedAtMs: number | null;
  readonly awardedOrdinal: number;
  /** How many times this run was continued after a timeout via a rewarded ad. */
  readonly adContinuesUsed: number;
}

export type EndlessRunAction =
  | {
      readonly type: 'solve';
      readonly ordinal: number;
      readonly nowMs: number;
      readonly rectCount: number;
      readonly removalCount: number;
    }
  | { readonly type: 'recordRemoval'; readonly count: number }
  | { readonly type: 'next'; readonly nowMs: number }
  | { readonly type: 'tick'; readonly nowMs: number }
  | { readonly type: 'pause'; readonly nowMs: number }
  | { readonly type: 'resume'; readonly nowMs: number }
  | { readonly type: 'quit'; readonly nowMs: number }
  | { readonly type: 'continueAfterAd'; readonly nowMs: number };

function isFiniteTime(value: number): boolean {
  return Number.isFinite(value);
}

function isPositiveInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value >= 0;
}

function limitFor(puzzle: Puzzle): number {
  const size = squareTier(puzzle);
  const limit = timeLimitForPuzzle(size, puzzle.clues.length);
  if (limit === null) {
    throw new RangeError(`Unsupported endless puzzle "${puzzle.id}".`);
  }
  return limit;
}

export function createEndlessRun(seed: number, startMs: number): EndlessRunState {
  const normalizedSeed = normalizeEndlessSeed(seed);
  const start = isFiniteTime(startMs) ? startMs : 0;
  const puzzle = endlessPuzzleAt(0, normalizedSeed);
  const timeLimitMs = limitFor(puzzle);

  return {
    seed: normalizedSeed,
    ordinal: 0,
    puzzle,
    timeLimitMs,
    deadlineMs: start + timeLimitMs,
    score: 0,
    currentRemovalCount: 0,
    completedCount: 0,
    lastScore: null,
    phase: 'playing',
    endReason: null,
    pausedAtMs: null,
    awardedOrdinal: -1,
    adContinuesUsed: 0,
  };
}

export function remainingMsAt(state: EndlessRunState, nowMs: number): number {
  if (state.phase === 'finished') {
    return 0;
  }
  const reference = state.pausedAtMs ?? nowMs;
  if (!isFiniteTime(reference)) {
    return 0;
  }
  return Math.max(0, state.deadlineMs - reference);
}

function finish(state: EndlessRunState, reason: EndlessEndReason): EndlessRunState {
  // Only a timeout charges the in-progress puzzle's committed removals. A
  // manual quit ends the run without applying that penalty. The cap keeps the
  // final score at or above zero.
  const removalPenalty =
    reason === 'timeout'
      ? Math.min(state.currentRemovalCount * REMOVAL_PENALTY_POINTS, state.score)
      : 0;

  return {
    ...state,
    phase: 'finished',
    endReason: reason,
    pausedAtMs: null,
    score: state.score - removalPenalty,
  };
}

/**
 * True while a scored puzzle is paused behind the completion popup. This is the
 * only state from which the explicit Next action may advance the ladder.
 */
export function isAwaitingNext(state: EndlessRunState | null): boolean {
  return (
    state !== null &&
    state.phase === 'playing' &&
    state.pausedAtMs !== null &&
    state.awardedOrdinal === state.ordinal
  );
}

/**
 * True when a timed-out run may still be continued by watching a rewarded ad.
 * A manual quit can never be continued.
 */
export function canContinueWithAd(
  state: EndlessRunState | null,
  maxContinues: number = MAX_AD_CONTINUES_PER_RUN,
): boolean {
  return (
    state !== null &&
    state.phase === 'finished' &&
    state.endReason === 'timeout' &&
    state.adContinuesUsed < maxContinues
  );
}

function advanceTo(state: EndlessRunState, ordinal: number, nowMs: number): EndlessRunState {
  const puzzle = endlessPuzzleAt(ordinal, state.seed);
  const timeLimitMs = limitFor(puzzle);
  return {
    ...state,
    ordinal,
    puzzle,
    timeLimitMs,
    deadlineMs: nowMs + timeLimitMs,
    currentRemovalCount: 0,
    pausedAtMs: null,
  };
}

// A board restart is handled by gameReducer and is not an endless run action:
// it must never refill the timer or change score/completedCount.
export function endlessReducer(state: EndlessRunState, action: EndlessRunAction): EndlessRunState {
  switch (action.type) {
    case 'recordRemoval': {
      if (state.phase !== 'playing') {
        return state;
      }
      // A scored puzzle has already had its removal penalty applied by
      // computeScore. A late callback must never charge it a second time.
      if (state.awardedOrdinal === state.ordinal) {
        return state;
      }
      if (!isNonNegativeInteger(action.count)) {
        return state;
      }
      // Absolute, monotonic count: duplicate or stale lower callbacks cannot
      // reduce the authoritative count.
      if (action.count <= state.currentRemovalCount) {
        return state;
      }
      return { ...state, currentRemovalCount: action.count };
    }

    case 'tick': {
      if (state.phase !== 'playing' || state.pausedAtMs !== null) {
        return state;
      }
      if (!isFiniteTime(action.nowMs)) {
        return state;
      }
      return action.nowMs >= state.deadlineMs ? finish(state, 'timeout') : state;
    }

    case 'pause': {
      if (state.phase !== 'playing' || state.pausedAtMs !== null || !isFiniteTime(action.nowMs)) {
        return state;
      }
      return { ...state, pausedAtMs: action.nowMs };
    }

    case 'resume': {
      if (state.phase !== 'playing' || state.pausedAtMs === null || !isFiniteTime(action.nowMs)) {
        return state;
      }
      const elapsed = Math.max(0, action.nowMs - state.pausedAtMs);
      const deadlineMs = state.deadlineMs + elapsed;
      if (action.nowMs >= deadlineMs) {
        return finish({ ...state, deadlineMs }, 'timeout');
      }
      return { ...state, pausedAtMs: null, deadlineMs };
    }

    case 'quit': {
      if (state.phase !== 'playing' || !isFiniteTime(action.nowMs)) {
        return state;
      }
      return finish(state, 'quit');
    }

    case 'solve': {
      if (state.phase !== 'playing' || state.pausedAtMs !== null) {
        return state;
      }
      if (!isFiniteTime(action.nowMs) || action.ordinal !== state.ordinal) {
        return state;
      }
      if (action.ordinal <= state.awardedOrdinal) {
        return state;
      }
      if (action.nowMs >= state.deadlineMs) {
        return finish(state, 'timeout');
      }
      if (!isPositiveInteger(action.rectCount)) {
        return state;
      }
      if (!isNonNegativeInteger(action.removalCount)) {
        return state;
      }

      const breakdown = computeScore({
        rectCount: action.rectCount,
        remainingMs: state.deadlineMs - action.nowMs,
        timeLimitMs: state.timeLimitMs,
        removalCount: action.removalCount,
      });

      // Record the completion but keep the solved puzzle active. The next
      // puzzle is only selected by an explicit Next action, so the completed
      // board stays visible behind the popup and the entrance plays once.
      return {
        ...state,
        score: state.score + breakdown.total,
        // computeScore already applied this puzzle's penalty. Start the next
        // puzzle with a clean count so a later timeout cannot deduct it again.
        currentRemovalCount: 0,
        completedCount: state.completedCount + 1,
        lastScore: breakdown,
        awardedOrdinal: state.ordinal,
        pausedAtMs: action.nowMs,
      };
    }

    case 'next': {
      if (!isAwaitingNext(state) || !isFiniteTime(action.nowMs)) {
        return state;
      }

      return advanceTo(state, state.ordinal + 1, action.nowMs);
    }

    case 'continueAfterAd': {
      if (!canContinueWithAd(state) || !isFiniteTime(action.nowMs)) {
        return state;
      }
      // The reward skips the puzzle that ran out of time: the run resumes on
      // the next puzzle with a full timer. Score and solved count carry over;
      // the timed-out puzzle's removal penalty stays applied.
      return {
        ...advanceTo(state, state.ordinal + 1, action.nowMs),
        phase: 'playing',
        endReason: null,
        adContinuesUsed: state.adContinuesUsed + 1,
      };
    }

    default:
      return state;
  }
}
