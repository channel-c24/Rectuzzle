import type { Clue, Puzzle, Rect } from '../../src/domain/types';
import { isWithinBoard, rectArea, rectsOverlap } from '../../src/domain/geometry';
import { containsCell, validatePartition } from '../../src/domain/rules';
import {
  candidateRectangles,
  solutionKey,
  solvePuzzle,
} from './puzzleSolver';

/**
 * Coordinate convention used by both rectangular fixtures below:
 * - row is the vertical axis, 0..height-1
 * - col is the horizontal axis, 0..width-1
 * - width spans columns; height spans rows
 * A rectangle covers rows [row, row + height) and cols [col, col + width).
 */
function rect(row: number, col: number, width: number, height: number): Rect {
  return { row, col, width, height };
}

const PORTRAIT_SOLUTION_KEY =
  '0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,3|0,6,1,3|0,7,1,3|3,0,1,7|3,1,1,7|3,2,1,7|3,3,1,7|3,4,1,7|3,5,1,7|3,6,1,7|3,7,1,7';

const LANDSCAPE_SOLUTION_KEY =
  '0,0,3,1|0,3,7,1|1,0,3,1|1,3,7,1|2,0,3,1|2,3,7,1|3,0,3,1|3,3,7,1|4,0,3,1|4,3,7,1|5,0,3,1|5,3,7,1|6,0,3,1|6,3,7,1|7,0,3,1|7,3,7,1';

const MULTIPLE_SOLUTION_KEY_A = '0,0,2,1|1,0,2,1|2,0,2,1';
const MULTIPLE_SOLUTION_KEY_B = '0,0,1,2|0,1,1,2|2,0,2,1';

function portraitClues(): Clue[] {
  const clues: Clue[] = [];
  for (let col = 0; col < 8; col += 1) {
    clues.push({ row: 0, col, value: 3 });
  }
  for (let col = 0; col < 8; col += 1) {
    clues.push({ row: 9, col, value: 7 });
  }
  return clues;
}

function portraitSolution(): Rect[] {
  const solution: Rect[] = [];
  for (let col = 0; col < 8; col += 1) {
    solution.push(rect(0, col, 1, 3));
  }
  for (let col = 0; col < 8; col += 1) {
    solution.push(rect(3, col, 1, 7));
  }
  return solution;
}

function portraitPuzzle(): Puzzle {
  return {
    version: 1,
    id: 'rect-8x10-16',
    width: 8,
    height: 10,
    clues: portraitClues(),
    solution: portraitSolution(),
  };
}

function landscapeClues(): Clue[] {
  const clues: Clue[] = [];
  for (let row = 0; row < 8; row += 1) {
    clues.push({ row, col: 0, value: 3 });
    clues.push({ row, col: 9, value: 7 });
  }
  return clues;
}

function landscapeSolution(): Rect[] {
  const solution: Rect[] = [];
  for (let row = 0; row < 8; row += 1) {
    solution.push(rect(row, 0, 3, 1));
    solution.push(rect(row, 3, 7, 1));
  }
  return solution;
}

function landscapePuzzle(): Puzzle {
  return {
    version: 1,
    id: 'rect-10x8-16',
    width: 10,
    height: 8,
    clues: landscapeClues(),
    solution: landscapeSolution(),
  };
}

function multiplePuzzle(): Puzzle {
  return {
    version: 1,
    id: 'rect-2x3-multiple',
    width: 2,
    height: 3,
    clues: [
      { row: 0, col: 0, value: 2 },
      { row: 1, col: 1, value: 2 },
      { row: 2, col: 1, value: 2 },
    ],
    solution: [rect(0, 0, 2, 1), rect(1, 0, 2, 1), rect(2, 0, 2, 1)],
  };
}

function nonePuzzle(): Puzzle {
  return {
    version: 1,
    id: 'rect-3x2-none',
    width: 3,
    height: 2,
    clues: [
      { row: 0, col: 0, value: 4 },
      { row: 0, col: 1, value: 2 },
    ],
    solution: [],
  };
}

