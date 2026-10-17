import type { Clue, Puzzle, Rect } from '../domain/types';
import { validatePuzzleDefinition } from '../domain/rules';

export class PuzzleDefinitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PuzzleDefinitionError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toClue(value: unknown): Clue {
  if (!isRecord(value)) {
    throw new PuzzleDefinitionError('Clue must be an object.');
  }
  const { row, col, value: clueValue } = value;
  if (typeof row !== 'number' || typeof col !== 'number' || typeof clueValue !== 'number') {
    throw new PuzzleDefinitionError('Clue requires numeric row, col and value.');
  }
  return { row, col, value: clueValue };
}

function toRect(value: unknown): Rect {
  if (!isRecord(value)) {
    throw new PuzzleDefinitionError('Rectangle must be an object.');
  }
  const { row, col, width, height } = value;
  if (
    typeof row !== 'number' ||
    typeof col !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    throw new PuzzleDefinitionError('Rectangle requires numeric row, col, width and height.');
  }
  return { row, col, width, height };
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw)) {
    throw new PuzzleDefinitionError('Puzzle must be an object.');
  }

  const { version, id, size, clues, solution } = raw;

  if (typeof version !== 'number') {
    throw new PuzzleDefinitionError('Puzzle version must be a number.');
  }
  if (typeof id !== 'string') {
    throw new PuzzleDefinitionError('Puzzle id must be a string.');
  }
  if (typeof size !== 'number') {
    throw new PuzzleDefinitionError('Board size must be a number.');
  }
  if (!Array.isArray(clues)) {
    throw new PuzzleDefinitionError('Puzzle clues must be an array.');
  }

  let solutionRects: readonly Rect[] | undefined;
  if (solution !== undefined) {
    if (!Array.isArray(solution)) {
      throw new PuzzleDefinitionError('Puzzle solution must be an array.');
    }
    solutionRects = solution.map(toRect);
  }

  const puzzle: Puzzle = {
    version,
    id,
    size,
    clues: clues.map(toClue),
    ...(solutionRects ? { solution: solutionRects } : {}),
  };

  const validation = validatePuzzleDefinition(puzzle);
  if (!validation.valid) {
    throw new PuzzleDefinitionError(
      `Invalid puzzle definition: ${validation.errors.map((error) => error.message).join(' ')}`,
    );
  }

  return puzzle;
}
