import { endlessPuzzleAt } from '../../src/data/endlessLadder';
import { timeLimitForPuzzle } from '../../src/state/endlessDifficulty';
import {
  createEndlessRun,
  endlessReducer,
  isAwaitingNext,
  remainingMsAt,
  type EndlessRunAction,
  type EndlessRunState,
} from '../../src/state/endlessRun';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const SEED = 123;
const LIMIT_0 = 27_000;

function fresh(): EndlessRunState {
  return createEndlessRun(SEED, 0);
}

function solve(
  state: EndlessRunState,
  nowMs: number,
  rectCount = 6,
  ordinal = state.ordinal,
  removalCount = 0,
): EndlessRunState {
  return endlessReducer(state, {
    type: 'solve',
    ordinal,
    nowMs,
    rectCount,
    removalCount,
  });
}

function next(state: EndlessRunState, nowMs: number): EndlessRunState {
  return endlessReducer(state, { type: 'next', nowMs });
}

function recordRemoval(state: EndlessRunState, count: number): EndlessRunState {
  return endlessReducer(state, { type: 'recordRemoval', count });
}

describe('createEndlessRun', () => {
  it('starts on the first bundled puzzle with a fresh timer and score', () => {
    const state = fresh();
    expect(state.ordinal).toBe(0);
    expect(state.puzzle.id).toBe('4x4-001');
    expect(state.timeLimitMs).toBe(LIMIT_0);
    expect(state.deadlineMs).toBe(LIMIT_0);
    expect(state.score).toBe(0);
    expect(state.completedCount).toBe(0);
    expect(state.lastScore).toBeNull();
    expect(state.phase).toBe('playing');
    expect(state.endReason).toBeNull();
    expect(state.pausedAtMs).toBeNull();
    expect(state.awardedOrdinal).toBe(-1);
  });

  it('derives the time limit from the square size and clue count', () => {
    const state = fresh();
    expect(state.puzzle.width).toBe(state.puzzle.height);
    expect(state.timeLimitMs).toBe(
      timeLimitForPuzzle(state.puzzle.width, state.puzzle.clues.length),
    );
  });

  it('falls back to timestamp zero for non-finite start times', () => {
    expect(createEndlessRun(SEED, NaN).deadlineMs).toBe(LIMIT_0);
    expect(createEndlessRun(SEED, Infinity).deadlineMs).toBe(LIMIT_0);
  });

  it('normalizes an invalid seed', () => {
    const state = createEndlessRun(NaN, 0);
    expect(state.seed).toBe(0);
    expect(state.puzzle).toBe(endlessPuzzleAt(0, 0));
  });
});

describe('remainingMsAt', () => {
  it('reports the remaining time from the absolute deadline', () => {
    const state = fresh();
    expect(remainingMsAt(state, 0)).toBe(LIMIT_0);
    expect(remainingMsAt(state, 10_000)).toBe(17_000);
    expect(remainingMsAt(state, LIMIT_0)).toBe(0);
    expect(remainingMsAt(state, LIMIT_0 + 1)).toBe(0);
  });

  it('freezes while paused', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 5_000 });
    expect(remainingMsAt(paused, 20_000)).toBe(22_000);
  });

  it('returns zero for non-finite timestamps and finished runs', () => {
    expect(remainingMsAt(fresh(), NaN)).toBe(0);
    const finished = endlessReducer(fresh(), { type: 'quit', nowMs: 1 });
    expect(remainingMsAt(finished, 1)).toBe(0);
  });
});