/**
 * Independently verifies a supplied or solver-produced rectangular partition:
 * exact full-board coverage (using the same row-major index formula as the
 * solver), no overlap, in-bounds rectangles, and exactly one matching clue per
 * rectangle.
 */
function expectExactPartition(puzzle: Puzzle, rects: readonly Rect[]): void {
  const validation = validatePartition(puzzle, rects);
  expect(validation.errors).toEqual([]);
  expect(validation.valid).toBe(true);

  const boardArea = puzzle.width * puzzle.height;
  const coverage = new Array<number>(boardArea).fill(0);

  rects.forEach((entry) => {
    expect(isWithinBoard(puzzle.width, puzzle.height, entry)).toBe(true);

    const enclosed = puzzle.clues.filter((clue) => containsCell(entry, clue));
    expect(enclosed).toHaveLength(1);
    expect(rectArea(entry)).toBe(enclosed[0]!.value);

    for (let row = entry.row; row < entry.row + entry.height; row += 1) {
      for (let col = entry.col; col < entry.col + entry.width; col += 1) {
        const index = row * puzzle.width + col;
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(boardArea);
        coverage[index] = coverage[index]! + 1;
      }
    }
  });

  expect(rects).toHaveLength(puzzle.clues.length);

  for (let index = 0; index < rects.length; index += 1) {
    for (let other = index + 1; other < rects.length; other += 1) {
      expect(rectsOverlap(rects[index]!, rects[other]!)).toBe(false);
    }
  }

  expect(coverage.every((count) => count === 1)).toBe(true);

  for (const clue of puzzle.clues) {
    expect(rects.filter((entry) => containsCell(entry, clue))).toHaveLength(1);
  }
}

function expectMalformed(puzzle: Puzzle): void {
  const result = solvePuzzle(puzzle);
  expect(result.classification).toBe('malformed');
  expect(result.solutions).toEqual([]);
  expect(result.solutionCount).toBe(0);
  expect(result.exhaustive).toBe(false);
  expect(result.budgetExhausted).toBe(false);
  expect(result.proven).toBe(false);
  expect(result.nodes).toBe(0);
  expect(result.errors.length).toBeGreaterThan(0);
}

