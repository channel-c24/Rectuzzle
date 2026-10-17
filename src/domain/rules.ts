import type { Clue, Coord, Puzzle, Rect } from './types';
import { isWithinBoard, rectArea, rectsOverlap } from './geometry';

export type ValidationErrorCode =
  | 'INVALID_VERSION'
  | 'INVALID_ID'
  | 'INVALID_SIZE'
  | 'NO_CLUES'
  | 'OUT_OF_BOUNDS'
  | 'INVALID_CLUE_VALUE'
  | 'DUPLICATE_CLUE'
  | 'EMPTY_RECT'
  | 'NO_CLUE'
  | 'MULTIPLE_CLUES'
  | 'AREA_MISMATCH'
  | 'OVERLAP'
  | 'INCOMPLETE_COVERAGE'
  | 'INVALID_SOLUTION';

export interface ValidationError {
  readonly code: ValidationErrorCode;
  readonly message: string;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: readonly ValidationError[];
}

function toResult(errors: ValidationError[]): ValidationResult {
  return { valid: errors.length === 0, errors };
}

export function containsCell(rect: Rect, cell: Coord): boolean {
  return (
    cell.row >= rect.row &&
    cell.row < rect.row + rect.height &&
    cell.col >= rect.col &&
    cell.col < rect.col + rect.width
  );
}

export function cluesInRect(clues: readonly Clue[], rect: Rect): Clue[] {
  return clues.filter((clue) => containsCell(rect, clue));
}

function checkRect(puzzle: Puzzle, rect: Rect, label: string, errors: ValidationError[]): void {
  if (rectArea(rect) <= 0) {
    errors.push({ code: 'EMPTY_RECT', message: `${label} must cover at least one cell.` });
    return;
  }
  if (!isWithinBoard(puzzle.size, rect)) {
    errors.push({ code: 'OUT_OF_BOUNDS', message: `${label} is outside the board.` });
  }
  const clues = cluesInRect(puzzle.clues, rect);
  if (clues.length === 0) {
    errors.push({ code: 'NO_CLUE', message: `${label} must contain exactly one clue.` });
  } else if (clues.length > 1) {
    errors.push({
      code: 'MULTIPLE_CLUES',
      message: `${label} must contain exactly one clue (found ${clues.length}).`,
    });
  } else if (rectArea(rect) !== clues[0]!.value) {
    errors.push({
      code: 'AREA_MISMATCH',
      message: `${label} area must equal its clue value (${clues[0]!.value}).`,
    });
  }
}

export function validateMove(
  puzzle: Puzzle,
  placedRects: readonly Rect[],
  rect: Rect,
): ValidationResult {
  const errors: ValidationError[] = [];
  checkRect(puzzle, rect, 'Rectangle', errors);
  if (placedRects.some((placed) => rectsOverlap(placed, rect))) {
    errors.push({ code: 'OVERLAP', message: 'Rectangle overlaps an existing one.' });
  }
  return toResult(errors);
}

export function validatePartition(puzzle: Puzzle, rects: readonly Rect[]): ValidationResult {
  const errors: ValidationError[] = [];

  rects.forEach((rect, index) => {
    checkRect(puzzle, rect, `Rectangle ${index + 1}`, errors);
  });

  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectsOverlap(rects[i]!, rects[j]!)) {
        errors.push({ code: 'OVERLAP', message: `Rectangles ${i + 1} and ${j + 1} overlap.` });
      }
    }
  }

  let uncovered = 0;
  for (let row = 0; row < puzzle.size; row++) {
    for (let col = 0; col < puzzle.size; col++) {
      if (!rects.some((rect) => containsCell(rect, { row, col }))) {
        uncovered++;
      }
    }
  }
  if (uncovered > 0) {
    errors.push({
      code: 'INCOMPLETE_COVERAGE',
      message: `Every cell must be covered (${uncovered} left).`,
    });
  }

  return toResult(errors);
}

export function isCompletePartition(puzzle: Puzzle, rects: readonly Rect[]): boolean {
  return validatePartition(puzzle, rects).valid;
}

export function validatePuzzleDefinition(puzzle: Puzzle): ValidationResult {
  const errors: ValidationError[] = [];

  if (!Number.isInteger(puzzle.version) || puzzle.version < 1) {
    errors.push({ code: 'INVALID_VERSION', message: 'Puzzle version must be a positive integer.' });
  }
  if (typeof puzzle.id !== 'string' || puzzle.id.length === 0) {
    errors.push({ code: 'INVALID_ID', message: 'Puzzle id must be a non-empty string.' });
  }
  if (!Number.isInteger(puzzle.size) || puzzle.size < 1) {
    errors.push({ code: 'INVALID_SIZE', message: 'Board size must be a positive integer.' });
    return toResult(errors);
  }

  const maxArea = puzzle.size * puzzle.size;

  if (puzzle.clues.length === 0) {
    errors.push({ code: 'NO_CLUES', message: 'Puzzle must contain at least one clue.' });
  }

  const seen = new Set<string>();
  for (const clue of puzzle.clues) {
    if (!Number.isInteger(clue.value) || clue.value < 1 || clue.value > maxArea) {
      errors.push({
        code: 'INVALID_CLUE_VALUE',
        message: `Clue value must be between 1 and ${maxArea}.`,
      });
    }
    if (clue.row < 0 || clue.col < 0 || clue.row >= puzzle.size || clue.col >= puzzle.size) {
      errors.push({
        code: 'OUT_OF_BOUNDS',
        message: `Clue at (${clue.row}, ${clue.col}) is outside the board.`,
      });
    }
    const key = `${clue.row}:${clue.col}`;
    if (seen.has(key)) {
      errors.push({
        code: 'DUPLICATE_CLUE',
        message: `Duplicate clue at (${clue.row}, ${clue.col}).`,
      });
    }
    seen.add(key);
  }

  if (puzzle.solution) {
    const solutionResult = validatePartition(puzzle, puzzle.solution);
    for (const error of solutionResult.errors) {
      errors.push({ code: 'INVALID_SOLUTION', message: `Solution is invalid: ${error.message}` });
    }
  }

  return toResult(errors);
}
