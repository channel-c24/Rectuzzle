jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import { createEndlessRun, endlessReducer } from '../../src/state/endlessRun';
import type { PersonalBestOutcome } from '../../src/storage/personalBest';
import type { PersonalBestOperation } from '../../src/storage/personalBestQueue';
import {
  clearCompletionPopup,
  completionPopupFromRun,
  isAcceptedNext,
  isAcceptedSolve,
  runFinalizationEffect,
  shouldPauseForAppState,
  shouldResumeForAppState,
  showCompletionPopup,
  type CompletionPopupState,
} from '../../src/ui/EndlessScreen';

const SEED = 123;
const run = createEndlessRun(SEED, 0);

describe('shouldPauseForAppState', () => {
  it('pauses a playing, unpaused run when the app is inactive or backgrounded', () => {
    expect(shouldPauseForAppState(run, 'inactive')).toBe(true);
    expect(shouldPauseForAppState(run, 'background')).toBe(true);
  });

  it('does not pause an active, unknown, finished, paused, or missing run', () => {
    expect(shouldPauseForAppState(run, 'active')).toBe(false);
    expect(shouldPauseForAppState(run, 'unknown')).toBe(false);
    expect(shouldPauseForAppState(run, null)).toBe(false);
    expect(shouldPauseForAppState(run, undefined)).toBe(false);
    expect(shouldPauseForAppState(null, 'background')).toBe(false);

    const paused = endlessReducer(run, { type: 'pause', nowMs: 1_000 });
    expect(shouldPauseForAppState(paused, 'background')).toBe(false);

    const finished = endlessReducer(run, { type: 'quit', nowMs: 1_000 });
    expect(shouldPauseForAppState(finished, 'background')).toBe(false);
  });
});

describe('shouldResumeForAppState', () => {
  const paused = endlessReducer(run, { type: 'pause', nowMs: 1_000 });

  it('resumes a paused run when the app becomes active and no popup is visible', () => {
    expect(shouldResumeForAppState(paused, 'active', false)).toBe(true);
  });

  it('does not resume a paused run while the completion popup is visible', () => {
    expect(shouldResumeForAppState(paused, 'active', true)).toBe(false);
  });

  it('does not resume an unpaused, finished, or missing run', () => {
    const finished = endlessReducer(run, { type: 'quit', nowMs: 1_000 });

    expect(shouldResumeForAppState(run, 'active', false)).toBe(false);
    expect(shouldResumeForAppState(finished, 'active', false)).toBe(false);
    expect(shouldResumeForAppState(null, 'active', false)).toBe(false);
  });

  it('only resumes when the app is active', () => {
    expect(shouldResumeForAppState(paused, 'background', false)).toBe(false);
    expect(shouldResumeForAppState(paused, 'inactive', false)).toBe(false);
    expect(shouldResumeForAppState(paused, 'unknown', false)).toBe(false);
    expect(shouldResumeForAppState(paused, null, false)).toBe(false);
  });
});

describe('completion popup visibility', () => {
  const popup: CompletionPopupState = {
    puzzleNumber: 1,
    scoreBreakdown: {
      basePoints: 100,
      speedBonus: 50,
      removalCount: 0,
      removalPenalty: 0,
      total: 150,
    },
    runScore: 150,
    completedCount: 1,
  };

  it('keeps the popup state and visibility ref synchronized when opening and clearing', () => {
    const popupVisibleRef = { current: false };
    const setPopup = jest.fn();

    showCompletionPopup(popupVisibleRef, setPopup, popup);
    expect(popupVisibleRef.current).toBe(true);
    expect(setPopup).toHaveBeenCalledWith(popup);

    clearCompletionPopup(popupVisibleRef, setPopup);
    expect(popupVisibleRef.current).toBe(false);
    expect(setPopup).toHaveBeenLastCalledWith(null);
  });

  it('clears a stale visible popup for a new run and for quit without resuming the timer', () => {
    const popupVisibleRef = { current: true };
    const setPopup = jest.fn();
    const paused = endlessReducer(run, { type: 'pause', nowMs: 1_000 });
    const finished = endlessReducer(paused, { type: 'quit', nowMs: 1_000 });

    clearCompletionPopup(popupVisibleRef, setPopup);
    expect(popupVisibleRef.current).toBe(false);
    expect(setPopup).toHaveBeenCalledWith(null);

    const nextRun = createEndlessRun(SEED, 2_000);
    expect(shouldResumeForAppState(nextRun, 'active', popupVisibleRef.current)).toBe(false);
    expect(shouldResumeForAppState(finished, 'active', popupVisibleRef.current)).toBe(false);
  });
});

