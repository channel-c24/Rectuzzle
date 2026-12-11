import { PUZZLES, getPuzzleById } from '../../src/data';
import type { Puzzle, Rect } from '../../src/domain/types';
import { DEFAULT_NODE_BUDGET } from '../support/puzzleSolver';
import { TIERS } from '../support/puzzleCorpus';
import {
  compareCurrentOrder,
  compareProposedLexicographic,
  computeCatalogMetrics,
  type PuzzleMetrics,
} from '../support/puzzleMetrics';

// Literal content anchors. These are intentionally not derived from the
// catalog or the JSON modules, so editing either puzzle file independently
// makes the anchor test fail.
const EXPECTED_4X4_001: Puzzle = {
  version: 1,
  id: '4x4-001',
  width: 4,
  height: 4,
  clues: [
    { row: 0, col: 0, value: 2 },
    { row: 1, col: 1, value: 3 },
    { row: 1, col: 2, value: 3 },
    { row: 1, col: 3, value: 3 },
    { row: 2, col: 0, value: 2 },
    { row: 3, col: 2, value: 3 },
  ],
  solution: [
    { row: 0, col: 0, width: 1, height: 2 },
    { row: 0, col: 1, width: 1, height: 3 },
    { row: 0, col: 2, width: 1, height: 3 },
    { row: 0, col: 3, width: 1, height: 3 },
    { row: 2, col: 0, width: 1, height: 2 },
    { row: 3, col: 1, width: 3, height: 1 },
  ],
};

const EXPECTED_5X5_007: Puzzle = {
  version: 1,
  id: '5x5-007',
  width: 5,
  height: 5,
  clues: [
    { row: 1, col: 0, value: 3 },
    { row: 1, col: 1, value: 3 },
    { row: 1, col: 2, value: 4 },
    { row: 1, col: 3, value: 8 },
    { row: 3, col: 0, value: 2 },
    { row: 4, col: 2, value: 5 },
  ],
  solution: [
    { row: 0, col: 0, width: 1, height: 3 },
    { row: 0, col: 1, width: 1, height: 3 },
    { row: 0, col: 2, width: 1, height: 4 },
    { row: 0, col: 3, width: 2, height: 4 },
    { row: 3, col: 0, width: 2, height: 1 },
    { row: 4, col: 0, width: 5, height: 1 },
  ],
};

const EXPECTED_IDS: readonly string[] = TIERS.flatMap((tier) =>
  Array.from(
    { length: tier.count },
    (_, index) => `${tier.prefix}-${String(tier.startLevel + index).padStart(3, '0')}`,
  ),
);

const metrics = computeCatalogMetrics(PUZZLES);
const metricsById = new Map(metrics.map((entry) => [entry.id, entry] as const));

function shapeOf(rect: Rect): string {
  return `${rect.height}x${rect.width}`;
}

function isTransitive(
  compare: (a: PuzzleMetrics, b: PuzzleMetrics) => number,
): boolean {
  return metrics.every((a) =>
    metrics.every((b) =>
      metrics.every((c) => {
        const ab = compare(a, b);
        const bc = compare(b, c);
        return ab >= 0 || bc >= 0 || compare(a, c) < 0;
      }),
    ),
  );
}

describe('catalog identity and anchors', () => {
  it('contains the expected thirty IDs and tier distribution', () => {
    expect(PUZZLES).toHaveLength(30);
    expect(PUZZLES.map((puzzle) => puzzle.id)).toEqual(EXPECTED_IDS);

    for (const tier of TIERS) {
      expect(
        PUZZLES.filter((puzzle) => puzzle.width === tier.size && puzzle.height === tier.size),
      ).toHaveLength(tier.count);
    }
  });

  it('preserves the 4x4-001 and 5x5-007 content anchors', () => {
    expect(PUZZLES[0]).toEqual(EXPECTED_4X4_001);
    expect(PUZZLES[6]).toEqual(EXPECTED_5X5_007);
    expect(getPuzzleById('4x4-001')).toBe(PUZZLES[0]);
    expect(getPuzzleById('5x5-007')).toBe(PUZZLES[6]);
  });
});

