import { DEFAULT_PUZZLE } from '../../src/data';
import type { Coord, Puzzle, Rect } from '../../src/domain/types';
import { normalizeRect } from '../../src/domain/geometry';
import {
  isCompletePartition,
  validateMove,
  validatePartition,
  validatePuzzleCatalog,
  validatePuzzleDefinition,
} from '../../src/domain/rules';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const puzzle = DEFAULT_PUZZLE;
const solution: readonly Rect[] = puzzle.solution;
const firstClue = puzzle.clues[0]!;

function unitRectAt(coord: Coord): Rect {
  return { row: coord.row, col: coord.col, width: 1, height: 1 };
}

function cellWithoutClue(): Coord {
  for (let row = 0; row < puzzle.height; row++) {
    for (let col = 0; col < puzzle.width; col++) {
      if (!puzzle.clues.some((clue) => clue.row === row && clue.col === col)) {
        return { row, col };
      }
    }
  }
  throw new Error('Expected at least one cell without a clue.');
}

function codes(errors: readonly { code: string }[]): string[] {
  return errors.map((error) => error.code);
}

describe('validateMove', () => {
  it('accepts a rectangle with exactly one clue and matching area', () => {
    const result = validateMove(puzzle, [], solution[0]!);
    expect(result.valid).toBe(true);
  });

  it('rejects a rectangle whose area does not match the clue', () => {
    const result = validateMove(puzzle, [], unitRectAt(firstClue));
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('AREA_MISMATCH');
  });

  it('rejects a rectangle that contains no clue', () => {
    const result = validateMove(puzzle, [], unitRectAt(cellWithoutClue()));
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('NO_CLUE');
  });

  it('rejects a rectangle that contains more than one clue', () => {
    const result = validateMove(puzzle, [], normalizeRect(firstClue, puzzle.clues[1]!));
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('MULTIPLE_CLUES');
  });

  it('rejects a rectangle that leaves the board', () => {
    const result = validateMove(puzzle, [], {
      row: puzzle.height - 1,
      col: puzzle.width - 1,
      width: 2,
      height: 2,
    });
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('OUT_OF_BOUNDS');
  });

  it('rejects a rectangle that overlaps an existing placement', () => {
    const result = validateMove(puzzle, [solution[0]!], solution[0]!);
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('OVERLAP');
  });
});

describe('validatePartition', () => {
  it('accepts the known solution', () => {
    const result = validatePartition(puzzle, solution);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(isCompletePartition(puzzle, solution)).toBe(true);
  });

  it('rejects an incomplete board', () => {
    const result = validatePartition(puzzle, solution.slice(0, solution.length - 1));
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('INCOMPLETE_COVERAGE');
  });

  it('rejects a partition with overlapping rectangles', () => {
    const overlapping: Rect[] = [solution[0]!, { ...solution[0]! }];
    const result = validatePartition(puzzle, overlapping);
    expect(codes(result.errors)).toContain('OVERLAP');
  });

  it('rejects a partition with a rectangle whose area is wrong', () => {
    const result = validatePartition(puzzle, [unitRectAt(firstClue)]);
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('AREA_MISMATCH');
  });
});