describe('endlessReducer timer and solve rules', () => {
  it('does nothing on a tick before the deadline', () => {
    const state = fresh();
    expect(endlessReducer(state, { type: 'tick', nowMs: LIMIT_0 - 1 })).toBe(state);
  });

  it('times out exactly at the deadline', () => {
    const state = endlessReducer(fresh(), { type: 'tick', nowMs: LIMIT_0 });
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('timeout');
    expect(state.score).toBe(0);
  });

  it('awards base plus full speed bonus when solved immediately', () => {
    const state = solve(fresh(), 0);
    expect(state.score).toBe(900);
    expect(state.completedCount).toBe(1);
    expect(state.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 0,
      removalPenalty: 0,
      total: 900,
    });
    expect(state.awardedOrdinal).toBe(0);
    expect(state.pausedAtMs).toBe(0);
  });

  it('keeps the solved puzzle active without advancing the ladder', () => {
    const state = fresh();
    const solved = solve(state, 0);

    expect(solved.ordinal).toBe(state.ordinal);
    expect(solved.puzzle).toBe(state.puzzle);
    expect(solved.timeLimitMs).toBe(state.timeLimitMs);
    expect(solved.deadlineMs).toBe(state.deadlineMs);
  });

  it('awards half the speed bonus at half time', () => {
    const state = solve(fresh(), 13_500);
    expect(state.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 150,
      removalCount: 0,
      removalPenalty: 0,
      total: 750,
    });
  });

  it('awards no speed bonus one millisecond before the deadline', () => {
    const state = solve(fresh(), LIMIT_0 - 1);
    expect(state.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 0,
      removalCount: 0,
      removalPenalty: 0,
      total: 600,
    });
  });

  it('times out on a solve exactly at the deadline', () => {
    const state = solve(fresh(), LIMIT_0);
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('timeout');
    expect(state.score).toBe(0);
    expect(state.completedCount).toBe(0);
  });

  it('times out on a solve after the deadline', () => {
    const state = solve(fresh(), LIMIT_0 + 1);
    expect(state.endReason).toBe('timeout');
    expect(state.score).toBe(0);
  });

  it('advances to the next ladder puzzle only on an explicit next action', () => {
    const solved = solve(fresh(), 0);
    const state = next(solved, 5_000);

    expect(state.ordinal).toBe(1);
    expect(state.puzzle).toBe(endlessPuzzleAt(1, SEED));
    expect(state.timeLimitMs).toBe(
      timeLimitForPuzzle(state.puzzle.width, state.puzzle.clues.length),
    );
    expect(state.deadlineMs).toBe(5_000 + state.timeLimitMs);
    expect(state.pausedAtMs).toBeNull();
    expect(state.score).toBe(solved.score);
    expect(state.completedCount).toBe(solved.completedCount);
    expect(state.lastScore).toBe(solved.lastScore);
  });

  it('scores the passed rectangle count, not the clue count', () => {
    const state = solve(fresh(), 0, 7);
    expect(state.lastScore).toEqual({
      basePoints: 700,
      speedBonus: 350,
      removalCount: 0,
      removalPenalty: 0,
      total: 1_050,
    });
  });

  it('deducts the removal penalty passed with the solve', () => {
    const state = solve(fresh(), 0, 6, 0, 2);
    expect(state.score).toBe(700);
    expect(state.completedCount).toBe(1);
    expect(state.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 2,
      removalPenalty: 200,
      total: 700,
    });
  });

  it('keeps removal counts scoped to the puzzle being solved', () => {
    const first = solve(fresh(), 0, 6, 0, 3);
    const second = solve(next(first, 0), 0, 6, 1, 0);

    expect(first.lastScore?.removalCount).toBe(3);
    expect(first.lastScore?.removalPenalty).toBe(300);
    expect(second.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 0,
      removalPenalty: 0,
      total: 900,
    });
  });

  it('accumulates net scores across puzzles with removals', () => {
    const first = solve(fresh(), 0, 6, 0, 1);
    const second = solve(next(first, 0), 0, 5, 1, 2);

    expect(first.lastScore?.total).toBe(800);
    expect(second.lastScore?.total).toBe(550);
    expect(second.score).toBe(800 + 550);
    expect(second.completedCount).toBe(2);
  });

  it('times out on a solve with removals exactly at the deadline', () => {
    const state = solve(fresh(), LIMIT_0, 6, 0, 3);
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('timeout');
    expect(state.score).toBe(0);
    expect(state.lastScore).toBeNull();
    expect(state.completedCount).toBe(0);
  });

  it('chains consecutive solve/next cycles and accumulates score', () => {
    const first = solve(fresh(), 0);
    const second = solve(next(first, 0), 0, 5);
    expect(second.ordinal).toBe(1);
    expect(second.completedCount).toBe(2);
    expect(second.score).toBe(900 + 750);
    expect(second.awardedOrdinal).toBe(1);
  });

  it('keeps the earned score when the next puzzle times out', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const state = endlessReducer(advanced, { type: 'tick', nowMs: advanced.deadlineMs });
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('timeout');
    expect(state.score).toBe(900);
    expect(state.completedCount).toBe(1);
  });

  it('ignores a duplicate solve for an already-awarded ordinal', () => {
    const first = solve(fresh(), 0);
    const duplicate = solve(first, 0, 6, 0, 5);
    expect(duplicate).toBe(first);
  });

  it('ignores a solve for a non-current ordinal', () => {
    const state = fresh();
    expect(solve(state, 0, 6, 1)).toBe(state);
    const first = solve(state, 0);
    expect(solve(first, 0, 6, 0)).toBe(first);
    expect(solve(first, 0, 6, 2)).toBe(first);
  });

  it('ignores solves after a terminal state', () => {
    const timedOut = endlessReducer(fresh(), { type: 'tick', nowMs: LIMIT_0 });
    expect(solve(timedOut, LIMIT_0 + 1, 6, 1)).toBe(timedOut);
  });

  it('never awards points on ticks, pause, or resume', () => {
    let state = fresh();
    state = endlessReducer(state, { type: 'tick', nowMs: 100 });
    state = endlessReducer(state, { type: 'pause', nowMs: 200 });
    state = endlessReducer(state, { type: 'resume', nowMs: 300 });
    expect(state.score).toBe(0);
    expect(state.completedCount).toBe(0);
  });

  it('ignores a solve while paused', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 1_000 });
    expect(solve(paused, 2_000)).toBe(paused);
  });
});