describe('completionPopupFromRun', () => {
  function solve(
    state: ReturnType<typeof createEndlessRun>,
    rectCount: number,
    removalCount: number,
  ): ReturnType<typeof createEndlessRun> {
    return endlessReducer(state, {
      type: 'solve',
      ordinal: state.ordinal,
      nowMs: 0,
      rectCount,
      removalCount,
    });
  }

  function advance(state: ReturnType<typeof createEndlessRun>): ReturnType<typeof createEndlessRun> {
    return endlessReducer(state, { type: 'next', nowMs: 0 });
  }

  it('uses the exact scored breakdown and cumulative run score without recalculating', () => {
    const solved = solve(run, 6, 2);
    const popup = completionPopupFromRun(solved);

    expect(solved.ordinal).toBe(run.ordinal);
    expect(popup.puzzleNumber).toBe(1);
    expect(popup.scoreBreakdown).toBe(solved.lastScore);
    expect(popup.scoreBreakdown).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 2,
      removalPenalty: 200,
      total: 700,
    });
    expect(popup.runScore).toBe(700);
    expect(popup.completedCount).toBe(1);
  });

  it('reports the cumulative run score across several puzzles', () => {
    const first = solve(run, 6, 0);
    const second = solve(advance(first), 5, 1);
    const popup = completionPopupFromRun(second);

    expect(second.ordinal).toBe(1);
    expect(popup.puzzleNumber).toBe(2);
    expect(popup.scoreBreakdown).toBe(second.lastScore);
    expect(popup.scoreBreakdown).toEqual({
      basePoints: 500,
      speedBonus: 250,
      removalCount: 1,
      removalPenalty: 100,
      total: 650,
    });
    expect(popup.runScore).toBe(first.score + 650);
    expect(popup.completedCount).toBe(2);
  });

  it('uses a zero breakdown defensively when no score exists yet', () => {
    const popup = completionPopupFromRun(run);

    expect(popup.puzzleNumber).toBe(1);
    expect(popup.scoreBreakdown).toEqual({
      basePoints: 0,
      speedBonus: 0,
      removalCount: 0,
      removalPenalty: 0,
      total: 0,
    });
    expect(popup.runScore).toBe(0);
    expect(popup.completedCount).toBe(0);
  });
});

describe('runFinalizationEffect', () => {
  function finishedRun() {
    const solved = endlessReducer(run, {
      type: 'solve',
      ordinal: run.ordinal,
      nowMs: 0,
      rectCount: 6,
      removalCount: 0,
    });
    return endlessReducer(solved, { type: 'quit', nowMs: 100 });
  }

  const operation: PersonalBestOperation<PersonalBestOutcome> = {
    version: 7,
    promise: Promise.resolve({
      personalBest: { bestScore: 100 },
      isNewBest: true,
    }),
  };

  it('enqueues the personal-best record once before navigating home', () => {
    const finished = finishedRun();
    const calls: string[] = [];
    let lastFinalizedSessionId = -1;

    runFinalizationEffect({
      run: finished,
      sessionId: 0,
      lastFinalizedSessionId,
      enqueueRecord: (score) => {
        calls.push(`enqueue:${score}`);
        return operation;
      },
      onFinalized: (sessionId, finalizedOperation) => {
        lastFinalizedSessionId = sessionId;
        calls.push(`finalize:${sessionId}:${finalizedOperation.version}`);
      },
      exitRequested: true,
      onExit: () => calls.push('exit'),
    });

    expect(calls).toEqual([`enqueue:${finished.score}`, 'finalize:0:7', 'exit']);
    expect(lastFinalizedSessionId).toBe(0);
    expect(finished.completedCount).toBe(1);
    expect(finished.score).toBeGreaterThan(0);
  });

  it('enqueues the corrected timeout score after committed removal penalties', () => {
    const solved = endlessReducer(run, {
      type: 'solve',
      ordinal: run.ordinal,
      nowMs: 0,
      rectCount: 6,
      removalCount: 0,
    });
    const advanced = endlessReducer(solved, { type: 'next', nowMs: 0 });
    const recorded = endlessReducer(advanced, { type: 'recordRemoval', count: 2 });
    const timedOut = endlessReducer(recorded, {
      type: 'tick',
      nowMs: advanced.deadlineMs,
    });

    const scores: number[] = [];
    runFinalizationEffect({
      run: timedOut,
      sessionId: 1,
      lastFinalizedSessionId: -1,
      enqueueRecord: (score) => {
        scores.push(score);
        return operation;
      },
      onFinalized: () => undefined,
      exitRequested: false,
      onExit: () => undefined,
    });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(700);
    expect(scores).toEqual([700]);
  });

  it('keeps the existing finalization guard authoritative while exiting once', () => {
    const finished = finishedRun();
    const calls: string[] = [];
    const params = {
      run: finished,
      sessionId: 0,
      lastFinalizedSessionId: 0,
      enqueueRecord: () => {
        calls.push('enqueue');
        return operation;
      },
      onFinalized: () => calls.push('finalize'),
      onExit: () => calls.push('exit'),
    };

    runFinalizationEffect({ ...params, exitRequested: true });
    runFinalizationEffect({ ...params, exitRequested: false });

    expect(calls).toEqual(['exit']);
  });

  it('does not navigate when exit is not requested', () => {
    const finished = finishedRun();
    const calls: string[] = [];

    runFinalizationEffect({
      run: finished,
      sessionId: 0,
      lastFinalizedSessionId: -1,
      enqueueRecord: () => {
        calls.push('enqueue');
        return operation;
      },
      onFinalized: () => calls.push('finalize'),
      exitRequested: false,
      onExit: () => calls.push('exit'),
    });

    expect(calls).toEqual(['enqueue', 'finalize']);
  });

  it('does nothing for a run that is not finished', () => {
    const calls: string[] = [];

    runFinalizationEffect({
      run,
      sessionId: 0,
      lastFinalizedSessionId: -1,
      enqueueRecord: () => {
        calls.push('enqueue');
        return operation;
      },
      onFinalized: () => calls.push('finalize'),
      exitRequested: true,
      onExit: () => calls.push('exit'),
    });

    expect(calls).toEqual([]);
  });
});

