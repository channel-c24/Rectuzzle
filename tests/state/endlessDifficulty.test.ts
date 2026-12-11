import {
  MAX_TIME_LIMIT_MS,
  MIN_TIME_LIMIT_MS,
  clampTimeLimitMs,
  isSupportedBoardSize,
  timeLimitForPuzzle,
} from '../../src/state/endlessDifficulty';

describe('timeLimitForPuzzle', () => {
  it('uses the provisional per-size constants', () => {
    expect(timeLimitForPuzzle(4, 6)).toBe(27_000);
    expect(timeLimitForPuzzle(5, 8)).toBe(37_600);
    expect(timeLimitForPuzzle(6, 10)).toBe(52_000);
    expect(timeLimitForPuzzle(7, 12)).toBe(59_000);
  });

  it('increases with the rectangle count', () => {
    for (const size of [4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      let previous = 0;
      for (let rectCount = 1; rectCount <= 40; rectCount += 1) {
        const limit = timeLimitForPuzzle(size, rectCount)!;
        expect(limit).toBeGreaterThanOrEqual(previous);
        previous = limit;
      }
    }
  });

  it('reaches the maximum clamp for very high rectangle counts', () => {
    expect(timeLimitForPuzzle(7, 100_000)).toBe(MAX_TIME_LIMIT_MS);
  });

  it('is deterministic', () => {
    expect(timeLimitForPuzzle(6, 8)).toBe(timeLimitForPuzzle(6, 8));
  });

  it('returns null for unsupported board sizes', () => {
    for (const size of [3, 13, 0, -1, 4.5, NaN, Infinity]) {
      expect(timeLimitForPuzzle(size, 6)).toBeNull();
      expect(isSupportedBoardSize(size)).toBe(false);
    }
    for (const size of [4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      expect(isSupportedBoardSize(size)).toBe(true);
    }
  });

  it('returns null for invalid rectangle counts', () => {
    for (const rectCount of [0, -1, 1.5, NaN, Infinity, -Infinity]) {
      expect(timeLimitForPuzzle(4, rectCount)).toBeNull();
    }
  });
});

describe('clampTimeLimitMs', () => {
  it('clamps below the minimum', () => {
    expect(MIN_TIME_LIMIT_MS).toBe(15_000);
    expect(clampTimeLimitMs(0)).toBe(MIN_TIME_LIMIT_MS);
    expect(clampTimeLimitMs(14_999)).toBe(MIN_TIME_LIMIT_MS);
  });

  it('clamps above the maximum', () => {
    expect(MAX_TIME_LIMIT_MS).toBe(240_000);
    expect(clampTimeLimitMs(240_001)).toBe(MAX_TIME_LIMIT_MS);
  });

  it('keeps in-range values unchanged', () => {
    expect(clampTimeLimitMs(27_000)).toBe(27_000);
  });

  it('falls back to the minimum for non-finite values', () => {
    expect(clampTimeLimitMs(NaN)).toBe(MIN_TIME_LIMIT_MS);
    expect(clampTimeLimitMs(Infinity)).toBe(MIN_TIME_LIMIT_MS);
    expect(clampTimeLimitMs(-Infinity)).toBe(MIN_TIME_LIMIT_MS);
  });
});
