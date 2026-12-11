import { getLegacyPuzzleById as getPuzzleById } from '../fixtures/legacyPuzzles';
import { validatePartition } from '../../src/domain/rules';
import type { Puzzle, Rect } from '../../src/domain/types';
import {
  DEFAULT_NODE_BUDGET,
  candidateRectangles,
  normalizeSolution,
  solutionKey,
  solvePuzzle,
} from './puzzleSolver';

function puzzleById(id: string): Puzzle {
  const puzzle = getPuzzleById(id);
  if (puzzle === undefined) {
    throw new Error(`Expected catalog puzzle ${id}.`);
  }
  return puzzle;
}

function rect(row: number, col: number, width: number, height: number): Rect {
  return { row, col, width, height };
}

function expectValidSolution(puzzle: Puzzle, solution: readonly Rect[]): void {
  const validation = validatePartition(puzzle, solution);
  expect(validation.errors).toEqual([]);
  expect(validation.valid).toBe(true);
}

// The former catalog puzzle 7x7-025 was the only known non-unique entry. It is
// kept here as a local regression fixture now that the catalog has been
// repaired. These are its only two valid partitions: the declared solution and
// the alternate solution that differs in the upper-middle and middle-right
// rectangles.
const NON_UNIQUE_7X7_025: Puzzle = {
  version: 1,
  id: '7x7-025-non-unique',
  width: 7,
  height: 7,
  clues: [
    { row: 1, col: 0, value: 3 },
    { row: 1, col: 1, value: 6 },
    { row: 1, col: 4, value: 9 },
    { row: 2, col: 6, value: 6 },
    { row: 3, col: 3, value: 10 },
    { row: 4, col: 0, value: 4 },
    { row: 5, col: 3, value: 5 },
    { row: 6, col: 2, value: 3 },
    { row: 6, col: 5, value: 3 },
  ],
  solution: [
    rect(0, 0, 1, 3),
    rect(0, 1, 2, 3),
    rect(0, 3, 3, 3),
    rect(0, 6, 1, 6),
    rect(3, 0, 1, 4),
    rect(3, 1, 5, 2),
    rect(5, 1, 5, 1),
    rect(6, 1, 3, 1),
    rect(6, 4, 3, 1),
  ],
};

const EXPECTED_7X7_025_SOLUTIONS: readonly (readonly Rect[])[] = [
  normalizeSolution([
    rect(0, 0, 1, 3),
    rect(0, 1, 2, 3),
    rect(0, 3, 3, 3),
    rect(0, 6, 1, 6),
    rect(3, 0, 1, 4),
    rect(3, 1, 5, 2),
    rect(5, 1, 5, 1),
    rect(6, 1, 3, 1),
    rect(6, 4, 3, 1),
  ]),
  normalizeSolution([
    rect(0, 0, 1, 3),
    rect(0, 1, 1, 6),
    rect(0, 2, 3, 3),
    rect(0, 5, 2, 3),
    rect(3, 0, 1, 4),
    rect(3, 2, 5, 2),
    rect(5, 2, 5, 1),
    rect(6, 1, 3, 1),
    rect(6, 4, 3, 1),
  ]),
];

