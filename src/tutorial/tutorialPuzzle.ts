import { parsePuzzle } from '../data/schema';
import type { Puzzle } from '../domain/types';

/**
 * Dedicated tutorial puzzle.
 *
 * This puzzle deliberately lives outside the production catalog. The board is
 * a 4x4 tiling of five differently shaped rectangles:
 * - a 1x4 strip, a 3x1 row, a 2x2 square, a 1x3 strip and a 2x1 domino;
 * - each rectangle has an area equal to its single clue;
 * - four clues have exactly one possible rectangle, and the final 2 has two
 *   candidates, but the left one overlaps the forced 1x4 strip.
 *
 * The exhaustive test in `tests/tutorial/tutorialPuzzle.test.ts` proves that
 * the declared tiling is the only complete solution.
 */
export const TUTORIAL_PUZZLE_ID = 'tutorial-classic-01';

const TUTORIAL_PUZZLE_RAW = {
  version: 1,
  id: TUTORIAL_PUZZLE_ID,
  width: 4,
  height: 4,
  clues: [
    { row: 2, col: 0, value: 4 },
    { row: 0, col: 3, value: 3 },
    { row: 2, col: 1, value: 4 },
    { row: 2, col: 3, value: 3 },
    { row: 3, col: 1, value: 2 },
  ],
  solution: [
    { row: 0, col: 0, width: 1, height: 4 },
    { row: 0, col: 1, width: 3, height: 1 },
    { row: 1, col: 1, width: 2, height: 2 },
    { row: 1, col: 3, width: 1, height: 3 },
    { row: 3, col: 1, width: 2, height: 1 },
  ],
} as const;

export const TUTORIAL_PUZZLE: Puzzle = parsePuzzle(TUTORIAL_PUZZLE_RAW);
