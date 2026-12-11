import type { Clue, Puzzle, Rect } from '../../src/domain/types';
import { isWithinBoard, rectArea, rectsOverlap } from '../../src/domain/geometry';
import {
  MIN_RECT_AREA,
  containsCell,
  validatePartition,
  validatePuzzleDefinition,
} from '../../src/domain/rules';

export type SolverClassification = 'unique' | 'multiple' | 'none' | 'unknown' | 'malformed';

export interface SolverOptions {
  /**
   * Maximum number of search states the solver may enter. A state is counted
   * every time the recursive search is entered, including the root state.
   * Propagation work inside a state is not charged separately.
   */
  readonly nodeBudget?: number;
  /**
   * When true, continue searching after the second solution so the exact
   * solution count can be reported. When false (the default), stop as soon as
   * two distinct solutions have been found.
   */
  readonly countAll?: boolean;
}

export interface SolverResult {
  readonly classification: SolverClassification;
  readonly solutions: readonly (readonly Rect[])[];
  readonly solutionCount: number;
  /** True only when the whole search space was explored. */
  readonly exhaustive: boolean;
  readonly budgetExhausted: boolean;
  /** True when the classification is proven; false for unknown/malformed. */
  readonly proven: boolean;
  readonly nodes: number;
  readonly errors: readonly string[];
}

export const DEFAULT_NODE_BUDGET = 100_000;

function compareRects(a: Rect, b: Rect): number {
  return a.row - b.row || a.col - b.col || a.width - b.width || a.height - b.height;
}

export function normalizeSolution(rects: readonly Rect[]): Rect[] {
  return rects
    .map((rect) => ({ row: rect.row, col: rect.col, width: rect.width, height: rect.height }))
    .sort(compareRects);
}

export function solutionKey(rects: readonly Rect[]): string {
  return normalizeSolution(rects)
    .map((rect) => `${rect.row},${rect.col},${rect.width},${rect.height}`)
    .join('|');
}

/**
 * Enumerates every in-bounds rectangle that contains the given clue, contains
 * no other clue, and has an area equal to the clue value. Results are ordered
 * deterministically by row, column, width, then height.
 */
export function candidateRectangles(puzzle: Puzzle, clue: Clue): Rect[] {
  const candidates: Rect[] = [];
  const value = clue.value;

  for (let height = 1; height <= puzzle.height && height <= value; height += 1) {
    if (value % height !== 0) {
      continue;
    }
    const width = value / height;
    if (width > puzzle.width) {
      continue;
    }
    if (width * height < MIN_RECT_AREA) {
      continue;
    }

    const rowMin = Math.max(0, clue.row - height + 1);
    const rowMax = Math.min(clue.row, puzzle.height - height);
    const colMin = Math.max(0, clue.col - width + 1);
    const colMax = Math.min(clue.col, puzzle.width - width);

    for (let row = rowMin; row <= rowMax; row += 1) {
      for (let col = colMin; col <= colMax; col += 1) {
        const rect: Rect = { row, col, width, height };
        if (!isWithinBoard(puzzle.width, puzzle.height, rect)) {
          continue;
        }
        if (rectArea(rect) !== value) {
          continue;
        }
        if (!containsCell(rect, clue)) {
          continue;
        }
        const enclosed = puzzle.clues.filter((entry) => containsCell(rect, entry));
        if (enclosed.length !== 1) {
          continue;
        }
        candidates.push(rect);
      }
    }
  }

  candidates.sort(compareRects);
  return candidates;
}