describe('candidate enumeration', () => {
  it('returns deterministic, in-bounds, single-clue rectangles with matching area', () => {
    const puzzle = puzzleById('4x4-003');

    for (const clue of puzzle.clues) {
      const candidates = candidateRectangles(puzzle, clue);
      expect(candidates.length).toBeGreaterThan(0);
      expect(candidates).toEqual(
        [...candidates].sort(
          (a, b) => a.row - b.row || a.col - b.col || a.width - b.width || a.height - b.height,
        ),
      );

      for (const candidate of candidates) {
        expect(candidate.row).toBeGreaterThanOrEqual(0);
        expect(candidate.col).toBeGreaterThanOrEqual(0);
        expect(candidate.row + candidate.height).toBeLessThanOrEqual(puzzle.height);
        expect(candidate.col + candidate.width).toBeLessThanOrEqual(puzzle.width);
        expect(candidate.width * candidate.height).toBe(clue.value);
        expect(candidate.width * candidate.height).toBeGreaterThanOrEqual(2);

        expect(candidate.row <= clue.row).toBe(true);
        expect(clue.row < candidate.row + candidate.height).toBe(true);
        expect(candidate.col <= clue.col).toBe(true);
        expect(clue.col < candidate.col + candidate.width).toBe(true);

        const enclosed = puzzle.clues.filter(
          (entry) =>
            entry.row >= candidate.row &&
            entry.row < candidate.row + candidate.height &&
            entry.col >= candidate.col &&
            entry.col < candidate.col + candidate.width,
        );
        expect(enclosed).toHaveLength(1);
        expect(enclosed[0]).toBe(clue);
      }
    }
  });

  it('enumerates candidates within rectangular height and width', () => {
    const rectangular: Puzzle = {
      version: 1,
      id: 'rect-6x8-candidates',
      width: 6,
      height: 8,
      clues: [{ row: 3, col: 4, value: 6 }],
      solution: [],
    };
    const clue = rectangular.clues[0]!;

    const candidates = candidateRectangles(rectangular, clue);
    expect(candidates.length).toBeGreaterThan(0);
    for (const candidate of candidates) {
      expect(candidate.row).toBeGreaterThanOrEqual(0);
      expect(candidate.col).toBeGreaterThanOrEqual(0);
      expect(candidate.row + candidate.height).toBeLessThanOrEqual(rectangular.height);
      expect(candidate.col + candidate.width).toBeLessThanOrEqual(rectangular.width);
      expect(candidate.width * candidate.height).toBe(clue.value);
    }

    expect(candidates).toContainEqual(rect(3, 0, 6, 1));
    expect(candidates).toContainEqual(rect(0, 4, 1, 6));
  });
});

describe('unique solution', () => {
  it('finds exactly one solution for 4x4-003', () => {
    const puzzle = puzzleById('4x4-003');

    const result = solvePuzzle(puzzle);
    expect(result.classification).toBe('unique');
    expect(result.solutionCount).toBe(1);
    expect(result.solutions).toHaveLength(1);
    expect(result.exhaustive).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.proven).toBe(true);
    expect(result.errors).toEqual([]);
    expectValidSolution(puzzle, result.solutions[0]!);
    expect(result.solutions[0]).toEqual(normalizeSolution(puzzle.solution));

    const exhaustive = solvePuzzle(puzzle, { countAll: true });
    expect(exhaustive.classification).toBe('unique');
    expect(exhaustive.solutionCount).toBe(1);
    expect(exhaustive.exhaustive).toBe(true);
    expect(exhaustive.budgetExhausted).toBe(false);
    expect(exhaustive.solutions).toEqual(result.solutions);
  });
});

describe('multiple solutions', () => {
  it('finds exactly the two solutions for the former 7x7-025 puzzle', () => {
    const puzzle = NON_UNIQUE_7X7_025;

    const result = solvePuzzle(puzzle);
    expect(result.classification).toBe('multiple');
    expect(result.solutionCount).toBe(2);
    expect(result.solutions).toHaveLength(2);
    expect(result.budgetExhausted).toBe(false);
    expect(result.proven).toBe(true);
    expect(result.exhaustive).toBe(false); // stopped as soon as two were found
    for (const solution of result.solutions) {
      expectValidSolution(puzzle, solution);
    }

    const exhaustive = solvePuzzle(puzzle, { countAll: true });
    expect(exhaustive.classification).toBe('multiple');
    expect(exhaustive.solutionCount).toBe(2);
    expect(exhaustive.solutions).toHaveLength(2);
    expect(exhaustive.exhaustive).toBe(true);
    expect(exhaustive.budgetExhausted).toBe(false);
    expect(exhaustive.proven).toBe(true);

    const actualKeys = exhaustive.solutions.map(solutionKey).sort();
    const expectedKeys = EXPECTED_7X7_025_SOLUTIONS.map(solutionKey).sort();
    expect(actualKeys).toEqual(expectedKeys);
    for (const solution of EXPECTED_7X7_025_SOLUTIONS) {
      expect(exhaustive.solutions).toContainEqual(solution);
    }

    // The catalog's declared solution must be one of the two.
    expect(exhaustive.solutions).toContainEqual(normalizeSolution(puzzle.solution));
  });
});