describe('endlessReducer committed removal tracking', () => {
  it('starts with no committed removals', () => {
    expect(fresh().currentRemovalCount).toBe(0);
  });

  it('stores an absolute committed removal count', () => {
    const first = recordRemoval(fresh(), 1);
    const second = recordRemoval(first, 3);

    expect(first.currentRemovalCount).toBe(1);
    expect(second.currentRemovalCount).toBe(3);
  });

  it('ignores invalid and non-increasing counts', () => {
    const state = recordRemoval(fresh(), 2);

    for (const count of [-1, 1.5, NaN, Infinity, -Infinity, 0, 1, 2]) {
      expect(recordRemoval(state, count)).toBe(state);
    }
  });

  it('accepts removals while the run is app-paused but not after the puzzle is scored', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 1_000 });
    expect(recordRemoval(paused, 1).currentRemovalCount).toBe(1);

    const solved = solve(fresh(), 0, 6, 0, 1);
    expect(recordRemoval(solved, 2)).toBe(solved);
  });

  it('ignores removals after the run has finished', () => {
    const finished = endlessReducer(fresh(), { type: 'quit', nowMs: 1_000 });
    expect(recordRemoval(finished, 1)).toBe(finished);
  });

  it('keeps the score unchanged on a timeout with no committed removals', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const timedOut = endlessReducer(advanced, { type: 'tick', nowMs: advanced.deadlineMs });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.currentRemovalCount).toBe(0);
    expect(timedOut.score).toBe(900);
  });

  it('deducts one committed removal on a normal timer-tick timeout', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const recorded = recordRemoval(advanced, 1);
    const timedOut = endlessReducer(recorded, { type: 'tick', nowMs: advanced.deadlineMs });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(800);
  });

  it('deducts one hundred per committed removal', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const timedOut = endlessReducer(recordRemoval(advanced, 3), {
      type: 'tick',
      nowMs: advanced.deadlineMs,
    });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(600);
  });

  it('never reduces the timeout score below zero', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const timedOut = endlessReducer(recordRemoval(advanced, 10), {
      type: 'tick',
      nowMs: advanced.deadlineMs,
    });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(0);
  });

  it('does not apply the removal penalty on a manual quit', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const recorded = recordRemoval(advanced, 2);
    const quit = endlessReducer(recorded, { type: 'quit', nowMs: 100 });

    expect(quit.endReason).toBe('quit');
    expect(quit.score).toBe(900);
  });

  it('applies the penalty when resume detects the deadline passed', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const recorded = recordRemoval(advanced, 1);
    const paused = endlessReducer(recorded, { type: 'pause', nowMs: advanced.deadlineMs });
    const timedOut = endlessReducer(paused, {
      type: 'resume',
      nowMs: advanced.deadlineMs + 1_000,
    });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(800);
  });

  it('applies the penalty when a solve arrives at or after the deadline', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const recorded = recordRemoval(advanced, 2);
    const timedOut = solve(recorded, advanced.deadlineMs, 6, recorded.ordinal, 2);

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.completedCount).toBe(1);
    expect(timedOut.score).toBe(700);
    expect(timedOut.lastScore).toBe(first.lastScore);
  });

  it('floors a first-puzzle solve-at-deadline timeout at zero', () => {
    const recorded = recordRemoval(fresh(), 3);
    const timedOut = solve(recorded, LIMIT_0, 6, 0, 3);

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.completedCount).toBe(0);
    expect(timedOut.score).toBe(0);
    expect(timedOut.lastScore).toBeNull();
  });

  it('does not deduct completed-puzzle removals again at a later timeout', () => {
    const recorded = recordRemoval(fresh(), 2);
    const solved = solve(recorded, 0, 6, 0, 2);
    expect(solved.score).toBe(700);
    expect(solved.currentRemovalCount).toBe(0);

    const advanced = next(solved, 0);
    const timedOut = endlessReducer(advanced, { type: 'tick', nowMs: advanced.deadlineMs });

    expect(timedOut.endReason).toBe('timeout');
    expect(timedOut.score).toBe(700);
  });

  it('does not double count duplicate callbacks', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const once = recordRemoval(advanced, 2);
    const twice = recordRemoval(once, 2);

    expect(twice).toBe(once);

    const timedOut = endlessReducer(twice, { type: 'tick', nowMs: advanced.deadlineMs });
    expect(timedOut.score).toBe(700);
  });

  it('ignores stale lower counts after a higher count', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    const high = recordRemoval(advanced, 3);
    const stale = recordRemoval(high, 1);

    expect(stale).toBe(high);
    expect(stale.currentRemovalCount).toBe(3);
  });

  it('resets the count after a successful solve and on next', () => {
    const recorded = recordRemoval(fresh(), 2);
    const solved = solve(recorded, 0, 6, 0, 2);
    expect(solved.currentRemovalCount).toBe(0);

    const advanced = next(solved, 0);
    expect(advanced.currentRemovalCount).toBe(0);
  });

  it('keeps the existing solve scoring behavior with committed removals', () => {
    const recorded = recordRemoval(fresh(), 2);
    const solved = solve(recorded, 0, 6, 0, 2);

    expect(solved.lastScore).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 2,
      removalPenalty: 200,
      total: 700,
    });
    expect(solved.score).toBe(700);
  });

  it('does not count removals that were never reported as committed', () => {
    const first = solve(fresh(), 0);
    const advanced = next(first, 0);
    // No recordRemoval action: the removal never committed.
    const timedOut = endlessReducer(advanced, { type: 'tick', nowMs: advanced.deadlineMs });

    expect(timedOut.currentRemovalCount).toBe(0);
    expect(timedOut.score).toBe(900);
  });
});