describe('current catalog ordering', () => {
  it('matches the current comparator', () => {
    expect([...metrics].sort(compareCurrentOrder).map((entry) => entry.id)).toEqual(
      PUZZLES.map((puzzle) => puzzle.id),
    );
  });

  it('keeps rectangle counts non-increasing within each tier', () => {
    for (const tier of TIERS) {
      const tierMetrics = metrics.filter(
        (entry) => entry.width === tier.size && entry.height === tier.size,
      );
      expect(tierMetrics).toHaveLength(tier.count);

      for (let index = 1; index < tierMetrics.length; index += 1) {
        expect(tierMetrics[index]!.rectangleCount).toBeLessThanOrEqual(
          tierMetrics[index - 1]!.rectangleCount,
        );
      }
    }
  });

  it('keeps mean rectangle area non-decreasing within each tier', () => {
    for (const tier of TIERS) {
      const tierMetrics = metrics.filter(
        (entry) => entry.width === tier.size && entry.height === tier.size,
      );

      for (let index = 1; index < tierMetrics.length; index += 1) {
        expect(tierMetrics[index]!.meanArea).toBeGreaterThanOrEqual(
          tierMetrics[index - 1]!.meanArea - 1e-9,
        );
      }
    }
  });

  it('still satisfies the imported tier variety constraints', () => {
    for (const tier of TIERS) {
      const tierPuzzles = PUZZLES.filter(
        (puzzle) => puzzle.width === tier.size && puzzle.height === tier.size,
      );
      const counts = new Set<number>();
      const shapes = new Set<string>();
      const clueValues = new Set<number>();
      const usage = new Map<number, number>();

      for (const puzzle of tierPuzzles) {
        const count = puzzle.solution.length;
        counts.add(count);
        usage.set(count, (usage.get(count) ?? 0) + 1);

        expect(count).toBeGreaterThanOrEqual(tier.minRects);
        expect(count).toBeLessThanOrEqual(tier.maxRects);

        for (const rect of puzzle.solution) {
          shapes.add(shapeOf(rect));
        }
        for (const clue of puzzle.clues) {
          clueValues.add(clue.value);
        }
      }

      expect(counts.size).toBeGreaterThanOrEqual(tier.minDistinctCounts);
      expect(shapes.size).toBeGreaterThanOrEqual(tier.minShapes);
      expect(clueValues.size).toBeGreaterThanOrEqual(tier.minDistinctClues);

      const maxClue = Math.max(
        ...tierPuzzles.flatMap((puzzle) => puzzle.clues.map((clue) => clue.value)),
      );
      expect(maxClue).toBeGreaterThanOrEqual(tier.tierMaxClue);

      const totalRectangles = tierPuzzles.reduce(
        (total, puzzle) => total + puzzle.solution.length,
        0,
      );
      const totalCells = tierPuzzles.reduce(
        (total, puzzle) => total + puzzle.width * puzzle.height,
        0,
      );
      expect(totalCells / totalRectangles).toBeGreaterThanOrEqual(tier.minMeanArea - 1e-9);

      const cap = Math.ceil(tier.count / 2);
      for (const count of usage.values()) {
        expect(count).toBeLessThanOrEqual(cap);
      }
    }
  });
});

describe('solver proof and repaired 7x7-025 baseline', () => {
  it('keeps every catalog puzzle proven unique', () => {
    for (const entry of metrics) {
      expect(entry.solver.classification).toBe('unique');
      expect(entry.solver.solutionCount).toBe(1);
      expect(entry.solver.exhaustive).toBe(true);
      expect(entry.solver.proven).toBe(true);
      expect(entry.solver.budgetExhausted).toBe(false);
      expect(entry.propagation.solved).toBe(entry.solver.nodes === 1);
    }
  });

  it('preserves the repaired 7x7-025 structural profile', () => {
    const entry = metricsById.get('7x7-025');
    expect(entry).toBeDefined();
    if (entry === undefined) {
      return;
    }

    expect(entry.rectangleCount).toBe(9);
    expect(entry.meanArea).toBeCloseTo(49 / 9, 12);
    expect(entry.area2Count).toBe(0);
    expect(entry.distinctClueValues).toBe(6);
    expect(entry.maxClue).toBe(10);
    expect(entry.distinctShapeCount).toBe(6);
  });
});

describe('diagnostic invariants', () => {
  it('keeps all domain, propagation and solver diagnostics internally consistent', () => {
    for (const entry of metrics) {
      const tier = TIERS.find(
        (candidate) =>
          candidate.size === entry.width && candidate.size === entry.height,
      );
      expect(tier).toBeDefined();
      if (tier === undefined) {
        continue;
      }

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

      expect(entry.domains.min).toBeGreaterThanOrEqual(1);
      expect(entry.domains.min).toBeLessThanOrEqual(entry.domains.median);
      expect(entry.domains.median).toBeLessThanOrEqual(entry.domains.max);
      expect(entry.domains.total).toBeGreaterThanOrEqual(entry.clueCount);
      expect(entry.singletonClueCount).toBeLessThanOrEqual(entry.clueCount);
      expect(entry.propagation.forcedAssignments).toBeLessThanOrEqual(entry.clueCount);
      expect(entry.propagation.assignedCount).toBeLessThanOrEqual(entry.clueCount);
      expect(entry.propagation.contradiction).toBe(false);

      expect(entry.solver.nodes).toBeGreaterThanOrEqual(1);
      expect(entry.solver.nodes).toBeLessThanOrEqual(DEFAULT_NODE_BUDGET);

      expect(entry.area2Fraction).toBeLessThanOrEqual(tier.maxArea2Fraction + 1e-9);
      expect(entry.meanArea).toBeCloseTo(entry.boardArea / entry.rectangleCount, 12);
      expect(entry.maxClue).toBeLessThanOrEqual(entry.boardArea);
      expect(entry.maxClueFraction).toBeCloseTo(entry.maxClue / entry.boardArea, 12);
    }
  });
});

describe('diagnostic comparators', () => {
  it('is deterministic and total for distinct catalog IDs', () => {
    for (const compare of [compareCurrentOrder, compareProposedLexicographic]) {
      for (const a of metrics) {
        expect(compare(a, a)).toBe(0);

        for (const b of metrics) {
          if (a.id === b.id) {
            continue;
          }
          expect(compare(a, b)).not.toBe(0);
          expect(Math.sign(compare(a, b))).toBe(-Math.sign(compare(b, a)));
        }
      }

      const first = [...metrics].sort(compare).map((entry) => entry.id);
      const second = [...metrics].sort(compare).map((entry) => entry.id);
      expect(second).toEqual(first);
    }
  });

  it('is transitive for both comparators', () => {
    expect(isTransitive(compareCurrentOrder)).toBe(true);
    expect(isTransitive(compareProposedLexicographic)).toBe(true);
  });
});
