import rawPuzzle from '../../src/data/puzzles/4x4-001.json';
import { DEFAULT_PUZZLE } from '../../src/data';
import { PuzzleDefinitionError, parsePuzzle } from '../../src/data/schema';
import { validatePartition } from '../../src/domain/rules';

describe('parsePuzzle', () => {
  it('loads the versioned puzzle file', () => {
    const puzzle = parsePuzzle(rawPuzzle);
    expect(puzzle.id).toBe('4x4-001');
    expect(puzzle.version).toBe(1);
    expect(puzzle.size).toBe(4);
    expect(puzzle.clues).toHaveLength(7);
  });

  it('exposes a solution that forms a valid partition', () => {
    const result = validatePartition(DEFAULT_PUZZLE, DEFAULT_PUZZLE.solution!);
    expect(result.valid).toBe(true);
  });

  it('rejects non-object data', () => {
    expect(() => parsePuzzle(null)).toThrow(PuzzleDefinitionError);
    expect(() => parsePuzzle(42)).toThrow(PuzzleDefinitionError);
  });

  it('rejects a missing board size', () => {
    expect(() => parsePuzzle({ version: 1, id: 'x', clues: [] })).toThrow(PuzzleDefinitionError);
  });

  it('rejects a malformed clue', () => {
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', size: 4, clues: [{ row: 0, col: 0 }] }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a clue value larger than the board', () => {
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', size: 4, clues: [{ row: 0, col: 0, value: 99 }] }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects duplicate clue locations', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        size: 4,
        clues: [
          { row: 0, col: 0, value: 4 },
          { row: 0, col: 0, value: 4 },
        ],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects an invalid embedded solution', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        size: 4,
        clues: [{ row: 0, col: 0, value: 16 }],
        solution: [{ row: 0, col: 0, width: 2, height: 2 }],
      }),
    ).toThrow(PuzzleDefinitionError);
  });
});