describe('endlessReducer next action', () => {
  it('is awaiting next only after a completed solve', () => {
    const state = fresh();
    expect(isAwaitingNext(state)).toBe(false);
    expect(isAwaitingNext(solve(state, 0))).toBe(true);
    expect(isAwaitingNext(next(solve(state, 0), 0))).toBe(false);
    expect(isAwaitingNext(null)).toBe(false);
  });

  it('does nothing without a completed puzzle', () => {
    const state = fresh();
    expect(next(state, 5_000)).toBe(state);

    const manuallyPaused = endlessReducer(state, { type: 'pause', nowMs: 1_000 });
    expect(next(manuallyPaused, 5_000)).toBe(manuallyPaused);
  });

  it('advances exactly one puzzle and leaves duplicate next presses inert', () => {
    const solved = solve(fresh(), 0);
    const advanced = next(solved, 5_000);
    const duplicate = next(advanced, 5_500);

    expect(advanced.ordinal).toBe(1);
    expect(duplicate).toBe(advanced);
  });

  it('starts the new puzzle timer at the moment Next is pressed', () => {
    const solved = solve(fresh(), 0);
    const advanced = next(solved, 12_345);

    expect(advanced.pausedAtMs).toBeNull();
    expect(advanced.deadlineMs).toBe(12_345 + advanced.timeLimitMs);
    expect(remainingMsAt(advanced, 12_345)).toBe(advanced.timeLimitMs);
  });

  it('ignores non-finite timestamps and terminal runs', () => {
    const solved = solve(fresh(), 0);
    expect(next(solved, NaN)).toBe(solved);

    const timedOut = endlessReducer(fresh(), { type: 'tick', nowMs: LIMIT_0 });
    expect(next(timedOut, LIMIT_0 + 1)).toBe(timedOut);
  });
});

