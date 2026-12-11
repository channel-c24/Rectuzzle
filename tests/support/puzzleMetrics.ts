import { rectArea, rectsOverlap } from '../../src/domain/geometry';
import { validatePartition, validatePuzzleDefinition } from '../../src/domain/rules';
import type { Puzzle, Rect } from '../../src/domain/types';
import {
  DEFAULT_NODE_BUDGET,
  candidateRectangles,
  solvePuzzle,
  type SolverClassification,
} from './puzzleSolver';

export interface DomainStats {
  readonly min: number;
  readonly median: number;
  readonly mean: number;
  readonly max: number;
  readonly total: number;
}

export interface PropagationMetrics {
  readonly rounds: number;
  readonly forcedAssignments: number;
  readonly assignedCount: number;
  readonly contradiction: boolean;
  readonly solved: boolean;
}

export interface SolverMetrics {
  readonly classification: SolverClassification;
  readonly nodes: number;
  readonly solutionCount: number;
  readonly exhaustive: boolean;
  readonly budgetExhausted: boolean;
  readonly proven: boolean;
}

export interface PuzzleMetrics {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly clueCount: number;
  readonly boardArea: number;
  readonly rectangleCount: number;
  readonly meanArea: number;
  readonly area2Count: number;
  readonly area2Fraction: number;
  readonly distinctClueValues: number;
  readonly maxClue: number;
  readonly maxClueFraction: number;
  readonly distinctShapeCount: number;
  readonly domains: DomainStats;
  readonly singletonClueCount: number;
  readonly singletonClueFraction: number;
  readonly propagation: PropagationMetrics;
  readonly solver: SolverMetrics;
}

export interface MetricsOptions {
  readonly nodeBudget?: number;
}

export type PuzzleMetricsErrorCode =
  | 'INVALID_PUZZLE'
  | 'SOLVER_UNPROVEN';

export class PuzzleMetricsError extends Error {
  readonly code: PuzzleMetricsErrorCode;

  constructor(code: PuzzleMetricsErrorCode, message: string) {
    super(message);
    this.name = 'PuzzleMetricsError';
    this.code = code;
  }
}

function shapeOf(rect: Rect): string {
  return `${rect.height}x${rect.width}`;
}

function assertValidPuzzle(puzzle: Puzzle): void {
  let validation: ReturnType<typeof validatePuzzleDefinition>;
  try {
    validation = validatePuzzleDefinition(puzzle);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Puzzle definition could not be validated.';
    throw new PuzzleMetricsError('INVALID_PUZZLE', message);
  }

  if (!validation.valid) {
    throw new PuzzleMetricsError(
      'INVALID_PUZZLE',
      validation.errors.map((error) => error.message).join(' '),
    );
  }
}

export function candidateDomains(puzzle: Puzzle): readonly (readonly Rect[])[] {
  return puzzle.clues.map((clue) => candidateRectangles(puzzle, clue));
}

export function domainStats(domains: readonly (readonly Rect[])[]): DomainStats {
  if (domains.length === 0) {
    throw new RangeError('domainStats requires at least one domain.');
  }

  const lengths = domains.map((domain) => domain.length).sort((a, b) => a - b);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const middle = Math.floor(lengths.length / 2);
  const median =
    lengths.length % 2 === 1
      ? lengths[middle]!
      : (lengths[middle - 1]! + lengths[middle]!) / 2;

  return {
    min: lengths[0]!,
    median,
    mean: total / lengths.length,
    max: lengths[lengths.length - 1]!,
    total,
  };
}

/**
 * Deterministic root propagation used only for structural diagnostics.
 *
 * This mirrors the solver's one-singleton-per-pass loop: filter unassigned
 * domains against placed rectangles, assign the first singleton, and repeat.
 * It is an algorithm-dependent proxy for "no guessing", not a model of human
 * solving, and it never modifies the production solver.
 */
function computePropagationMetrics(
  puzzle: Puzzle,
  initialDomains: readonly (readonly Rect[])[],
): PropagationMetrics {
  const assigned: (Rect | null)[] = puzzle.clues.map(() => null);
  const placed: Rect[] = [];
  const domains: Rect[][] = initialDomains.map((domain) => [...domain]);
  let rounds = 0;
  let forcedAssignments = 0;
  let changed = true;

  while (changed) {
    changed = false;

    for (let index = 0; index < puzzle.clues.length; index += 1) {
      if (assigned[index] !== null) {
        continue;
      }

      const current = domains[index]!;
      const filtered = current.filter((candidate) =>
        placed.every((placedRect) => !rectsOverlap(placedRect, candidate)),
      );

      if (filtered.length === 0) {
        return {
          rounds,
          forcedAssignments,
          assignedCount: assigned.filter((rect) => rect !== null).length,
          contradiction: true,
          solved: false,
        };
      }

      if (filtered.length !== current.length) {
        domains[index] = filtered;
        changed = true;
      }
    }

    const singletonIndex = assigned.findIndex(
      (rect, index) => rect === null && domains[index]!.length === 1,
    );
    if (singletonIndex !== -1) {
      const rect = domains[singletonIndex]![0]!;
      assigned[singletonIndex] = rect;
      placed.push(rect);
      forcedAssignments += 1;
      changed = true;
    }

    if (changed) {
      rounds += 1;
    }
  }

  const assignedCount = assigned.filter((rect) => rect !== null).length;
  const solved =
    assignedCount === puzzle.clues.length && validatePartition(puzzle, placed).valid;

  return {
    rounds,
    forcedAssignments,
    assignedCount,
    contradiction: false,
    solved,
  };
}

