import { PUZZLES } from '../../src/data';
import { starsForRemovals, type StarRating } from '../../src/state/starRating';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

/**
 * Exhaustive small-count expectations for `K = 0..10`.
 *
 * The rows intentionally mix divisible reference counts (4, 8) with
 * non-divisible ones (1, 2, 6, 10) so the integer thresholds are pinned
 * independently of any ratio wording such as "exact 25%".
 */
const THRESHOLD_TABLE: readonly {
  readonly solutionRectCount: number;
  readonly starsByRemovalCount: readonly StarRating[];
}[] = [
  { solutionRectCount: 1, starsByRemovalCount: [3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  { solutionRectCount: 2, starsByRemovalCount: [3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  { solutionRectCount: 4, starsByRemovalCount: [3, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1] },
  { solutionRectCount: 6, starsByRemovalCount: [3, 3, 2, 2, 1, 1, 1, 1, 1, 1, 1] },
  { solutionRectCount: 8, starsByRemovalCount: [3, 3, 3, 2, 2, 1, 1, 1, 1, 1, 1] },
  { solutionRectCount: 10, starsByRemovalCount: [3, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1] },
];

const INVALID_SOLUTION_RECT_COUNTS = [
  0,
  -1,
  1.5,
  Number.MIN_VALUE,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

const INVALID_REMOVAL_COUNTS = [
  -1,
  0.5,
  Number.MIN_VALUE,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

describe('starsForRemovals', () => {
  it('awards three stars when nothing was removed', () => {
    expect(starsForRemovals(8, 0)).toBe(3);

    for (let rectCount = 1; rectCount <= 50; rectCount += 1) {
      expect(starsForRemovals(rectCount, 0)).toBe(3);
    }
  });

  it('awards three stars at the exact 25% boundary', () => {
    expect(starsForRemovals(8, 2)).toBe(3);
    expect(starsForRemovals(4, 1)).toBe(3);
    expect(starsForRemovals(1_000_000, 250_000)).toBe(3);
  });

  it('awards two stars just above the 25% boundary', () => {
    expect(starsForRemovals(8, 3)).toBe(2);
    expect(starsForRemovals(6, 2)).toBe(2);
    expect(starsForRemovals(1_000_000, 250_001)).toBe(2);
  });

  it('awards two stars at the exact 50% boundary', () => {
    expect(starsForRemovals(8, 4)).toBe(2);
    expect(starsForRemovals(6, 3)).toBe(2);
    expect(starsForRemovals(10, 5)).toBe(2);
    expect(starsForRemovals(1_000_000, 500_000)).toBe(2);
  });

  it('awards one star just above the 50% boundary', () => {
    expect(starsForRemovals(8, 5)).toBe(1);
    expect(starsForRemovals(6, 4)).toBe(1);
    expect(starsForRemovals(10, 6)).toBe(1);
    expect(starsForRemovals(1_000_000, 500_001)).toBe(1);
  });

  it('follows the exact threshold table for small counts', () => {
    for (const row of THRESHOLD_TABLE) {
      row.starsByRemovalCount.forEach((expected, removalCount) => {
        expect(starsForRemovals(row.solutionRectCount, removalCount)).toBe(expected);
      });
    }
  });

  it('treats non-divisible solution counts with integer thresholds', () => {
    // R = 6: 25% is 1.5 removals, so the 3-star band ends at K = 1.
    expect(starsForRemovals(6, 1)).toBe(3);
    expect(starsForRemovals(6, 2)).toBe(2);
    expect(starsForRemovals(6, 3)).toBe(2);
    expect(starsForRemovals(6, 4)).toBe(1);

    // R = 10: 25% is 2.5 and 50% is 5, so K = 2 is still three stars.
    expect(starsForRemovals(10, 2)).toBe(3);
    expect(starsForRemovals(10, 3)).toBe(2);
    expect(starsForRemovals(10, 5)).toBe(2);
    expect(starsForRemovals(10, 6)).toBe(1);
  });

  it('handles the smallest possible solutions', () => {
    expect(starsForRemovals(1, 0)).toBe(3);
    expect(starsForRemovals(1, 1)).toBe(1);
    expect(starsForRemovals(1, 2)).toBe(1);

    expect(starsForRemovals(2, 0)).toBe(3);
    expect(starsForRemovals(2, 1)).toBe(2);
    expect(starsForRemovals(2, 2)).toBe(1);
  });

  it('stays exact for large integer counts', () => {
    expect(starsForRemovals(1_000, 250)).toBe(3);
    expect(starsForRemovals(1_000, 251)).toBe(2);
    expect(starsForRemovals(1_000, 500)).toBe(2);
    expect(starsForRemovals(1_000, 501)).toBe(1);
    expect(starsForRemovals(1_000, 100_000)).toBe(1);

    expect(starsForRemovals(999_999, 249_999)).toBe(3);
    expect(starsForRemovals(999_999, 250_000)).toBe(2);
    expect(starsForRemovals(999_999, 499_999)).toBe(2);
    expect(starsForRemovals(999_999, 500_000)).toBe(1);
  });

  it('always awards at least one star for a completed valid attempt', () => {
    for (let rectCount = 1; rectCount <= 200; rectCount += 1) {
      for (let removalCount = rectCount; removalCount <= rectCount + 5; removalCount += 1) {
        expect(starsForRemovals(rectCount, removalCount)).toBe(1);
      }
    }
  });

  it('never returns zero stars for valid inputs', () => {
    for (let rectCount = 1; rectCount <= 100; rectCount += 1) {
      for (let removalCount = 0; removalCount <= rectCount + 3; removalCount += 1) {
        const stars = starsForRemovals(rectCount, removalCount);
        expect(stars).not.toBeNull();
        expect(stars).not.toBe(0);
        expect(stars).toBeGreaterThanOrEqual(1);
        expect(stars).toBeLessThanOrEqual(3);
      }
    }
  });

  it('degrades monotonically as removals accumulate', () => {
    for (const rectCount of [1, 2, 4, 6, 8, 10, 25, 1_024]) {
      let previous = 3;

      for (let removalCount = 0; removalCount <= rectCount + 2; removalCount += 1) {
        const stars = starsForRemovals(rectCount, removalCount);
        expect(stars).not.toBeNull();
        expect(stars!).toBeLessThanOrEqual(previous);
        previous = stars!;
      }

      expect(previous).toBe(1);
    }
  });

  it('returns null for invalid solution rectangle counts', () => {
    for (const rectCount of INVALID_SOLUTION_RECT_COUNTS) {
      expect(starsForRemovals(rectCount, 0)).toBeNull();
      expect(starsForRemovals(rectCount, 3)).toBeNull();
    }
  });

  it('returns null for invalid removal counts', () => {
    for (const removalCount of INVALID_REMOVAL_COUNTS) {
      expect(starsForRemovals(8, removalCount)).toBeNull();
    }
  });

  it('returns null when both inputs are invalid', () => {
    expect(starsForRemovals(0, -1)).toBeNull();
    expect(starsForRemovals(Number.NaN, Number.NaN)).toBeNull();
    expect(starsForRemovals(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)).toBeNull();
  });

  it('does not invent a fallback reference for a zero solution count', () => {
    expect(starsForRemovals(0, 0)).toBeNull();
    expect(starsForRemovals(0, 1)).toBeNull();
    expect(starsForRemovals(-4, 0)).toBeNull();
  });

  it('is deterministic and free of call-order state', () => {
    const first = starsForRemovals(8, 3);
    expect(starsForRemovals(8, 3)).toBe(first);

    starsForRemovals(1, 50);
    starsForRemovals(10, 0);

    expect(starsForRemovals(8, 3)).toBe(first);
    expect(first).toBe(2);
  });
});

describe('starsForRemovals with the real catalog', () => {
  it('derives the reference count from the canonical validated solution', () => {
    expect(PUZZLES.length).toBeGreaterThan(0);

    for (const puzzle of PUZZLES) {
      expect(puzzle.solution.length).toBeGreaterThan(0);
      expect(starsForRemovals(puzzle.solution.length, 0)).toBe(3);
    }
  });

  it('matches the documented reference count of the first puzzle', () => {
    const anchor = PUZZLES.find((puzzle) => puzzle.id === '4x4-001');

    expect(anchor).toBeDefined();
    expect(anchor!.solution.length).toBe(6);
    expect(starsForRemovals(anchor!.solution.length, 0)).toBe(3);
    expect(starsForRemovals(anchor!.solution.length, 1)).toBe(3);
    expect(starsForRemovals(anchor!.solution.length, 2)).toBe(2);
    expect(starsForRemovals(anchor!.solution.length, 4)).toBe(1);
  });
});