describe('8x10 portrait rectangular fixture', () => {
  const puzzle = portraitPuzzle();

  it('has a geometrically valid supplied partition covering all 80 cells once', () => {
    expect(puzzle.width).toBe(8);
    expect(puzzle.height).toBe(10);
    expectExactPartition(puzzle, puzzle.solution);
  });

  it('generates width/height-aware candidates for the corner clue', () => {
    const candidates = candidateRectangles(puzzle, puzzle.clues[0]!);
    expect(candidates).toEqual([rect(0, 0, 1, 3)]);
  });

  it('documents the row/column/width/height semantics with literal landmarks', () => {
    expect(puzzle.solution[0]).toEqual(rect(0, 0, 1, 3));
    expect(puzzle.solution[7]).toEqual(rect(0, 7, 1, 3));
    expect(puzzle.solution[8]).toEqual(rect(3, 0, 1, 7));
    expect(puzzle.solution[15]).toEqual(rect(3, 7, 1, 7));

    const topLeft = puzzle.solution[0]!;
    const bottomLeft = puzzle.solution[8]!;

    expect(containsCell(topLeft, puzzle.clues[0]!)).toBe(true);
    expect(containsCell(topLeft, puzzle.clues[8]!)).toBe(false);
    expect(containsCell(bottomLeft, puzzle.clues[8]!)).toBe(true);
    expect(containsCell(bottomLeft, puzzle.clues[0]!)).toBe(false);

    expect(topLeft.row + topLeft.height).toBe(3);
    expect(bottomLeft.row).toBe(3);
    expect(bottomLeft.row + bottomLeft.height).toBe(10);
    expect(topLeft.col + topLeft.width).toBe(1);
    expect(bottomLeft.col + bottomLeft.width).toBe(1);
  });

  it('is proven unique by exhaustive search', () => {
    const result = solvePuzzle(puzzle, { countAll: true });

    expect(result.classification).toBe('unique');
    expect(result.solutionCount).toBe(1);
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0]).toEqual(portraitSolution());
    expect(solutionKey(result.solutions[0]!)).toBe(PORTRAIT_SOLUTION_KEY);
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.errors).toEqual([]);
    expect(result.nodes).toBe(1);
  });

  it('maps every solved rectangle to exactly one clue with a matching area', () => {
    const result = solvePuzzle(puzzle, { countAll: true });
    expectExactPartition(puzzle, result.solutions[0]!);
  });

  it('never reports budget exhaustion as a proven unique result', () => {
    const result = solvePuzzle(puzzle, { nodeBudget: 0 });

    expect(result.classification).toBe('unknown');
    expect(result.solutions).toEqual([]);
    expect(result.solutionCount).toBe(0);
    expect(result.exhaustive).toBe(false);
    expect(result.budgetExhausted).toBe(true);
    expect(result.proven).toBe(false);
    expect(result.nodes).toBe(0);
  });

  it('is deterministic across repeated runs', () => {
    const first = solvePuzzle(puzzle, { countAll: true });
    const second = solvePuzzle(puzzle, { countAll: true });
    expect(second).toEqual(first);
  });

  it('rejects an out-of-bounds clue as malformed', () => {
    const malformed: Puzzle = {
      ...puzzle,
      clues: [...puzzle.clues.slice(0, -1), { row: 10, col: 0, value: 7 }],
    };
    expectMalformed(malformed);
  });

  it('rejects a duplicate clue as malformed', () => {
    const malformed: Puzzle = {
      ...puzzle,
      clues: [puzzle.clues[0]!, puzzle.clues[0]!, ...puzzle.clues.slice(2)],
    };
    expectMalformed(malformed);
  });

  it('rejects a clue value below the minimum rectangle area as malformed', () => {
    const malformed: Puzzle = {
      ...puzzle,
      clues: [...puzzle.clues.slice(0, -1), { row: 9, col: 7, value: 1 }],
    };
    expectMalformed(malformed);
  });

  it('rejects an out-of-bounds solution rectangle as malformed', () => {
    const malformed: Puzzle = {
      ...puzzle,
      solution: [rect(9, 0, 1, 7), ...puzzle.solution.slice(1)],
    };
    expectMalformed(malformed);
  });

  it('rejects a non-integer board dimension as malformed', () => {
    const malformed: Puzzle = { ...puzzle, width: 8.5 };
    expectMalformed(malformed);
  });
});

describe('10x8 landscape rectangular fixture', () => {
  const puzzle = landscapePuzzle();

  it('has a geometrically valid supplied partition covering all 80 cells once', () => {
    expect(puzzle.width).toBe(10);
    expect(puzzle.height).toBe(8);
    expectExactPartition(puzzle, puzzle.solution);
  });

  it('generates width/height-aware candidates for the corner clue', () => {
    const candidates = candidateRectangles(puzzle, puzzle.clues[0]!);
    expect(candidates).toEqual([rect(0, 0, 3, 1)]);
  });

  it('documents the row/column/width/height semantics with literal landmarks', () => {
    expect(puzzle.solution[0]).toEqual(rect(0, 0, 3, 1));
    expect(puzzle.solution[1]).toEqual(rect(0, 3, 7, 1));
    expect(puzzle.solution[14]).toEqual(rect(7, 0, 3, 1));
    expect(puzzle.solution[15]).toEqual(rect(7, 3, 7, 1));

    const topLeft = puzzle.solution[0]!;
    const topRight = puzzle.solution[1]!;

    expect(containsCell(topLeft, puzzle.clues[0]!)).toBe(true);
    expect(containsCell(topLeft, puzzle.clues[1]!)).toBe(false);
    expect(containsCell(topRight, puzzle.clues[1]!)).toBe(true);
    expect(containsCell(topRight, puzzle.clues[0]!)).toBe(false);

    expect(topLeft.col + topLeft.width).toBe(3);
    expect(topRight.col).toBe(3);
    expect(topRight.col + topRight.width).toBe(10);
    expect(topLeft.row + topLeft.height).toBe(1);
    expect(topRight.row + topRight.height).toBe(1);
  });

  it('is proven unique by exhaustive search', () => {
    const result = solvePuzzle(puzzle, { countAll: true });

    expect(result.classification).toBe('unique');
    expect(result.solutionCount).toBe(1);
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0]).toEqual(landscapeSolution());
    expect(solutionKey(result.solutions[0]!)).toBe(LANDSCAPE_SOLUTION_KEY);
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.errors).toEqual([]);
    expect(result.nodes).toBe(1);
  });

  it('maps every solved rectangle to exactly one clue with a matching area', () => {
    const result = solvePuzzle(puzzle, { countAll: true });
    expectExactPartition(puzzle, result.solutions[0]!);
  });
});

