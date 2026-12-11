import { PUZZLES } from '../../src/data';
import { validatePartition } from '../../src/domain/rules';
import { createInitialState, gameReducer } from '../../src/state/gameReducer';
import {
  POINTS_PER_RECT,
  REMOVAL_PENALTY_POINTS,
  SPEED_BONUS_RATIO,
  computeScore,
} from '../../src/state/endlessScore';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const FULL_TIME = {
  rectCount: 6,
  remainingMs: 27_000,
  timeLimitMs: 27_000,
  removalCount: 0,
};

const ZERO_BREAKDOWN = {
  basePoints: 0,
  speedBonus: 0,
  removalCount: 0,
  removalPenalty: 0,
  total: 0,
};

describe('computeScore', () => {
  it('uses the approved constants', () => {
    expect(POINTS_PER_RECT).toBe(100);
    expect(SPEED_BONUS_RATIO).toBe(0.5);
    expect(REMOVAL_PENALTY_POINTS).toBe(100);
  });

  it('adds the full speed bonus when no time was used', () => {
    expect(computeScore(FULL_TIME)).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 0,
      removalPenalty: 0,
      total: 900,
    });
  });

  it('adds half the speed bonus when half the time remains', () => {
    expect(computeScore({ ...FULL_TIME, remainingMs: 13_500 })).toEqual({
      basePoints: 600,
      speedBonus: 150,
      removalCount: 0,
      removalPenalty: 0,
      total: 750,
    });
  });

  it('awards no speed bonus at zero remaining time', () => {
    expect(computeScore({ ...FULL_TIME, remainingMs: 0 })).toEqual({
      basePoints: 600,
      speedBonus: 0,
      removalCount: 0,
      removalPenalty: 0,
      total: 600,
    });
  });

  it('clamps remaining time above the limit to the full bonus', () => {
    expect(computeScore({ ...FULL_TIME, remainingMs: 999_999 })).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 0,
      removalPenalty: 0,
      total: 900,
    });
  });

  it('clamps negative remaining time to no bonus', () => {
    expect(computeScore({ ...FULL_TIME, remainingMs: -5_000 }).speedBonus).toBe(0);
  });

  it('floors the speed bonus deterministically', () => {
    const input = { rectCount: 5, remainingMs: 1_000, timeLimitMs: 3_000, removalCount: 0 };
    const expected = {
      basePoints: 500,
      speedBonus: 83,
      removalCount: 0,
      removalPenalty: 0,
      total: 583,
    };
    expect(computeScore(input)).toEqual(expected);
    expect(computeScore(input)).toEqual(computeScore(input));
  });

  it('deducts exactly 100 points for one removal', () => {
    expect(computeScore({ ...FULL_TIME, removalCount: 1 })).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 1,
      removalPenalty: 100,
      total: 800,
    });
  });

  it('combines a partial speed bonus with a removal penalty', () => {
    expect(
      computeScore({ ...FULL_TIME, remainingMs: 13_500, removalCount: 1 }),
    ).toEqual({
      basePoints: 600,
      speedBonus: 150,
      removalCount: 1,
      removalPenalty: 100,
      total: 650,
    });
  });

  it('deducts 100 points for every repeated removal independently', () => {
    expect(computeScore({ ...FULL_TIME, removalCount: 2 }).total).toBe(700);
    expect(computeScore({ ...FULL_TIME, removalCount: 3 })).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 3,
      removalPenalty: 300,
      total: 600,
    });
  });

  it('caps the removal penalty so the final score cannot go below zero', () => {
    expect(computeScore({ ...FULL_TIME, removalCount: 9 })).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 9,
      removalPenalty: 900,
      total: 0,
    });
    expect(computeScore({ ...FULL_TIME, removalCount: 20 })).toEqual({
      basePoints: 600,
      speedBonus: 300,
      removalCount: 20,
      removalPenalty: 900,
      total: 0,
    });
    expect(
      computeScore({ rectCount: 1, remainingMs: 0, timeLimitMs: 27_000, removalCount: 2 }),
    ).toEqual({
      basePoints: 100,
      speedBonus: 0,
      removalCount: 2,
      removalPenalty: 100,
      total: 0,
    });
  });

  it('keeps base points and speed bonus unchanged by removals', () => {
    const withoutRemovals = computeScore({ ...FULL_TIME, removalCount: 0 });
    const withRemovals = computeScore({ ...FULL_TIME, removalCount: 4 });

    expect(withRemovals.basePoints).toBe(withoutRemovals.basePoints);
    expect(withRemovals.speedBonus).toBe(withoutRemovals.speedBonus);
    expect(withRemovals.total).toBe(withoutRemovals.total - 400);
  });

  it('normalizes invalid removal counts to zero instead of applying a malformed penalty', () => {
    const baseline = computeScore({ ...FULL_TIME, removalCount: 0 });

    for (const removalCount of [-1, 1.5, NaN, Infinity, -Infinity]) {
      const score = computeScore({ ...FULL_TIME, removalCount });
      expect(score).toEqual(baseline);
      expect(score.removalCount).toBe(0);
      expect(score.removalPenalty).toBe(0);
    }
  });

  it('scores zero for invalid rectangle counts', () => {
    for (const rectCount of [0, -1, 1.5, NaN, Infinity, -Infinity]) {
      expect(computeScore({ ...FULL_TIME, rectCount })).toEqual(ZERO_BREAKDOWN);
    }
  });

  it('scores zero for invalid time limits', () => {
    for (const timeLimitMs of [0, -1, NaN, Infinity, -Infinity]) {
      expect(computeScore({ ...FULL_TIME, timeLimitMs })).toEqual(ZERO_BREAKDOWN);
    }
  });

  it('scores zero for non-finite remaining time', () => {
    for (const remainingMs of [NaN, Infinity, -Infinity]) {
      expect(computeScore({ ...FULL_TIME, remainingMs })).toEqual(ZERO_BREAKDOWN);
    }
  });

  it('always returns non-negative finite integers', () => {
    const inputs = [
      FULL_TIME,
      { rectCount: 1, remainingMs: 0, timeLimitMs: 1, removalCount: 0 },
      { rectCount: 7, remainingMs: 12_345, timeLimitMs: 30_000, removalCount: 2 },
      { rectCount: 16, remainingMs: 119_999, timeLimitMs: 120_000, removalCount: 8 },
    ];
    for (const input of inputs) {
      const score = computeScore(input);
      expect(Number.isFinite(score.basePoints)).toBe(true);
      expect(Number.isFinite(score.speedBonus)).toBe(true);
      expect(Number.isFinite(score.removalPenalty)).toBe(true);
      expect(Number.isFinite(score.total)).toBe(true);
      expect(score.basePoints).toBeGreaterThanOrEqual(0);
      expect(score.speedBonus).toBeGreaterThanOrEqual(0);
      expect(score.removalPenalty).toBeGreaterThanOrEqual(0);
      expect(score.total).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(score.basePoints)).toBe(true);
      expect(Number.isInteger(score.speedBonus)).toBe(true);
      expect(Number.isInteger(score.removalPenalty)).toBe(true);
      expect(Number.isInteger(score.total)).toBe(true);
      expect(score.removalCount).toBe(input.removalCount);
      expect(score.total).toBe(
        score.basePoints + score.speedBonus - score.removalPenalty,
      );
      expect(score.removalPenalty).toBeLessThanOrEqual(score.basePoints + score.speedBonus);
    }
  });

  it('scores the passed rectangle count rather than a clue count', () => {
    const puzzle = PUZZLES[0]!;
    expect(puzzle.clues).toHaveLength(6);
    expect(
      computeScore({
        rectCount: 7,
        remainingMs: 0,
        timeLimitMs: 27_000,
        removalCount: 0,
      }).basePoints,
    ).toBe(700);
  });
});

describe('completed-partition rectangle-count invariant', () => {
  it('matches the clue count for every bundled puzzle solution', () => {
    for (const puzzle of PUZZLES) {
      expect(validatePartition(puzzle, puzzle.solution).valid).toBe(true);
      expect(puzzle.solution).toHaveLength(puzzle.clues.length);
    }
  });

  it('reaches the same count through gameReducer for every bundled puzzle', () => {
    for (const puzzle of PUZZLES) {
      const solved = puzzle.solution.reduce(
        (state, rect) => gameReducer(state, { type: 'placeRect', rect }),
        createInitialState(puzzle),
      );

      expect(solved.won).toBe(true);
      expect(solved.placed).toHaveLength(puzzle.clues.length);
      expect(
        computeScore({
          rectCount: solved.placed.length,
          remainingMs: 0,
          timeLimitMs: 1,
          removalCount: 0,
        }).basePoints,
      ).toBe(puzzle.clues.length * POINTS_PER_RECT);
    }
  });
});
