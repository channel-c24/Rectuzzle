import type { Clue, Coord, Puzzle, PuzzleCatalog, Rect } from './types';
import { isWithinBoard, rectArea, rectsOverlap } from './geometry';

export type ValidationErrorCode =
  | 'INVALID_VERSION'
  | 'INVALID_ID'
  | 'INVALID_DIMENSIONS'
  | 'INVALID_COORDINATE'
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
  | 'UNIT_RECT'
  | 'MISSING_SOLUTION'
  | 'INVALID_SOLUTION'
  | 'EMPTY_CATALOG'
  | 'DUPLICATE_PUZZLE_ID';

export interface ValidationError {
  readonly code: ValidationErrorCode;
  readonly message: string;
  /**
   * Optional structured values for UI translation. The domain layer never
   * imports the i18n layer; it only exposes the raw values a translation
   * template may interpolate.
   */
  readonly params?: Readonly<Record<string, string | number>>;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: readonly ValidationError[];
}

export const MIN_RECT_AREA = 2;

function toResult(errors: ValidationError[]): ValidationResult {
  return { valid: errors.length === 0, errors };
}

function isIntegerRect(rect: Rect): boolean {
  return (
    Number.isInteger(rect.row) &&
    Number.isInteger(rect.col) &&
    Number.isInteger(rect.width) &&
    Number.isInteger(rect.height)
  );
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
  if (!isWithinBoard(puzzle.width, puzzle.height, rect)) {
    errors.push({ code: 'OUT_OF_BOUNDS', message: `${label} is outside the board.` });
  }
  const clues = cluesInRect(puzzle.clues, rect);
  if (clues.length === 0) {
    errors.push({ code: 'NO_CLUE', message: `${label} must contain exactly one clue.` });
  } else if (clues.length > 1) {
    errors.push({
      code: 'MULTIPLE_CLUES',
      message: `${label} must contain exactly one clue (found ${clues.length}).`,
      params: { count: clues.length },
    });
  } else if (rectArea(rect) !== clues[0]!.value) {
    errors.push({
      code: 'AREA_MISMATCH',
      message: `${label} area must equal its clue value (${clues[0]!.value}).`,
      params: { value: clues[0]!.value },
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

  const coverage = new Array<boolean>(puzzle.width * puzzle.height).fill(false);
  for (const rect of rects) {
    for (let row = rect.row; row < rect.row + rect.height; row++) {
      if (row < 0 || row >= puzzle.height) {
        continue;
      }
      for (let col = rect.col; col < rect.col + rect.width; col++) {
        if (col < 0 || col >= puzzle.width) {
          continue;
        }
        coverage[row * puzzle.width + col] = true;
      }
    }
  }
  const uncovered = coverage.reduce((total, covered) => total + (covered ? 0 : 1), 0);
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
  if (
    !Number.isInteger(puzzle.width) ||
    puzzle.width < 1 ||
    !Number.isInteger(puzzle.height) ||
    puzzle.height < 1
  ) {
    errors.push({
      code: 'INVALID_DIMENSIONS',
      message: 'Board width and height must be positive integers.',
    });
    return toResult(errors);
  }

  const maxArea = puzzle.width * puzzle.height;

  if (puzzle.clues.length === 0) {
    errors.push({ code: 'NO_CLUES', message: 'Puzzle must contain at least one clue.' });
  }

  const seen = new Set<string>();
  for (const clue of puzzle.clues) {
    if (!Number.isInteger(clue.row) || !Number.isInteger(clue.col)) {
      errors.push({
        code: 'INVALID_COORDINATE',
        message: `Clue at (${clue.row}, ${clue.col}) must use integer row and column.`,
      });
    }
    if (!Number.isInteger(clue.value) || clue.value < MIN_RECT_AREA || clue.value > maxArea) {
      errors.push({
        code: 'INVALID_CLUE_VALUE',
        message: `Clue value must be between ${MIN_RECT_AREA} and ${maxArea}.`,
      });
    }
    if (
      clue.row < 0 ||
      clue.col < 0 ||
      clue.row >= puzzle.height ||
      clue.col >= puzzle.width
    ) {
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

  const solution = puzzle.solution as readonly Rect[] | undefined;
  if (!Array.isArray(solution) || solution.length === 0) {
    errors.push({ code: 'MISSING_SOLUTION', message: 'Puzzle must include a non-empty solution.' });
  } else {
    solution.forEach((rect, index) => {
      if (!isIntegerRect(rect)) {
        errors.push({
          code: 'INVALID_COORDINATE',
          message: `Solution rectangle ${index + 1} must use integer row, column, width and height.`,
        });
      }
      if (rectArea(rect) < MIN_RECT_AREA) {
        errors.push({
          code: 'UNIT_RECT',
          message: `Solution rectangle ${index + 1} must cover at least ${MIN_RECT_AREA} cells.`,
        });
      }
    });
    const solutionResult = validatePartition(puzzle, solution);
    for (const error of solutionResult.errors) {
      errors.push({ code: 'INVALID_SOLUTION', message: `Solution is invalid: ${error.message}` });
    }
  }

  return toResult(errors);
}

export function validatePuzzleCatalog(puzzles: PuzzleCatalog): ValidationResult {
  const errors: ValidationError[] = [];

  if (puzzles.length === 0) {
    errors.push({ code: 'EMPTY_CATALOG', message: 'Catalog must contain at least one puzzle.' });
  }

  const seenIds = new Set<string>();
  puzzles.forEach((puzzle, index) => {
    const label = `Puzzle ${index + 1}`;
    const definition = validatePuzzleDefinition(puzzle);
    for (const error of definition.errors) {
      errors.push({ code: error.code, message: `${label}: ${error.message}` });
    }
    if (seenIds.has(puzzle.id)) {
      errors.push({
        code: 'DUPLICATE_PUZZLE_ID',
        message: `${label}: duplicate puzzle id "${puzzle.id}".`,
      });
    }
    seenIds.add(puzzle.id);
  });

  return toResult(errors);
}