export function computePuzzleMetrics(
  puzzle: Puzzle,
  options: MetricsOptions = {},
): PuzzleMetrics {
  assertValidPuzzle(puzzle);

  const boardArea = puzzle.width * puzzle.height;
  const rectangleCount = puzzle.solution.length;
  const areas = puzzle.solution.map(rectArea);
  const area2Count = areas.filter((area) => area === 2).length;
  const clueValues = new Set(puzzle.clues.map((clue) => clue.value));
  const maxClue = puzzle.clues.reduce((max, clue) => Math.max(max, clue.value), 0);
  const domains = candidateDomains(puzzle);
  const stats = domainStats(domains);
  const singletonClueCount = domains.filter((domain) => domain.length === 1).length;
  const propagation = computePropagationMetrics(puzzle, domains);

  const result = solvePuzzle(puzzle, {
    countAll: true,
    nodeBudget: options.nodeBudget ?? DEFAULT_NODE_BUDGET,
  });

  if (
    result.budgetExhausted ||
    result.classification === 'unknown' ||
    result.classification === 'malformed'
  ) {
    throw new PuzzleMetricsError(
      'SOLVER_UNPROVEN',
      `Solver could not prove ${puzzle.id}: ${result.classification}${
        result.budgetExhausted ? ' (budget exhausted)' : ''
      }.`,
    );
  }

  return {
    id: puzzle.id,
    width: puzzle.width,
    height: puzzle.height,
    clueCount: puzzle.clues.length,
    boardArea,
    rectangleCount,
    meanArea: boardArea / rectangleCount,
    area2Count,
    area2Fraction: area2Count / rectangleCount,
    distinctClueValues: clueValues.size,
    maxClue,
    maxClueFraction: maxClue / boardArea,
    distinctShapeCount: new Set(puzzle.solution.map(shapeOf)).size,
    domains: stats,
    singletonClueCount,
    singletonClueFraction: singletonClueCount / puzzle.clues.length,
    propagation,
    solver: {
      classification: result.classification,
      nodes: result.nodes,
      solutionCount: result.solutionCount,
      exhaustive: result.exhaustive,
      budgetExhausted: result.budgetExhausted,
      proven: result.proven,
    },
  };
}

export function computeCatalogMetrics(
  puzzles: readonly Puzzle[],
  options: MetricsOptions = {},
): readonly PuzzleMetrics[] {
  return puzzles.map((puzzle) => computePuzzleMetrics(puzzle, options));
}

function compareIds(a: PuzzleMetrics, b: PuzzleMetrics): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function compareCurrentOrder(a: PuzzleMetrics, b: PuzzleMetrics): number {
  if (a.width !== b.width) {
    return a.width - b.width;
  }
  if (a.height !== b.height) {
    return a.height - b.height;
  }
  if (a.rectangleCount !== b.rectangleCount) {
    return b.rectangleCount - a.rectangleCount;
  }
  if (a.area2Count !== b.area2Count) {
    return b.area2Count - a.area2Count;
  }
  return compareIds(a, b);
}

/**
 * Exploratory lexicographic comparison only. It is not a validated difficulty
 * ranking and is deliberately not wired into the generator.
 */
export function compareProposedLexicographic(a: PuzzleMetrics, b: PuzzleMetrics): number {
  if (a.width !== b.width) {
    return a.width - b.width;
  }
  if (a.height !== b.height) {
    return a.height - b.height;
  }
  if (a.rectangleCount !== b.rectangleCount) {
    return b.rectangleCount - a.rectangleCount;
  }
  if (a.singletonClueCount !== b.singletonClueCount) {
    return b.singletonClueCount - a.singletonClueCount;
  }
  if (a.area2Count !== b.area2Count) {
    return b.area2Count - a.area2Count;
  }
  if (a.domains.mean !== b.domains.mean) {
    return a.domains.mean - b.domains.mean;
  }
  return compareIds(a, b);
}