describe('no solution', () => {
  it('proves the audited 3x3 fixture has no solution', () => {
    const puzzle: Puzzle = {
      version: 1,
      id: 'no-solution-3x3',
      width: 3,
      height: 3,
      clues: [
        { row: 2, col: 2, value: 2 },
        { row: 1, col: 0, value: 2 },
        { row: 2, col: 1, value: 3 },
        { row: 0, col: 0, value: 2 },
      ],
      solution: [],
    };

    const result = solvePuzzle(puzzle);
    expect(result.classification).toBe('none');
    expect(result.solutionCount).toBe(0);
    expect(result.solutions).toEqual([]);
    expect(result.exhaustive).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.proven).toBe(true);
    expect(result.errors).toEqual([]);

    const exhaustive = solvePuzzle(puzzle, { countAll: true });
    expect(exhaustive.classification).toBe('none');
    expect(exhaustive.solutionCount).toBe(0);
    expect(exhaustive.exhaustive).toBe(true);
  });
});

describe('node budget', () => {
  it('returns unknown, never unique, when the budget is exhausted', () => {
    const puzzle = puzzleById('7x7-021');

    const result = solvePuzzle(puzzle, { nodeBudget: 1 });
    expect(result.classification).toBe('unknown');
    expect(result.classification).not.toBe('unique');
    expect(result.classification).not.toBe('none');
    expect(result.budgetExhausted).toBe(true);
    expect(result.exhaustive).toBe(false);
    expect(result.proven).toBe(false);
    expect(result.nodes).toBe(1);
    expect(result.solutions).toEqual([]);
  });

  it('uses the default budget when none is supplied', () => {
    const puzzle = puzzleById('4x4-003');
    const defaultResult = solvePuzzle(puzzle);
    const explicitResult = solvePuzzle(puzzle, { nodeBudget: DEFAULT_NODE_BUDGET });

    expect(explicitResult.classification).toBe(defaultResult.classification);
    expect(explicitResult.solutionCount).toBe(defaultResult.solutionCount);
    expect(explicitResult.solutions).toEqual(defaultResult.solutions);
  });
});

describe('malformed definitions', () => {
  it('returns malformed, not none, for an out-of-bounds clue', () => {
    const base = puzzleById('4x4-003');
    const malformed: Puzzle = {
      ...base,
      clues: base.clues.map((clue, index) => (index === 0 ? { ...clue, row: 99 } : clue)),
    };

    const result = solvePuzzle(malformed);
    expect(result.classification).toBe('malformed');
    expect(result.classification).not.toBe('none');
    expect(result.proven).toBe(false);
    expect(result.budgetExhausted).toBe(false);
    expect(result.exhaustive).toBe(false);
    expect(result.solutions).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('returns malformed for an invalid declared solution', () => {
    const base = puzzleById('4x4-003');
    const malformed: Puzzle = {
      ...base,
      solution: [rect(0, 0, 4, 4)],
    };

    const result = solvePuzzle(malformed);
    expect(result.classification).toBe('malformed');
    expect(result.classification).not.toBe('none');
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('returns malformed for duplicate clues', () => {
    const base = puzzleById('4x4-003');
    const malformed: Puzzle = {
      ...base,
      clues: [...base.clues, { ...base.clues[0]! }],
    };

    const result = solvePuzzle(malformed);
    expect(result.classification).toBe('malformed');
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('representation independence', () => {
  it('preserves classification and normalized solutions for shuffled clues and solutions', () => {
    for (const base of [puzzleById('4x4-001'), NON_UNIQUE_7X7_025]) {
      const shuffled: Puzzle = {
        ...base,
        clues: [...base.clues].reverse(),
        solution: [...base.solution].reverse(),
      };

      const baseResult = solvePuzzle(base, { countAll: true });
      const shuffledResult = solvePuzzle(shuffled, { countAll: true });

      expect(shuffledResult.classification).toBe(baseResult.classification);
      expect(shuffledResult.solutionCount).toBe(baseResult.solutionCount);
      expect(shuffledResult.exhaustive).toBe(baseResult.exhaustive);
      expect(shuffledResult.budgetExhausted).toBe(baseResult.budgetExhausted);
      expect(shuffledResult.proven).toBe(baseResult.proven);

      expect(shuffledResult.solutions.map(solutionKey).sort()).toEqual(
        baseResult.solutions.map(solutionKey).sort(),
      );
      for (const solution of baseResult.solutions) {
        expect(shuffledResult.solutions).toContainEqual(solution);
      }

      expect(normalizeSolution(shuffled.solution)).toEqual(normalizeSolution(base.solution));
    }
  });
});
