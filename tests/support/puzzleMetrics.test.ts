import { LEGACY_PUZZLES as PUZZLES, getLegacyPuzzleById as getPuzzleById } from '../fixtures/legacyPuzzles';
import type { Puzzle, Rect } from '../../src/domain/types';
import { DEFAULT_NODE_BUDGET } from './puzzleSolver';
import {
  PuzzleMetricsError,
  candidateDomains,
  computeCatalogMetrics,
  computePuzzleMetrics,
  domainStats,
} from './puzzleMetrics';

const SIMPLE_PROPAGATION_PUZZLE: Puzzle = {
  version: 1,
  id: 'simple-2x2',
  width: 2,
  height: 2,
  clues: [{ row: 0, col: 0, value: 4 }],
  solution: [{ row: 0, col: 0, width: 2, height: 2 }],
};

const MULTIPLE_SOLUTION_PUZZLE: Puzzle = {
  version: 1,
  id: 'multiple-2x2',
  width: 2,
  height: 2,
  clues: [
    { row: 0, col: 0, value: 2 },
    { row: 1, col: 1, value: 2 },
  ],
  solution: [
    { row: 0, col: 0, width: 2, height: 1 },
    { row: 1, col: 0, width: 2, height: 1 },
  ],
};

function clonePuzzle(puzzle: Puzzle): Puzzle {
  return {
    ...puzzle,
    clues: puzzle.clues.map((clue) => ({ ...clue })),
    solution: puzzle.solution.map((rect) => ({ ...rect })),
  };
}

function domainsWithLengths(lengths: readonly number[]): readonly (readonly Rect[])[] {
  return lengths.map((length) =>
    Array.from({ length }, () => ({ row: 0, col: 0, width: 1, height: 1 })),
  );
}

function captureError(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  throw new Error('Expected action to throw.');
}

function compareRects(a: Rect, b: Rect): number {
  return a.row - b.row || a.col - b.col || a.width - b.width || a.height - b.height;
}

function shapeOf(rect: Rect): string {
  return `${rect.height}x${rect.width}`;
}

describe('candidateDomains', () => {
  it('returns legal candidates in clue order and is deterministic', () => {
    const puzzle = getPuzzleById('4x4-003');
    expect(puzzle).toBeDefined();
    if (puzzle === undefined) {
      return;
    }

    const before = clonePuzzle(puzzle);
    const first = candidateDomains(puzzle);
    const second = candidateDomains(puzzle);

    expect(first).toEqual(second);
    expect(puzzle).toEqual(before);
    expect(first).toHaveLength(puzzle.clues.length);

    for (let index = 0; index < puzzle.clues.length; index += 1) {
      const clue = puzzle.clues[index]!;
      const domain = first[index]!;

      expect(domain.length).toBeGreaterThan(0);
      expect(domain).toEqual([...domain].sort(compareRects));

      for (const rect of domain) {
        expect(rect.width * rect.height).toBe(clue.value);
        expect(rect.width * rect.height).toBeGreaterThanOrEqual(2);
        expect(rect.row).toBeGreaterThanOrEqual(0);
        expect(rect.col).toBeGreaterThanOrEqual(0);
        expect(rect.row + rect.height).toBeLessThanOrEqual(puzzle.height);
        expect(rect.col + rect.width).toBeLessThanOrEqual(puzzle.width);
        expect(rect.row).toBeLessThanOrEqual(clue.row);
        expect(clue.row).toBeLessThan(rect.row + rect.height);
        expect(rect.col).toBeLessThanOrEqual(clue.col);
        expect(clue.col).toBeLessThan(rect.col + rect.width);

        const enclosed = puzzle.clues.filter(
          (entry) =>
            entry.row >= rect.row &&
            entry.row < rect.row + rect.height &&
            entry.col >= rect.col &&
            entry.col < rect.col + rect.width,
        );
        expect(enclosed).toEqual([clue]);
      }
    }
  });
});

describe('domainStats', () => {
  it('computes min, median, mean, max and total without mutating input', () => {
    const domains = domainsWithLengths([1, 2, 3, 4]);
    const before = domains.map((domain) => domain.length);

    expect(domainStats(domains)).toEqual({
      min: 1,
      median: 2.5,
      mean: 2.5,
      max: 4,
      total: 10,
    });
    expect(domains.map((domain) => domain.length)).toEqual(before);
  });

  it('handles a single domain', () => {
    expect(domainStats(domainsWithLengths([2]))).toEqual({
      min: 2,
      median: 2,
      mean: 2,
      max: 2,
      total: 2,
    });
  });

  it('rejects empty input', () => {
    expect(() => domainStats([])).toThrow(RangeError);
  });
});

