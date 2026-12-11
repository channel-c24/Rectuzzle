import rawPuzzle from '../fixtures/legacyPuzzles/4x4-001.json';
import { DEFAULT_PUZZLE, PUZZLES, getPuzzleById } from '../../src/data';
import { PuzzleDefinitionError, parsePuzzleCatalog } from '../../src/data/schema';
import { validatePartition, validatePuzzleCatalog } from '../../src/domain/rules';
import type { Puzzle } from '../../src/domain/types';

function codes(errors: readonly { code: string }[]): string[] {
  return errors.map((error) => error.code);
}

describe('puzzle catalog', () => {
  it('exposes the bundled puzzle', () => {
    expect(PUZZLES).toHaveLength(999);
    expect(PUZZLES[0]!.id).toBe('c-001');
    expect(PUZZLES[998]!.id).toBe('c-999');
    expect(DEFAULT_PUZZLE).toBe(PUZZLES[0]);
    expect(PUZZLES.every((puzzle) => puzzle.width === puzzle.height)).toBe(true);
    expect(PUZZLES.every((puzzle) => !('size' in puzzle))).toBe(true);
  });

  it('exposes a solution that forms a valid partition', () => {
    expect(validatePartition(DEFAULT_PUZZLE, DEFAULT_PUZZLE.solution).valid).toBe(true);
  });

  it('resolves puzzles by id', () => {
    expect(getPuzzleById('c-001')).toBe(PUZZLES[0]);
    expect(getPuzzleById('4x4-001')).toBeUndefined();
    expect(getPuzzleById('missing')).toBeUndefined();
  });

  it('parses a valid catalog array', () => {
    const catalog = parsePuzzleCatalog([rawPuzzle]);
    expect(catalog).toHaveLength(1);
    expect(catalog[0]!.id).toBe('4x4-001');
  });

  it('parses multiple distinct puzzles', () => {
    const second = { ...rawPuzzle, id: '4x4-002' };
    const catalog = parsePuzzleCatalog([rawPuzzle, second]);
    expect(catalog.map((puzzle) => puzzle.id)).toEqual(['4x4-001', '4x4-002']);
  });

  it('rejects a non-array catalog', () => {
    expect(() => parsePuzzleCatalog(null)).toThrow(PuzzleDefinitionError);
    expect(() => parsePuzzleCatalog({})).toThrow(PuzzleDefinitionError);
  });

  it('rejects an empty catalog', () => {
    expect(() => parsePuzzleCatalog([])).toThrow(PuzzleDefinitionError);
  });

  it('rejects duplicate puzzle ids', () => {
    expect(() => parsePuzzleCatalog([rawPuzzle, rawPuzzle])).toThrow(PuzzleDefinitionError);
  });

  it('rejects a catalog containing an invalid puzzle', () => {
    expect(() =>
      parsePuzzleCatalog([rawPuzzle, { version: 1, id: 'bad', width: 4, height: 4, clues: [] }]),
    ).toThrow(PuzzleDefinitionError);
  });
});

describe('validatePuzzleCatalog', () => {
  it('accepts the bundled catalog', () => {
    expect(validatePuzzleCatalog(PUZZLES).valid).toBe(true);
  });

  it('rejects an empty catalog', () => {
    expect(codes(validatePuzzleCatalog([]).errors)).toContain('EMPTY_CATALOG');
  });

  it('rejects duplicate ids', () => {
    expect(codes(validatePuzzleCatalog([DEFAULT_PUZZLE, DEFAULT_PUZZLE]).errors)).toContain(
      'DUPLICATE_PUZZLE_ID',
    );
  });

  it('rejects a catalog containing an invalid puzzle', () => {
    const invalid: Puzzle = { ...DEFAULT_PUZZLE, clues: [] };
    expect(codes(validatePuzzleCatalog([invalid]).errors)).toContain('NO_CLUES');
  });
});