describe('isAcceptedSolve', () => {
  it('accepts only a solve that advances the current run exactly once', () => {
    const solved = endlessReducer(run, {
      type: 'solve',
      ordinal: run.ordinal,
      nowMs: 0,
      rectCount: 6,
      removalCount: 0,
    });

    const duplicate = endlessReducer(solved, {
      type: 'solve',
      ordinal: run.ordinal,
      nowMs: 0,
      rectCount: 6,
      removalCount: 0,
    });

    expect(solved.ordinal).toBe(run.ordinal);
    expect(solved.awardedOrdinal).toBe(run.ordinal);
    expect(solved.completedCount).toBe(run.completedCount + 1);
    expect(isAcceptedSolve(run, solved)).toBe(true);
    expect(duplicate).toBe(solved);
    expect(isAcceptedSolve(solved, duplicate)).toBe(false);
  });

  it('rejects a solve while paused', () => {
    const paused = endlessReducer(run, { type: 'pause', nowMs: 1_000 });
    const rejected = endlessReducer(paused, {
      type: 'solve',
      ordinal: paused.ordinal,
      nowMs: 2_000,
      rectCount: 6,
      removalCount: 0,
    });

    expect(rejected).toBe(paused);
    expect(isAcceptedSolve(paused, rejected)).toBe(false);
  });

  it('rejects a solve at the deadline and a missing state', () => {
    const timedOut = endlessReducer(run, {
      type: 'solve',
      ordinal: run.ordinal,
      nowMs: run.deadlineMs,
      rectCount: 6,
      removalCount: 0,
    });

    expect(timedOut.phase).toBe('finished');
    expect(isAcceptedSolve(run, timedOut)).toBe(false);
    expect(isAcceptedSolve(run, null)).toBe(false);
    expect(isAcceptedSolve(null, run)).toBe(false);
  });
});