describe('computePuzzleMetrics', () => {
  it('computes structural metrics for a known catalog puzzle', () => {
    const puzzle = getPuzzleById('4x4-003');
    expect(puzzle).toBeDefined();
    if (puzzle === undefined) {
      return;
    }

    const metrics = computePuzzleMetrics(puzzle);

    expect(metrics.id).toBe('4x4-003');
    expect(metrics.width).toBe(4);
    expect(metrics.height).toBe(4);
    expect(metrics.clueCount).toBe(4);
    expect(metrics.boardArea).toBe(16);
    expect(metrics.rectangleCount).toBe(4);
    expect(metrics.meanArea).toBe(4);
    expect(metrics.area2Count).toBe(1);
    expect(metrics.area2Fraction).toBe(0.25);
    expect(metrics.distinctClueValues).toBe(3);
    expect(metrics.maxClue).toBe(6);
    expect(metrics.maxClueFraction).toBe(0.375);
    expect(metrics.distinctShapeCount).toBe(4);
    expect(metrics.domains.min).toBeGreaterThanOrEqual(1);
    expect(metrics.domains.min).toBeLessThanOrEqual(metrics.domains.median);
    expect(metrics.domains.median).toBeLessThanOrEqual(metrics.domains.max);
    expect(metrics.singletonClueCount).toBeLessThanOrEqual(metrics.clueCount);
    expect(metrics.propagation.assignedCount).toBeLessThanOrEqual(metrics.clueCount);
    expect(metrics.propagation.forcedAssignments).toBeLessThanOrEqual(metrics.clueCount);
    expect(metrics.solver.classification).toBe('unique');
    expect(metrics.solver.solutionCount).toBe(1);
    expect(metrics.solver.exhaustive).toBe(true);
    expect(metrics.solver.proven).toBe(true);
    expect(metrics.solver.budgetExhausted).toBe(false);
    expect(metrics.solver.nodes).toBeGreaterThanOrEqual(1);
    expect(metrics.solver.nodes).toBeLessThanOrEqual(DEFAULT_NODE_BUDGET);
  });

  it('computes rectangular dimensions and board area', () => {
    const rectangular: Puzzle = {
      version: 1,
      id: 'rect-4x2',
      width: 4,
      height: 2,
      clues: [
        { row: 0, col: 0, value: 4 },
        { row: 1, col: 0, value: 4 },
      ],
      solution: [
        { row: 0, col: 0, width: 4, height: 1 },
        { row: 1, col: 0, width: 4, height: 1 },
      ],
    };

    const metrics = computePuzzleMetrics(rectangular);
    expect(metrics.width).toBe(4);
    expect(metrics.height).toBe(2);
    expect(metrics.boardArea).toBe(8);
    expect(metrics.maxClueFraction).toBe(0.5);
    expect(metrics.solver.classification).toBe('unique');
    expect(metrics.solver.solutionCount).toBe(1);
  });

  it('is deterministic and does not mutate the input puzzle', () => {
    const puzzle = PUZZLES[0]!;
    const before = clonePuzzle(puzzle);
    const first = computePuzzleMetrics(puzzle);
    const second = computePuzzleMetrics(puzzle);

    expect(second).toEqual(first);
    expect(puzzle).toEqual(before);
  });

  it('solves a fully forced fixture by singleton propagation', () => {
    const metrics = computePuzzleMetrics(SIMPLE_PROPAGATION_PUZZLE);

    expect(metrics.propagation).toEqual({
      rounds: 1,
      forcedAssignments: 1,
      assignedCount: 1,
      contradiction: false,
      solved: true,
    });
    expect(metrics.solver.nodes).toBe(1);
  });

  it('leaves a branching fixture unsolved without contradiction', () => {
    const puzzle = getPuzzleById('7x7-022');
    expect(puzzle).toBeDefined();
    if (puzzle === undefined) {
      return;
    }

    const metrics = computePuzzleMetrics(puzzle);

    expect(metrics.propagation.solved).toBe(false);
    expect(metrics.propagation.contradiction).toBe(false);
    expect(metrics.propagation.assignedCount).toBeLessThan(metrics.clueCount);
    expect(metrics.solver.nodes).toBeGreaterThan(1);
  });

  it('returns a raw multiple classification without throwing', () => {
    const metrics = computePuzzleMetrics(MULTIPLE_SOLUTION_PUZZLE);

    expect(metrics.solver.classification).toBe('multiple');
    expect(metrics.solver.solutionCount).toBe(2);
    expect(metrics.solver.exhaustive).toBe(true);
    expect(metrics.solver.proven).toBe(true);
    expect(metrics.solver.budgetExhausted).toBe(false);
    expect(metrics.propagation.solved).toBe(false);
    expect(metrics.propagation.contradiction).toBe(false);
  });

  it('throws INVALID_PUZZLE for an invalid definition', () => {
    const invalid: Puzzle = { ...PUZZLES[0]!, clues: [] };
    const error = captureError(() => computePuzzleMetrics(invalid));

    expect(error).toBeInstanceOf(PuzzleMetricsError);
    if (error instanceof PuzzleMetricsError) {
      expect(error.name).toBe('PuzzleMetricsError');
      expect(error.code).toBe('INVALID_PUZZLE');
    }
  });

  it('throws SOLVER_UNPROVEN when the node budget is insufficient', () => {
    const error = captureError(() => computePuzzleMetrics(PUZZLES[0]!, { nodeBudget: 0 }));

    expect(error).toBeInstanceOf(PuzzleMetricsError);
    if (error instanceof PuzzleMetricsError) {
      expect(error.name).toBe('PuzzleMetricsError');
      expect(error.code).toBe('SOLVER_UNPROVEN');
    }
  });
});