function definitionErrors(puzzle: Puzzle): string[] {
  if (typeof puzzle !== 'object' || puzzle === null) {
    return ['Puzzle must be an object.'];
  }

  const record = puzzle as unknown as Record<string, unknown>;
  const errors: string[] = [];

  const version = record.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    errors.push('Puzzle version must be a positive integer.');
  }

  const id = record.id;
  if (typeof id !== 'string' || id.length === 0) {
    errors.push('Puzzle id must be a non-empty string.');
  }

  const width = record.width;
  const height = record.height;
  if (
    typeof width !== 'number' ||
    !Number.isInteger(width) ||
    width < 1 ||
    typeof height !== 'number' ||
    !Number.isInteger(height) ||
    height < 1
  ) {
    errors.push('Board width and height must be positive integers.');
    return errors;
  }

  const clues = record.clues;
  if (!Array.isArray(clues)) {
    errors.push('Puzzle clues must be an array.');
    return errors;
  }
  if (clues.length === 0) {
    errors.push('Puzzle must contain at least one clue.');
  }

  const maxArea = width * height;
  const seen = new Set<string>();

  clues.forEach((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      errors.push(`Clue ${index + 1} must be an object.`);
      return;
    }

    const clue = raw as Record<string, unknown>;
    const row = clue.row;
    const col = clue.col;
    const value = clue.value;

    if (
      typeof row !== 'number' ||
      !Number.isInteger(row) ||
      typeof col !== 'number' ||
      !Number.isInteger(col)
    ) {
      errors.push(`Clue ${index + 1} must use integer row and column.`);
      return;
    }

    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < MIN_RECT_AREA ||
      value > maxArea
    ) {
      errors.push(
        `Clue ${index + 1} value must be an integer between ${MIN_RECT_AREA} and ${maxArea}.`,
      );
    }

    if (row < 0 || col < 0 || row >= height || col >= width) {
      errors.push(`Clue ${index + 1} is outside the board.`);
    }

    const key = `${row}:${col}`;
    if (seen.has(key)) {
      errors.push(`Duplicate clue at (${row}, ${col}).`);
    }
    seen.add(key);
  });

  const solution = record.solution;
  if (!Array.isArray(solution)) {
    errors.push('Puzzle solution must be an array (it may be empty for a clue-only search).');
  } else if (solution.length > 0 && errors.length === 0) {
    try {
      const validation = validatePuzzleDefinition(puzzle);
      for (const error of validation.errors) {
        errors.push(`${error.code}: ${error.message}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`Puzzle definition could not be validated: ${message}`);
    }
  }

  return errors;
}

function malformedResult(errors: readonly string[]): SolverResult {
  return {
    classification: 'malformed',
    solutions: [],
    solutionCount: 0,
    exhaustive: false,
    budgetExhausted: false,
    proven: false,
    nodes: 0,
    errors,
  };
}

function provenNoneResult(nodes: number): SolverResult {
  return {
    classification: 'none',
    solutions: [],
    solutionCount: 0,
    exhaustive: true,
    budgetExhausted: false,
    proven: true,
    nodes,
    errors: [],
  };
}

/**
 * Deterministically searches for all valid partitions of the puzzle, subject
 * to the configured node budget. Rectangles are selected per clue; each
 * candidate contains exactly one clue and has area equal to that clue's value.
 * Overlap is rejected, complete coverage is required, and minimum-remaining-
 * values branching with singleton-domain propagation is used.
 */
export function solvePuzzle(puzzle: Puzzle, options: SolverOptions = {}): SolverResult {
  const nodeBudget = options.nodeBudget ?? DEFAULT_NODE_BUDGET;
  if (!Number.isInteger(nodeBudget) || nodeBudget < 0) {
    throw new RangeError('nodeBudget must be a non-negative integer.');
  }
  const countAll = options.countAll === true;
  const maxSolutions = countAll ? Number.POSITIVE_INFINITY : 2;

  const errors = definitionErrors(puzzle);
  if (errors.length > 0) {
    return malformedResult(errors);
  }

  const boardArea = puzzle.width * puzzle.height;
  const clueArea = puzzle.clues.reduce((total, clue) => total + clue.value, 0);
  if (clueArea !== boardArea) {
    return provenNoneResult(0);
  }

  const initialDomains = puzzle.clues.map((clue) => candidateRectangles(puzzle, clue));
  if (initialDomains.some((domain) => domain.length === 0)) {
    return provenNoneResult(0);
  }

  const solutions: Rect[][] = [];
  const seenSolutions = new Set<string>();
  let nodes = 0;
  let budgetExhausted = false;
  let stoppedEarly = false;

  const recordSolution = (placed: readonly Rect[]): void => {
    const normalized = normalizeSolution(placed);
    const key = solutionKey(normalized);
    if (seenSolutions.has(key)) {
      return;
    }

    const validation = validatePartition(puzzle, normalized);
    if (!validation.valid) {
      throw new Error(
        `Solver produced an invalid partition for ${puzzle.id}: ${validation.errors
          .map((error) => error.message)
          .join(' ')}`,
      );
    }

    seenSolutions.add(key);
    solutions.push(normalized);
    if (solutions.length >= maxSolutions) {
      stoppedEarly = true;
    }
  };

  const search = (
    domains: readonly (readonly Rect[])[],
    assigned: readonly (Rect | null)[],
    placed: readonly Rect[],
  ): void => {
    if (budgetExhausted || stoppedEarly) {
      return;
    }
    if (nodes >= nodeBudget) {
      budgetExhausted = true;
      return;
    }
    nodes += 1;

    const localDomains: Rect[][] = domains.map((domain) => [...domain]);
    const localAssigned: (Rect | null)[] = [...assigned];
    const localPlaced: Rect[] = [...placed];

    let changed = true;
    while (changed) {
      changed = false;

      for (let index = 0; index < localDomains.length; index += 1) {
        if (localAssigned[index] !== null) {
          continue;
        }
        const current = localDomains[index]!;
        const filtered = current.filter((candidate) =>
          localPlaced.every((placedRect) => !rectsOverlap(placedRect, candidate)),
        );
        if (filtered.length !== current.length) {
          localDomains[index] = filtered;
          changed = true;
        }
        if (filtered.length === 0) {
          return;
        }
      }

      const singletonIndex = localAssigned.findIndex(
        (rect, index) => rect === null && localDomains[index]!.length === 1,
      );
      if (singletonIndex !== -1) {
        const rect = localDomains[singletonIndex]![0]!;
        localAssigned[singletonIndex] = rect;
        localPlaced.push(rect);
        changed = true;
      }
    }

    if (localAssigned.every((rect) => rect !== null)) {
      const coverage = new Array<boolean>(boardArea).fill(false);
      for (const rect of localPlaced) {
        for (let row = rect.row; row < rect.row + rect.height; row += 1) {
          for (let col = rect.col; col < rect.col + rect.width; col += 1) {
            coverage[row * puzzle.width + col] = true;
          }
        }
      }
      if (coverage.every(Boolean)) {
        recordSolution(localPlaced);
      }
      return;
    }

    let branchIndex = -1;
    let branchSize = Number.POSITIVE_INFINITY;
    for (let index = 0; index < localAssigned.length; index += 1) {
      if (localAssigned[index] !== null) {
        continue;
      }
      const size = localDomains[index]!.length;
      if (size < branchSize) {
        branchSize = size;
        branchIndex = index;
      }
    }

    if (branchIndex === -1) {
      return;
    }

    for (const candidate of localDomains[branchIndex]!) {
      if (budgetExhausted || stoppedEarly) {
        return;
      }

      const nextDomains = localDomains.map((domain) => [...domain]);
      const nextAssigned: (Rect | null)[] = [...localAssigned];
      const nextPlaced: Rect[] = [...localPlaced];
      nextAssigned[branchIndex] = candidate;
      nextPlaced.push(candidate);

      let contradiction = false;
      for (let index = 0; index < nextDomains.length; index += 1) {
        if (nextAssigned[index] !== null) {
          continue;
        }
        const filtered = nextDomains[index]!.filter(
          (rect) => !rectsOverlap(rect, candidate),
        );
        if (filtered.length === 0) {
          contradiction = true;
          break;
        }
        nextDomains[index] = filtered;
      }

      if (contradiction) {
        continue;
      }

      search(nextDomains, nextAssigned, nextPlaced);
    }
  };

  search(
    initialDomains,
    puzzle.clues.map(() => null),
    [],
  );

  const exhaustive = !budgetExhausted && !stoppedEarly;
  const base = {
    solutions,
    solutionCount: solutions.length,
    nodes,
    errors: [] as readonly string[],
  };

  // Finding two distinct solutions proves non-uniqueness even if a later
  // search state would have hit the budget.
  if (solutions.length >= 2 && !countAll) {
    return {
      ...base,
      classification: 'multiple',
      exhaustive: false,
      budgetExhausted,
      proven: true,
    };
  }

  if (budgetExhausted) {
    return {
      ...base,
      classification: 'unknown',
      exhaustive: false,
      budgetExhausted: true,
      proven: false,
    };
  }

  if (solutions.length === 0) {
    return {
      ...base,
      classification: 'none',
      exhaustive: true,
      budgetExhausted: false,
      proven: true,
    };
  }

  if (solutions.length === 1) {
    if (!exhaustive) {
      return {
        ...base,
        classification: 'unknown',
        exhaustive: false,
        budgetExhausted: false,
        proven: false,
      };
    }
    return {
      ...base,
      classification: 'unique',
      exhaustive: true,
      budgetExhausted: false,
      proven: true,
    };
  }

  return {
    ...base,
    classification: 'multiple',
    exhaustive,
    budgetExhausted: false,
    proven: true,
  };
}
