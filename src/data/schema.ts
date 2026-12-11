import type { Clue, Puzzle, PuzzleCatalog, Rect } from '../domain/types';
import { validatePuzzleCatalog, validatePuzzleDefinition } from '../domain/rules';

export class PuzzleDefinitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PuzzleDefinitionError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function toClue(value: unknown): Clue {
  if (!isRecord(value)) {
    throw new PuzzleDefinitionError('Clue must be an object.');
  }
  const { row, col, value: clueValue } = value;
  if (!isInteger(row) || !isInteger(col) || !isInteger(clueValue)) {
    throw new PuzzleDefinitionError('Clue requires integer row, col and value.');
  }
  return { row, col, value: clueValue };
}

function toRect(value: unknown): Rect {
  if (!isRecord(value)) {
    throw new PuzzleDefinitionError('Rectangle must be an object.');
  }
  const { row, col, width, height } = value;
  if (!isInteger(row) || !isInteger(col) || !isInteger(width) || !isInteger(height)) {
    throw new PuzzleDefinitionError('Rectangle requires integer row, col, width and height.');
  }
  return { row, col, width, height };
}

function readDimensions(raw: Record<string, unknown>): { width: number; height: number } {
  const hasSize = Object.prototype.hasOwnProperty.call(raw, 'size');
  const hasWidth = Object.prototype.hasOwnProperty.call(raw, 'width');
  const hasHeight = Object.prototype.hasOwnProperty.call(raw, 'height');

  if (hasSize && (hasWidth || hasHeight)) {
    throw new PuzzleDefinitionError('Puzzle must not mix "size" with "width"/"height".');
  }

  if (hasSize) {
    const size = raw.size;
    if (!isInteger(size) || size < 1) {
      throw new PuzzleDefinitionError('Board size must be a positive integer.');
    }
    return { width: size, height: size };
  }

  if (!hasWidth && !hasHeight) {
    throw new PuzzleDefinitionError('Puzzle requires either "size" or both "width" and "height".');
  }

  if (!hasWidth || !hasHeight) {
    throw new PuzzleDefinitionError('Puzzle requires both "width" and "height".');
  }

  const width = raw.width;
  const height = raw.height;
  if (!isInteger(width) || width < 1 || !isInteger(height) || height < 1) {
    throw new PuzzleDefinitionError('Board width and height must be positive integers.');
  }

  return { width, height };
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw)) {
    throw new PuzzleDefinitionError('Puzzle must be an object.');
  }

  const { version, id, clues, solution } = raw;
  const { width, height } = readDimensions(raw);

  if (!isInteger(version)) {
    throw new PuzzleDefinitionError('Puzzle version must be an integer.');
  }
  if (typeof id !== 'string') {
    throw new PuzzleDefinitionError('Puzzle id must be a string.');
  }
  if (!Array.isArray(clues)) {
    throw new PuzzleDefinitionError('Puzzle clues must be an array.');
  }
  if (!Array.isArray(solution)) {
    throw new PuzzleDefinitionError('Puzzle solution must be an array.');
  }

  const puzzle: Puzzle = {
    version,
    id,
    width,
    height,
    clues: clues.map(toClue),
    solution: solution.map(toRect),
  };

  const validation = validatePuzzleDefinition(puzzle);
  if (!validation.valid) {
    throw new PuzzleDefinitionError(
      `Invalid puzzle definition: ${validation.errors.map((error) => error.message).join(' ')}`,
    );
  }

  return puzzle;
}

export function parsePuzzleCatalog(raw: unknown): PuzzleCatalog {
  if (!Array.isArray(raw)) {
    throw new PuzzleDefinitionError('Puzzle catalog must be an array.');
  }

  const puzzles = raw.map((entry, index) => {
    try {
      return parsePuzzle(entry);
    } catch (error) {
      if (error instanceof PuzzleDefinitionError) {
        throw new PuzzleDefinitionError(`Puzzle ${index + 1}: ${error.message}`);
      }
      throw error;
    }
  });

  const validation = validatePuzzleCatalog(puzzles);
  if (!validation.valid) {
    throw new PuzzleDefinitionError(
      `Invalid puzzle catalog: ${validation.errors.map((error) => error.message).join(' ')}`,
    );
  }

  return puzzles;
}