describe('current catalog metrics', () => {
  const metrics = computeCatalogMetrics(PUZZLES);

  it('covers all thirty puzzles in catalog order', () => {
    expect(metrics).toHaveLength(30);
    expect(metrics.map((entry) => entry.id)).toEqual(PUZZLES.map((puzzle) => puzzle.id));
  });

  it('produces finite, internally consistent diagnostics and proven unique results', () => {
    for (let index = 0; index < PUZZLES.length; index += 1) {
      const puzzle = PUZZLES[index]!;
      const entry = metrics[index]!;
      const domains = candidateDomains(puzzle);

      expect(entry.id).toBe(puzzle.id);
      expect(entry.width).toBe(puzzle.width);
      expect(entry.height).toBe(puzzle.height);
      expect(entry.clueCount).toBe(puzzle.clues.length);
      expect(entry.boardArea).toBe(puzzle.width * puzzle.height);
      expect(entry.rectangleCount).toBe(puzzle.solution.length);
      expect(entry.meanArea).toBeCloseTo(entry.boardArea / entry.rectangleCount, 12);
      expect(entry.area2Count).toBe(
        puzzle.solution.filter((rect) => rect.width * rect.height === 2).length,
      );
      expect(entry.area2Fraction).toBeCloseTo(
        entry.area2Count / entry.rectangleCount,
        12,
      );
      expect(entry.distinctClueValues).toBe(new Set(puzzle.clues.map((clue) => clue.value)).size);
      expect(entry.maxClue).toBe(Math.max(...puzzle.clues.map((clue) => clue.value)));
      expect(entry.maxClueFraction).toBeCloseTo(entry.maxClue / entry.boardArea, 12);
      expect(entry.distinctShapeCount).toBe(
        new Set(puzzle.solution.map(shapeOf)).size,
      );
      expect(entry.domains.total).toBe(
        domains.reduce((total, domain) => total + domain.length, 0),
      );
      expect(entry.singletonClueCount).toBe(
        domains.filter((domain) => domain.length === 1).length,
      );
      expect(entry.singletonClueFraction).toBeCloseTo(
        entry.singletonClueCount / entry.clueCount,
        12,
      );

      expect(entry.domains.min).toBeGreaterThanOrEqual(1);
      expect(entry.domains.min).toBeLessThanOrEqual(entry.domains.median);
      expect(entry.domains.median).toBeLessThanOrEqual(entry.domains.max);
      expect(entry.singletonClueCount).toBeLessThanOrEqual(entry.clueCount);
      expect(entry.propagation.assignedCount).toBeLessThanOrEqual(entry.clueCount);
      expect(entry.propagation.forcedAssignments).toBeLessThanOrEqual(entry.clueCount);
      expect(entry.propagation.contradiction).toBe(false);
      expect(entry.propagation.solved).toBe(entry.solver.nodes === 1);

      expect(entry.solver.classification).toBe('unique');
      expect(entry.solver.solutionCount).toBe(1);
      expect(entry.solver.exhaustive).toBe(true);
      expect(entry.solver.proven).toBe(true);
      expect(entry.solver.budgetExhausted).toBe(false);
      expect(entry.solver.nodes).toBeGreaterThanOrEqual(1);
      expect(entry.solver.nodes).toBeLessThanOrEqual(DEFAULT_NODE_BUDGET);

      for (const value of [
        entry.meanArea,
        entry.area2Fraction,
        entry.maxClueFraction,
        entry.domains.min,
        entry.domains.median,
        entry.domains.mean,
        entry.domains.max,
        entry.domains.total,
        entry.singletonClueFraction,
      ]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});