describe('endlessReducer pause and resume', () => {
  it('freezes the timer while paused and ignores ticks', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 5_000 });
    expect(paused.pausedAtMs).toBe(5_000);
    expect(endlessReducer(paused, { type: 'tick', nowMs: 20_000 })).toBe(paused);
    expect(remainingMsAt(paused, 20_000)).toBe(22_000);
  });

  it('shifts the deadline by the paused duration on resume', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 5_000 });
    const resumed = endlessReducer(paused, { type: 'resume', nowMs: 25_000 });
    expect(resumed.pausedAtMs).toBeNull();
    expect(resumed.deadlineMs).toBe(LIMIT_0 + 20_000);
    expect(remainingMsAt(resumed, 25_000)).toBe(22_000);
  });

  it('survives a long background duration without losing time', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 5_000 });
    const resumed = endlessReducer(paused, { type: 'resume', nowMs: 5_000_000 });
    expect(resumed.phase).toBe('playing');
    expect(remainingMsAt(resumed, 5_000_000)).toBe(22_000);
    expect(endlessReducer(resumed, { type: 'tick', nowMs: 5_021_999 }).phase).toBe('playing');
    expect(endlessReducer(resumed, { type: 'tick', nowMs: 5_022_000 }).endReason).toBe('timeout');
  });

  it('times out on resume when the frozen remaining time had already elapsed', () => {
    const pausedAtDeadline = endlessReducer(fresh(), { type: 'pause', nowMs: LIMIT_0 });
    const state = endlessReducer(pausedAtDeadline, { type: 'resume', nowMs: LIMIT_0 + 1_000 });
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('timeout');
    expect(state.score).toBe(0);
  });

  it('never extends the deadline when time runs backwards', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 5_000 });
    const resumed = endlessReducer(paused, { type: 'resume', nowMs: 1_000 });
    expect(resumed.deadlineMs).toBe(LIMIT_0);
  });

  it('ignores duplicate pauses and resumes when not paused', () => {
    const paused = endlessReducer(fresh(), { type: 'pause', nowMs: 5_000 });
    expect(endlessReducer(paused, { type: 'pause', nowMs: 6_000 })).toBe(paused);
    const state = fresh();
    expect(endlessReducer(state, { type: 'resume', nowMs: 1_000 })).toBe(state);
    const resumed = endlessReducer(paused, { type: 'resume', nowMs: 6_000 });
    expect(endlessReducer(resumed, { type: 'resume', nowMs: 7_000 })).toBe(resumed);
  });
});

describe('endlessReducer quit and defensive input', () => {
  it('quits without scoring the incomplete puzzle', () => {
    const state = endlessReducer(fresh(), { type: 'quit', nowMs: 1_000 });
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('quit');
    expect(state.score).toBe(0);
    expect(state.completedCount).toBe(0);
  });

  it('preserves already-earned score on quit', () => {
    const first = solve(fresh(), 0);
    const state = endlessReducer(first, { type: 'quit', nowMs: 100 });
    expect(state.phase).toBe('finished');
    expect(state.endReason).toBe('quit');
    expect(state.score).toBe(900);
    expect(state.completedCount).toBe(1);
  });

  it('ignores non-finite timestamps', () => {
    const state = fresh();
    expect(endlessReducer(state, { type: 'tick', nowMs: NaN })).toBe(state);
    expect(endlessReducer(state, { type: 'pause', nowMs: Infinity })).toBe(state);
    expect(endlessReducer(state, { type: 'quit', nowMs: NaN })).toBe(state);
    expect(solve(state, NaN)).toBe(state);
    const paused = endlessReducer(state, { type: 'pause', nowMs: 1 });
    expect(endlessReducer(paused, { type: 'resume', nowMs: NaN })).toBe(paused);
  });

  it('ignores invalid rectangle counts without advancing', () => {
    const state = fresh();
    for (const rectCount of [0, -1, 1.5, NaN, Infinity]) {
      expect(solve(state, 0, rectCount)).toBe(state);
    }
  });

  it('ignores invalid removal counts without advancing or scoring', () => {
    const state = fresh();
    for (const removalCount of [-1, 1.5, NaN, Infinity, -Infinity]) {
      const next = endlessReducer(state, {
        type: 'solve',
        ordinal: state.ordinal,
        nowMs: 0,
        rectCount: 6,
        removalCount,
      });
      expect(next).toBe(state);
      expect(next.score).toBe(0);
      expect(next.completedCount).toBe(0);
      expect(next.lastScore).toBeNull();
    }
  });

  it('ignores non-current ordinals defensively', () => {
    const state = fresh();
    expect(
      endlessReducer(state, {
        type: 'solve',
        ordinal: NaN,
        nowMs: 0,
        rectCount: 6,
        removalCount: 0,
      }),
    ).toBe(state);
    expect(
      endlessReducer(state, {
        type: 'solve',
        ordinal: Infinity,
        nowMs: 0,
        rectCount: 6,
        removalCount: 0,
      }),
    ).toBe(state);
  });

  it('treats an unknown action as a no-op, including board restart', () => {
    const state = fresh();
    const restart = { type: 'restart' } as unknown as EndlessRunAction;
    expect(endlessReducer(state, restart)).toBe(state);
  });
});
