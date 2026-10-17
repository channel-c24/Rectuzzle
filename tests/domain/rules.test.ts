import { DEFAULT_PUZZLE } from '../../src/data';
import type { Puzzle, Rect } from '../../src/domain/types';
import {
  isCompletePartition,
  validateMove,
  validatePartition,
  validatePuzzleDefinition,
} from '../../src/domain/rules';

const puzzle = DEFAULT_PUZZLE;
const solution: readonly Rect[] = puzzle.solution!;

function codes(errors: readonly { code: string }[]): string[] {
  return errors.map((error) => error.code);
}

describe('validateMove', () => {
  it('accepts a rectangle with exactly one clue and matching area', () => {
    const result = validateMove(puzzle, [], { row: 0, col: 0, width: 2, height: 2 });
    expect(result.valid).toBe(true);
  });

  it('rejects a rectangle whose area does not match the clue', () => {
    const result = validateMove(puzzle, [], { row: 0, col: 0, width: 1, height: 1 });
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('AREA_MISMATCH');
  });

  it('rejects a rectangle that contains no clue', () => {
    const result = validateMove(puzzle, [], { row: 0, col: 1, width: 1, height: 1 });
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('NO_CLUE');
  });

  it('rejects a rectangle that contains more than one clue', () => {
    const result = validateMove(puzzle, [], { row: 0, col: 2, width: 1, height: 2 });
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('MULTIPLE_CLUES');
  });

  it('rejects a rectangle that leaves the board', () => {
    const result = validateMove(puzzle, [], { row: 3, col: 3, width: 2, height: 2 });
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('OUT_OF_BOUNDS');
  });

  it('rejects a rectangle that overlaps an existing placement', () => {
    const result = validateMove(puzzle, [{ row: 0, col: 0, width: 2, height: 2 }], {
      row: 1,
      col: 1,
      width: 2,
      height: 1,
    });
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
    const overlapping: Rect[] = [
      { row: 0, col: 0, width: 2, height: 2 },
      { row: 0, col: 1, width: 2, height: 2 },
    ];
    const result = validatePartition(puzzle, overlapping);
    expect(codes(result.errors)).toContain('OVERLAP');
  });

  it('rejects a partition with a rectangle whose area is wrong', () => {
    const altered = solution.map((rect, index) =>
      index === 0 ? { ...rect, width: 1 } : rect,
    );
    const result = validatePartition(puzzle, altered);
    expect(result.valid).toBe(false);
    expect(codes(result.errors)).toContain('AREA_MISMATCH');
  });
});

describe('validatePuzzleDefinition', () => {
  it('accepts the bundled puzzle', () => {
    expect(validatePuzzleDefinition(puzzle).valid).toBe(true);
  });

  it('rejects a non-positive board size', () => {
    const bad: Puzzle = { ...puzzle, size: 0 };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('INVALID_SIZE');
  });

  it('rejects a puzzle with no clues', () => {
    const bad: Puzzle = { ...puzzle, clues: [] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('NO_CLUES');
  });

  it('rejects an out-of-bounds clue', () => {
    const bad: Puzzle = { ...puzzle, clues: [...puzzle.clues, { row: 4, col: 0, value: 1 }] };
    expect(codes(validatePuzzleDefinition(bad).errors)).toContain('OUT_OF_BOUNDS');
  });

  it('rejects an invalid clue value', () => {
    const bad: Puzzle = { ...puzzle, clues: [{ row: 0, col: 0, value: 0 }] };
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
});
