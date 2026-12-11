import rawPuzzle from '../fixtures/legacyPuzzles/4x4-001.json';
import { DEFAULT_PUZZLE } from '../../src/data';
import { PuzzleDefinitionError, parsePuzzle, parsePuzzleCatalog } from '../../src/data/schema';
import { validatePartition } from '../../src/domain/rules';

describe('parsePuzzle', () => {
  it('loads the versioned puzzle file', () => {
    const puzzle = parsePuzzle(rawPuzzle);
    expect(puzzle.id).toBe('4x4-001');
    expect(puzzle.version).toBe(1);
    expect(puzzle.width).toBe(4);
    expect(puzzle.height).toBe(4);
    expect('size' in puzzle).toBe(false);
    expect(puzzle.clues).toHaveLength(rawPuzzle.clues.length);
  });

  it('exposes a solution that forms a valid partition', () => {
    const result = validatePartition(DEFAULT_PUZZLE, DEFAULT_PUZZLE.solution);
    expect(result.valid).toBe(true);
  });

  it('rejects non-object data', () => {
    expect(() => parsePuzzle(null)).toThrow(PuzzleDefinitionError);
    expect(() => parsePuzzle(42)).toThrow(PuzzleDefinitionError);
  });

  it('rejects missing dimensions', () => {
    expect(() => parsePuzzle({ version: 1, id: 'x', clues: [] })).toThrow(PuzzleDefinitionError);
  });

  it('rejects a malformed clue', () => {
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', width: 4, height: 4, clues: [{ row: 0, col: 0 }] }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a clue value larger than the board', () => {
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', width: 4, height: 4, clues: [{ row: 0, col: 0, value: 99 }] }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a clue value of one', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4, height: 4,
        clues: [{ row: 0, col: 0, value: 1 }],
        solution: [{ row: 0, col: 0, width: 2, height: 2 }],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a solution rectangle covering a single cell', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4, height: 4,
        clues: [{ row: 0, col: 0, value: 2 }],
        solution: [{ row: 0, col: 0, width: 1, height: 1 }],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects duplicate clue locations', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4, height: 4,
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
        width: 4, height: 4,
        clues: [{ row: 0, col: 0, value: 16 }],
        solution: [{ row: 0, col: 0, width: 2, height: 2 }],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a missing solution', () => {
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', width: 4, height: 4, clues: [{ row: 0, col: 0, value: 16 }] }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a non-array solution', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4, height: 4,
        clues: [{ row: 0, col: 0, value: 16 }],
        solution: 'nope',
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a non-integer board dimension', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4.5,
        height: 4,
        clues: [],
        solution: [],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a non-integer clue coordinate', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4, height: 4,
        clues: [{ row: 0, col: 0.5, value: 4 }],
        solution: [],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects a non-integer clue value', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4, height: 4,
        clues: [{ row: 0, col: 0, value: 4.5 }],
        solution: [],
      }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('rejects non-integer solution geometry', () => {
    expect(() =>
      parsePuzzle({
        version: 1,
        id: 'x',
        width: 4,
        height: 4,
        clues: [{ row: 0, col: 0, value: 16 }],
        solution: [{ row: 0, col: 0, width: 2.5, height: 2 }],
      }),
    ).toThrow(PuzzleDefinitionError);
  });
});

describe('dimension normalization', () => {
  const fullRectPuzzle = {
    version: 1,
    id: '8x10-fixture',
    width: 8,
    height: 10,
    clues: [{ row: 0, col: 0, value: 80 }],
    solution: [{ row: 0, col: 0, width: 8, height: 10 }],
  };

  it('normalizes legacy size to width and height', () => {
    const puzzle = parsePuzzle({
      version: 1,
      id: 'legacy-4',
      size: 4,
      clues: [{ row: 0, col: 0, value: 16 }],
      solution: [{ row: 0, col: 0, width: 4, height: 4 }],
    });

    expect(puzzle).toEqual({
      version: 1,
      id: 'legacy-4',
      width: 4,
      height: 4,
      clues: [{ row: 0, col: 0, value: 16 }],
      solution: [{ row: 0, col: 0, width: 4, height: 4 }],
    });
    expect('size' in puzzle).toBe(false);
  });

  it('normalizes a new rectangular puzzle', () => {
    const puzzle = parsePuzzle(fullRectPuzzle);
    expect(puzzle.width).toBe(8);
    expect(puzzle.height).toBe(10);
    expect('size' in puzzle).toBe(false);
  });

  it('accepts a square expressed with width and height', () => {
    const puzzle = parsePuzzle({
      version: 1,
      id: 'new-square-4',
      width: 4,
      height: 4,
      clues: [{ row: 0, col: 0, value: 16 }],
      solution: [{ row: 0, col: 0, width: 4, height: 4 }],
    });
    expect([puzzle.width, puzzle.height]).toEqual([4, 4]);
  });

  it.each([
    ['size with width', { version: 1, id: 'x', size: 4, width: 4, clues: [] }],
    ['size with height', { version: 1, id: 'x', size: 4, height: 4, clues: [] }],
    ['size with both', { version: 1, id: 'x', size: 4, width: 4, height: 4, clues: [] }],
    ['width only', { version: 1, id: 'x', width: 4, clues: [] }],
    ['height only', { version: 1, id: 'x', height: 4, clues: [] }],
    ['no dimensions', { version: 1, id: 'x', clues: [] }],
    ['zero size', { version: 1, id: 'x', size: 0, clues: [] }],
    ['negative size', { version: 1, id: 'x', size: -4, clues: [] }],
    ['fractional size', { version: 1, id: 'x', size: 4.5, clues: [] }],
    ['string size', { version: 1, id: 'x', size: '4', clues: [] }],
    ['zero width', { version: 1, id: 'x', width: 0, height: 4, clues: [] }],
    ['negative height', { version: 1, id: 'x', width: 4, height: -1, clues: [] }],
    ['fractional width', { version: 1, id: 'x', width: 4.5, height: 4, clues: [] }],
    ['NaN width', { version: 1, id: 'x', width: NaN, height: 4, clues: [] }],
    ['Infinity height', { version: 1, id: 'x', width: 4, height: Infinity, clues: [] }],
    ['negative Infinity width', { version: 1, id: 'x', width: -Infinity, height: 4, clues: [] }],
    ['string width', { version: 1, id: 'x', width: '4', height: 4, clues: [] }],
    ['boolean height', { version: 1, id: 'x', width: 4, height: true, clues: [] }],
    ['null width', { version: 1, id: 'x', width: null, height: 4, clues: [] }],
  ])('rejects %s', (_label, raw) => {
    expect(() => parsePuzzle(raw)).toThrow(PuzzleDefinitionError);
  });

  it('preserves own-property presence when a dimension value is undefined', () => {
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', width: undefined, height: 4, clues: [] }),
    ).toThrow(PuzzleDefinitionError);
    expect(() =>
      parsePuzzle({ version: 1, id: 'x', size: 4, width: undefined, clues: [] }),
    ).toThrow(PuzzleDefinitionError);
  });

  it('parses a mixed legacy and new-format catalog', () => {
    const catalog = parsePuzzleCatalog([
      {
        version: 1,
        id: 'legacy-4',
        size: 4,
        clues: [{ row: 0, col: 0, value: 16 }],
        solution: [{ row: 0, col: 0, width: 4, height: 4 }],
      },
      fullRectPuzzle,
    ]);

    expect(catalog.map((puzzle) => [puzzle.id, puzzle.width, puzzle.height])).toEqual([
      ['legacy-4', 4, 4],
      ['8x10-fixture', 8, 10],
    ]);
    expect(catalog.every((puzzle) => !('size' in puzzle))).toBe(true);
  });
});