describe('rectangular classification coverage', () => {
  it('classifies a rectangular puzzle with exactly two solutions as multiple', () => {
    const puzzle = multiplePuzzle();
    const result = solvePuzzle(puzzle, { countAll: true });

    expect(result.classification).toBe('multiple');
    expect(result.solutionCount).toBe(2);
    expect(result.solutions).toHaveLength(2);
    expect(result.solutions.map(solutionKey).sort()).toEqual(
      [MULTIPLE_SOLUTION_KEY_A, MULTIPLE_SOLUTION_KEY_B].sort(),
    );
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.errors).toEqual([]);

    for (const solution of result.solutions) {
      expectExactPartition(puzzle, solution);
    }
  });

  it('stops after two solutions in the default non-countAll mode', () => {
    const result = solvePuzzle(multiplePuzzle());

    expect(result.classification).toBe('multiple');
    expect(result.solutionCount).toBe(2);
    expect(result.solutions).toHaveLength(2);
    expect(result.exhaustive).toBe(false);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
  });

  it('is independent of clue order for classification and solution set', () => {
    const puzzle = multiplePuzzle();
    const reordered: Puzzle = { ...puzzle, clues: [...puzzle.clues].reverse() };

    const forward = solvePuzzle(puzzle, { countAll: true });
    const reversed = solvePuzzle(reordered, { countAll: true });

    expect(reversed.classification).toBe('multiple');
    expect(reversed.proven).toBe(true);
    expect(reversed.solutions.map(solutionKey).sort()).toEqual(
      forward.solutions.map(solutionKey).sort(),
    );
    expect(reversed.solutions.map(solutionKey).sort()).toEqual(
      [MULTIPLE_SOLUTION_KEY_A, MULTIPLE_SOLUTION_KEY_B].sort(),
    );
  });

  it('classifies a rectangular puzzle with no valid candidate as none', () => {
    const result = solvePuzzle(nonePuzzle());

    expect(result.classification).toBe('none');
    expect(result.solutions).toEqual([]);
    expect(result.solutionCount).toBe(0);
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.errors).toEqual([]);
    expect(result.nodes).toBe(0);
  });

  it('classifies a node-budget-zero rectangular search as unknown', () => {
    const result = solvePuzzle(multiplePuzzle(), { nodeBudget: 0 });

    expect(result.classification).toBe('unknown');
    expect(result.solutions).toEqual([]);
    expect(result.solutionCount).toBe(0);
    expect(result.exhaustive).toBe(false);
    expect(result.proven).toBe(false);
    expect(result.budgetExhausted).toBe(true);
    expect(result.nodes).toBe(0);
  });

  it('classifies a budget-limited rectangular search as unknown, not unique', () => {
    const result = solvePuzzle(multiplePuzzle(), { nodeBudget: 1 });

    expect(result.classification).toBe('unknown');
    expect(result.classification === 'unique').toBe(false);
    expect(result.solutions).toEqual([]);
    expect(result.solutionCount).toBe(0);
    expect(result.exhaustive).toBe(false);
    expect(result.proven).toBe(false);
    expect(result.budgetExhausted).toBe(true);
    expect(result.nodes).toBe(1);
  });
});
