import type { Puzzle } from '../../src/domain/types';
import { buildGameStatistics, formatSolveTime } from '../../src/state/statistics';

function puzzle(id: string, size: number): Puzzle {
  return { version: 1, id, width: size, height: size, clues: [], solution: [] };
}

const PUZZLES = [puzzle('a', 5), puzzle('b', 5), puzzle('c', 6), puzzle('d', 7)];

describe('buildGameStatistics', () => {
  it('counts solved levels, stars and three-star levels', () => {
    const stats = buildGameStatistics(
      PUZZLES,
      { completedIndices: [0, 1, 2, 2, 9], bestStarsByPuzzleId: { a: 3, b: 1, c: 3 } },
      {},
    );
    expect(stats.solvedCount).toBe(3);
    expect(stats.levelCount).toBe(4);
    expect(stats.totalStars).toBe(7);
    expect(stats.maxStars).toBe(12);
    expect(stats.threeStarCount).toBe(2);
  });

  it('lists every board size with its fastest time and level', () => {
    const stats = buildGameStatistics(
      PUZZLES,
      { completedIndices: [], bestStarsByPuzzleId: {} },
      { a: 9000, b: 4000, d: 61000 },
    );
    expect(stats.bestTimesBySize).toEqual([
      { width: 5, height: 5, bestMs: 4000, levelNumber: 2 },
      { width: 6, height: 6, bestMs: null, levelNumber: null },
      { width: 7, height: 7, bestMs: 61000, levelNumber: 4 },
    ]);
  });
});

describe('formatSolveTime', () => {
  it('shows minutes and seconds, at least 0:01', () => {
    expect(formatSolveTime(200)).toBe('0:01');
    expect(formatSolveTime(42_900)).toBe('0:42');
    expect(formatSolveTime(725_000)).toBe('12:05');
    expect(formatSolveTime(3_730_000)).toBe('1:02:10');
  });
});