describe('validatePuzzleDefinition', () => {
  it('accepts the bundled puzzle', () => {
    expect(validatePuzzleDefinition(puzzle).valid).toBe(true);
  });

  it('rejects a non-positive board dimension', () => {
    const bad: Puzzle = { ...puzzle, width: 0 };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_DIMENSIONS');
    const badHeight: Puzzle = { ...puzzle, height: 0 };
    expect(codes(validatePuzzleDefinition(badHeight).errors)).toContain('INVALID_DIMENSIONS');
  });

  it('rejects a puzzle with no clues', () => {
    const bad: Puzzle = { ...puzzle, clues: [] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('NO_CLUES');
  });

  it('rejects an out-of-bounds clue', () => {
    const bad: Puzzle = { ...puzzle, clues: [...puzzle.clues, { row: 4, col: 0, value: 4 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('OUT_OF_BOUNDS');
  });

  it('rejects an invalid clue value', () => {
    const bad: Puzzle = { ...puzzle, clues: [{ row: 0, col: 0, value: 0 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_CLUE_VALUE');
  });

  it('rejects a clue value of one', () => {
    const bad: Puzzle = { ...puzzle, clues: [{ row: 0, col: 0, value: 1 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_CLUE_VALUE');
  });

  it('rejects duplicate clue locations', () => {
    const bad: Puzzle = { ...puzzle, clues: [...puzzle.clues, { ...puzzle.clues[0]! }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('DUPLICATE_CLUE');
  });

  it('rejects an invalid embedded solution', () => {
    const bad: Puzzle = { ...puzzle, solution: solution.slice(0, 2) };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SOLUTION');
  });

  it('rejects an invalid version and id', () => {
    expect(codes(validatePuzzleDefinition({ ...puzzle, version: 0 }).errors)).toContain(
      'INVALID_VERSION',
    );
    expect(codes(validatePuzzleDefinition({ ...puzzle, id: '' }).errors)).toContain('INVALID_ID');
  });

  it('rejects a non-integer version and dimension', () => {
    expect(codes(validatePuzzleDefinition({ ...puzzle, version: 1.5 }).errors)).toContain(
      'INVALID_VERSION',
    );
    expect(codes(validatePuzzleDefinition({ ...puzzle, width: 4.5 }).errors)).toContain(
      'INVALID_DIMENSIONS',
    );
    expect(codes(validatePuzzleDefinition({ ...puzzle, height: 4.5 }).errors)).toContain(
      'INVALID_DIMENSIONS',
    );
  });

  it('rejects non-integer clue coordinates', () => {
    const bad: Puzzle = { ...puzzle, clues: [{ row: 0.5, col: 0, value: 4 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_COORDINATE');
  });

  it('rejects a non-integer clue value', () => {
    const bad: Puzzle = { ...puzzle, clues: [{ row: 0, col: 0, value: 4.5 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_CLUE_VALUE');
  });

  it('rejects a missing solution', () => {
    const bad = { ...puzzle, solution: undefined } as unknown as Puzzle;
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('MISSING_SOLUTION');
  });

  it('rejects an empty solution', () => {
    const bad: Puzzle = { ...puzzle, solution: [] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('MISSING_SOLUTION');
  });

  it('rejects non-integer solution geometry', () => {
    const bad: Puzzle = {
      ...puzzle,
      solution: [{ row: 0, col: 0, width: 2.5, height: 2 }, ...puzzle.solution.slice(1)],
    };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_COORDINATE');
  });

  it('rejects a unit solution rectangle', () => {
    const bad: Puzzle = {
      ...puzzle,
      solution: [{ row: 0, col: 0, width: 1, height: 1 }, ...puzzle.solution.slice(1)],
    };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('UNIT_RECT');
  });

  it('rejects a solution rectangle that contains no clue', () => {
    const bad: Puzzle = {
      ...puzzle,
      solution: [{ row: 0, col: 1, width: 1, height: 1 }, ...puzzle.solution.slice(1)],
    };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SOLUTION');
  });

  it('rejects a solution rectangle that contains multiple clues', () => {
    const bad: Puzzle = { ...puzzle, solution: [{ row: 0, col: 0, width: 4, height: 4 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SOLUTION');
  });

  it('rejects an overlapping solution', () => {
    const bad: Puzzle = {
      ...puzzle,
      solution: [
        { row: 0, col: 0, width: 2, height: 2 },
        { row: 0, col: 1, width: 2, height: 2 },
      ],
    };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SOLUTION');
  });

  it('rejects an out-of-bounds solution rectangle', () => {
    const bad: Puzzle = { ...puzzle, solution: [{ row: 3, col: 3, width: 2, height: 2 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SOLUTION');
  });

  it('rejects a solution that leaves cells uncovered', () => {
    const bad: Puzzle = { ...puzzle, solution: puzzle.solution.slice(0, puzzle.solution.length - 1) };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SOLUTION');
  });
});

describe('rectangular boards', () => {
  const threeByTwo: Puzzle = {
    version: 1,
    id: '3x2-test',
    width: 3,
    height: 2,
    clues: [
      { row: 0, col: 0, value: 3 },
      { row: 1, col: 0, value: 3 },
    ],
    solution: [
      { row: 0, col: 0, width: 3, height: 1 },
      { row: 1, col: 0, width: 3, height: 1 },
    ],
  };

  const twoByThree: Puzzle = {
    version: 1,
    id: '2x3-test',
    width: 2,
    height: 3,
    clues: [
      { row: 0, col: 0, value: 2 },
      { row: 1, col: 0, value: 4 },
    ],
    solution: [
      { row: 0, col: 0, width: 2, height: 1 },
      { row: 1, col: 0, width: 2, height: 2 },
    ],
  };

  it('accepts a valid rectangular definition and partition', () => {
    expect(validatePuzzleDefinition(threeByTwo).valid).toBe(true);
    expect(validatePartition(threeByTwo, threeByTwo.solution).valid).toBe(true);
    expect(isCompletePartition(threeByTwo, threeByTwo.solution)).toBe(true);
  });

  it('covers every cell when width differs from height', () => {
    expect(validatePuzzleDefinition(twoByThree).valid).toBe(true);
    expect(validatePartition(twoByThree, twoByThree.solution).valid).toBe(true);

    const missingOneCell = twoByThree.solution.slice(0, 1);
    expect(codes(validatePartition(twoByThree, missingOneCell).errors)).toContain(
      'INCOMPLETE_COVERAGE',
    );
  });

  it('rejects a rectangle that overflows the width', () => {
    const result = validateMove(threeByTwo, [], { row: 0, col: 1, width: 3, height: 1 });
    expect(codes(result.errors)).toContain('OUT_OF_BOUNDS');
  });

  it('rejects a rectangle that overflows the height', () => {
    const result = validateMove(threeByTwo, [], { row: 1, col: 0, width: 3, height: 2 });
    expect(codes(result.errors)).toContain('OUT_OF_BOUNDS');
  });

  it('accepts a clue on the last row and column', () => {
    const withCornerClue: Puzzle = {
      ...twoByThree,
      clues: [
        { row: 0, col: 0, value: 4 },
        { row: 2, col: 1, value: 2 },
      ],
      solution: [
        { row: 0, col: 0, width: 2, height: 2 },
        { row: 2, col: 0, width: 2, height: 1 },
      ],
    };
    expect(validatePuzzleDefinition(withCornerClue).valid).toBe(true);
  });

  it('rejects clues outside the rectangular bounds', () => {
    const badRow: Puzzle = { ...twoByThree, clues: [{ row: 3, col: 0, value: 2 }] };
    expect(codes(validatePuzzleDefinition(badRow).errors)).toContain('OUT_OF_BOUNDS');

    const badCol: Puzzle = { ...twoByThree, clues: [{ row: 0, col: 2, value: 2 }] };
    expect(codes(validatePuzzleDefinition(badCol).errors)).toContain('OUT_OF_BOUNDS');
  });

  it('enforces the rectangular board area for clue values', () => {
    const bad: Puzzle = { ...twoByThree, clues: [{ row: 0, col: 0, value: 7 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_CLUE_VALUE');
  });
});

describe('validatePuzzleCatalog', () => {
  it('accepts a catalog with a single valid puzzle', () => {
    const result = validatePuzzleCatalog([puzzle]);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects an empty catalog', () => {
    expect(codes(validatePuzzleCatalog([]).errors)).toContain('EMPTY_CATALOG');
  });

  it('rejects duplicate puzzle ids', () => {
    expect(codes(validatePuzzleCatalog([puzzle, puzzle]).errors)).toContain('DUPLICATE_PUZZLE_ID');
  });

  it('surfaces the error of an invalid puzzle in the catalog', () => {
    const invalid: Puzzle = { ...puzzle, clues: [] };
    expect(codes(validatePuzzleCatalog([puzzle, invalid]).errors)).toContain('NO_CLUES');
  });
});