describe('isAcceptedNext', () => {
  function solve(state: ReturnType<typeof createEndlessRun>): ReturnType<typeof createEndlessRun> {
    return endlessReducer(state, {
      type: 'solve',
      ordinal: state.ordinal,
      nowMs: 0,
      rectCount: 6,
      removalCount: 0,
    });
  }

  it('accepts only an explicit next from a completed, paused puzzle', () => {
    const solved = solve(run);
    const advanced = endlessReducer(solved, { type: 'next', nowMs: 1_000 });
    const duplicate = endlessReducer(advanced, { type: 'next', nowMs: 1_500 });

    expect(isAcceptedNext(solved, advanced)).toBe(true);
    expect(advanced.ordinal).toBe(solved.ordinal + 1);
    expect(duplicate).toBe(advanced);
    expect(isAcceptedNext(advanced, duplicate)).toBe(false);
  });

  it('rejects next without a solved puzzle, a missing state, or a paused-only state', () => {
    const paused = endlessReducer(run, { type: 'pause', nowMs: 1_000 });
    const nextFromPaused = endlessReducer(paused, { type: 'next', nowMs: 2_000 });
    const nextFromFresh = endlessReducer(run, { type: 'next', nowMs: 2_000 });

    expect(nextFromPaused).toBe(paused);
    expect(nextFromFresh).toBe(run);
    expect(isAcceptedNext(run, nextFromFresh)).toBe(false);
    expect(isAcceptedNext(null, run)).toBe(false);
    expect(isAcceptedNext(run, null)).toBe(false);
  });
});

describe('completion popup flow', () => {
  const LIMIT_0 = 27_000;

  function fresh(): ReturnType<typeof createEndlessRun> {
    return createEndlessRun(SEED, 0);
  }

  function solve(
    state: ReturnType<typeof createEndlessRun>,
    nowMs: number,
    rectCount = 6,
    ordinal = state.ordinal,
    removalCount = 0,
  ): ReturnType<typeof createEndlessRun> {
    return endlessReducer(state, {
      type: 'solve',
      ordinal,
      nowMs,
      rectCount,
      removalCount,
    });
  }

  it('solve records completion without advancing the active puzzle', () => {
    const state = fresh();
    const solved = solve(state, 0);
    expect(solved.ordinal).toBe(state.ordinal);
    expect(solved.puzzle).toBe(state.puzzle);
    expect(solved.deadlineMs).toBe(state.deadlineMs);
    expect(solved.pausedAtMs).toBe(0);
    expect(solved.completedCount).toBe(1);
    expect(solved.lastScore).not.toBeNull();
  });

  it('records the removal penalty in the completed puzzle score', () => {
    const state = fresh();
    const solved = solve(state, 0, 6, state.ordinal, 2);
    expect(solved.score).toBe(700);
    expect(solved.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 2,
      removalPenalty: 200,
      total: 700,
    });
  });

  it('solve pauses the timer behind the popup', () => {
    const solved = solve(fresh(), 0);
    expect(solved.pausedAtMs).toBe(0);
    expect(endlessReducer(solved, { type: 'tick', nowMs: 100_000 })).toBe(solved);
  });

  it('next advances one puzzle and starts a fresh deadline', () => {
    const solved = solve(fresh(), 0);
    const advanced = endlessReducer(solved, { type: 'next', nowMs: 5_000 });
    expect(advanced.ordinal).toBe(solved.ordinal + 1);
    expect(advanced.pausedAtMs).toBeNull();
    expect(advanced.deadlineMs).toBe(5_000 + advanced.timeLimitMs);
    expect(advanced.score).toBe(solved.score);
    expect(advanced.completedCount).toBe(solved.completedCount);
  });

  it('quit after solve preserves score and completed count', () => {
    const solved = solve(fresh(), 0);
    const quit = endlessReducer(solved, { type: 'quit', nowMs: 100 });
    expect(quit.phase).toBe('finished');
    expect(quit.endReason).toBe('quit');
    expect(quit.score).toBe(solved.score);
    expect(quit.completedCount).toBe(1);
  });

  it('timeout on the next puzzle preserves the earned score and completed count', () => {
    const solved = solve(fresh(), 0);
    const advanced = endlessReducer(solved, { type: 'next', nowMs: 0 });
    const timedOut = endlessReducer(advanced, { type: 'tick', nowMs: advanced.deadlineMs });
    expect(timedOut.phase).toBe('finished');
    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(solved.score);
    expect(timedOut.completedCount).toBe(1);
  });

  it('multiple solve/next cycles chain correctly with pause/resume', () => {
    const first = solve(fresh(), 0);
    const advanced = endlessReducer(first, { type: 'next', nowMs: 100 });
    const paused = endlessReducer(advanced, { type: 'pause', nowMs: 200 });
    const resumed = endlessReducer(paused, { type: 'resume', nowMs: 300 });
    const second = solve(resumed, 300, 5);
    expect(second.ordinal).toBe(1);
    expect(second.completedCount).toBe(2);
    expect(second.score).toBe(first.score + second.lastScore!.total);
  });
});
