import { PUZZLES } from '../../src/data';
import type { Puzzle, Rect } from '../../src/domain/types';
import { validatePartition, validatePuzzleCatalog } from '../../src/domain/rules';
import { TIERS, canonicalKey, generatePuzzles } from '../support/puzzleCorpus';

const EXPECTED_IDS: readonly string[] = TIERS.flatMap((tier) =>
  Array.from(
    { length: tier.count },
    (_, index) => `${tier.prefix}-${String(tier.startLevel + index).padStart(3, '0')}`,
  ),
);
const EXPECTED_DIMENSIONS: readonly (readonly [number, number])[] = TIERS.flatMap((tier) =>
  Array.from({ length: tier.count }, () => [tier.size, tier.size] as const),
);

function rectArea(rect: Rect): number {
  return rect.width * rect.height;
}

function shapeOf(rect: Rect): string {
  return `${rect.height}x${rect.width}`;
}

function contains(rect: Rect, row: number, col: number): boolean {
  return (
    row >= rect.row &&
    row < rect.row + rect.height &&
    col >= rect.col &&
    col < rect.col + rect.width
  );
}

function tierPuzzles(size: number): readonly Puzzle[] {
  return PUZZLES.filter((puzzle) => puzzle.width === size && puzzle.height === size);
}

// Independent verifier: deliberately does not reuse src/domain/rules or geometry.
function verifyPuzzle(puzzle: Puzzle): string[] {
  const problems: string[] = [];
  const coverage: number[][] = Array.from({ length: puzzle.height }, () =>
    Array<number>(puzzle.width).fill(0),
  );

  const seenClues = new Set<string>();
  for (const clue of puzzle.clues) {
    if (
      !Number.isInteger(clue.row) ||
      !Number.isInteger(clue.col) ||
      !Number.isInteger(clue.value)
    ) {
      problems.push(`${puzzle.id}: non-integer clue.`);
      continue;
    }
    if (
      clue.row < 0 ||
      clue.col < 0 ||
      clue.row >= puzzle.height ||
      clue.col >= puzzle.width
    ) {
      problems.push(`${puzzle.id}: clue (${clue.row}, ${clue.col}) out of bounds.`);
    }
    if (clue.value < 2) {
      problems.push(`${puzzle.id}: clue at (${clue.row}, ${clue.col}) has value ${clue.value}.`);
    }
    const key = `${clue.row}:${clue.col}`;
    if (seenClues.has(key)) {
      problems.push(`${puzzle.id}: duplicate clue at (${clue.row}, ${clue.col}).`);
    }
    seenClues.add(key);
  }

  puzzle.solution.forEach((rect, index) => {
    if (rect.width <= 0 || rect.height <= 0) {
      problems.push(`${puzzle.id}: rect ${index + 1} has a non-positive dimension.`);
      return;
    }
    if (rectArea(rect) < 2) {
      problems.push(`${puzzle.id}: rect ${index + 1} covers a single cell.`);
    }
    if (
      rect.row < 0 ||
      rect.col < 0 ||
      rect.row + rect.height > puzzle.height ||
      rect.col + rect.width > puzzle.width
    ) {
      problems.push(`${puzzle.id}: rect ${index + 1} is out of bounds.`);
      return;
    }
    for (let row = rect.row; row < rect.row + rect.height; row++) {
      for (let col = rect.col; col < rect.col + rect.width; col++) {
        coverage[row]![col] = (coverage[row]![col] ?? 0) + 1;
      }
    }
    const enclosed = puzzle.clues.filter((clue) => contains(rect, clue.row, clue.col));
    if (enclosed.length !== 1) {
      problems.push(`${puzzle.id}: rect ${index + 1} encloses ${enclosed.length} clues.`);
    } else if (enclosed[0]!.value !== rectArea(rect)) {
      problems.push(`${puzzle.id}: rect ${index + 1} area != its clue value.`);
    }
  });

  if (puzzle.clues.length !== puzzle.solution.length) {
    problems.push(`${puzzle.id}: clue count ${puzzle.clues.length} != rect count ${puzzle.solution.length}.`);
  }

  for (let row = 0; row < puzzle.height; row++) {
    for (let col = 0; col < puzzle.width; col++) {
      if (coverage[row]![col] !== 1) {
        problems.push(`${puzzle.id}: cell (${row}, ${col}) covered ${coverage[row]![col]} times.`);
      }
    }
  }

  return problems;
}

describe('generated puzzle corpus', () => {
  it('is deterministic across repeated generation', () => {
    expect(generatePuzzles()).toEqual(generatePuzzles());
  });

  it('matches the committed puzzle files in content', () => {
    const generated = generatePuzzles();
    expect(generated).toHaveLength(30);
    expect(generated.map((puzzle) => puzzle.id)).toEqual(EXPECTED_IDS);
    expect(PUZZLES).toEqual(generated);
  });
});

describe('bundled catalog', () => {
  it('contains thirty puzzles across the four size tiers', () => {
    expect(PUZZLES).toHaveLength(30);
    expect(PUZZLES.map((puzzle) => puzzle.id)).toEqual(EXPECTED_IDS);
    expect(PUZZLES.map((puzzle) => [puzzle.width, puzzle.height])).toEqual(EXPECTED_DIMENSIONS);
    expect(PUZZLES.every((puzzle) => !('size' in puzzle))).toBe(true);
  });

  it('passes full catalog validation', () => {
    expect(validatePuzzleCatalog(PUZZLES).valid).toBe(true);
  });

  it('has every solution form a valid partition', () => {
    for (const puzzle of PUZZLES) {
      expect(validatePartition(puzzle, puzzle.solution).valid).toBe(true);
    }
  });

  it('keeps each tier distinct up to the eight symmetries', () => {
    for (const tier of TIERS) {
      const tierEntries = tierPuzzles(tier.size);
      expect(tierEntries).toHaveLength(tier.count);
      const keys = new Set(tierEntries.map((puzzle) => canonicalKey(puzzle.solution, puzzle.width)));
      expect(keys.size).toBe(tier.count);
    }
  });
});

describe('no-unit-rectangle rule', () => {
  it('rejects every clue value of one', () => {
    for (const puzzle of PUZZLES) {
      for (const clue of puzzle.clues) {
        expect(clue.value).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('has no solution rectangle covering a single cell', () => {
    for (const puzzle of PUZZLES) {
      for (const rect of puzzle.solution) {
        expect(rectArea(rect)).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('corpus variety targets', () => {
  it('keeps every puzzle within its tier rectangle-count range', () => {
    for (const tier of TIERS) {
      for (const puzzle of tierPuzzles(tier.size)) {
        expect(puzzle.solution.length).toBeGreaterThanOrEqual(tier.minRects);
        expect(puzzle.solution.length).toBeLessThanOrEqual(tier.maxRects);
      }
    }
  });

  it('realizes the required distinct rectangle counts per tier', () => {
    for (const tier of TIERS) {
      const counts = new Set(tierPuzzles(tier.size).map((puzzle) => puzzle.solution.length));
      expect(counts.size).toBeGreaterThanOrEqual(tier.minDistinctCounts);
    }
  });

  it('realizes the required distinct shapes per tier', () => {
    for (const tier of TIERS) {
      const shapes = new Set<string>();
      for (const puzzle of tierPuzzles(tier.size)) {
        for (const rect of puzzle.solution) {
          shapes.add(shapeOf(rect));
        }
      }
      expect(shapes.size).toBeGreaterThanOrEqual(tier.minShapes);
    }
  });

  it('realizes the required distinct clue values per tier', () => {
    for (const tier of TIERS) {
      const values = new Set<number>();
      for (const puzzle of tierPuzzles(tier.size)) {
        for (const clue of puzzle.clues) {
          values.add(clue.value);
        }
      }
      expect(values.size).toBeGreaterThanOrEqual(tier.minDistinctClues);
    }
  });

  it('reaches the required maximum clue value per tier', () => {
    for (const tier of TIERS) {
      let maxClue = 0;
      for (const puzzle of tierPuzzles(tier.size)) {
        for (const clue of puzzle.clues) {
          maxClue = Math.max(maxClue, clue.value);
        }
      }
      expect(maxClue).toBeGreaterThanOrEqual(tier.tierMaxClue);
    }
  });

  it('meets the required tier-aggregate mean rectangle area', () => {
    for (const tier of TIERS) {
      const tierEntries = tierPuzzles(tier.size);
      const totalRectangles = tierEntries.reduce(
        (total, puzzle) => total + puzzle.solution.length,
        0,
      );
      const totalCells = tierEntries.reduce(
        (total, puzzle) => total + puzzle.width * puzzle.height,
        0,
      );
      expect(totalCells / totalRectangles).toBeGreaterThanOrEqual(tier.minMeanArea - 1e-9);
    }
  });

  it('keeps the area-2 share of every puzzle within its tier cap', () => {
    for (const tier of TIERS) {
      for (const puzzle of tierPuzzles(tier.size)) {
        const area2 = puzzle.solution.filter((rect) => rectArea(rect) === 2).length;
        const share = area2 / puzzle.solution.length;
        expect(share).toBeLessThanOrEqual(tier.maxArea2Fraction + 1e-9);
      }
    }
  });

  it('uses at least two distinct shapes within every puzzle', () => {
    for (const puzzle of PUZZLES) {
      const shapes = new Set(puzzle.solution.map(shapeOf));
      expect(shapes.size).toBeGreaterThanOrEqual(2);
    }
  });

  it('does not let a single rectangle count dominate a tier', () => {
    for (const tier of TIERS) {
      const usage = new Map<number, number>();
      for (const puzzle of tierPuzzles(tier.size)) {
        usage.set(puzzle.solution.length, (usage.get(puzzle.solution.length) ?? 0) + 1);
      }
      const cap = Math.ceil(tier.count / 2);
      for (const count of usage.values()) {
        expect(count).toBeLessThanOrEqual(cap);
      }
    }
  });
});

describe('easy-to-hard ordering heuristic', () => {
  it('orders rectangle counts non-increasing within each tier', () => {
    for (const tier of TIERS) {
      const counts = tierPuzzles(tier.size).map((puzzle) => puzzle.solution.length);
      for (let index = 1; index < counts.length; index++) {
        expect(counts[index]!).toBeLessThanOrEqual(counts[index - 1]!);
      }
    }
  });

  it('orders per-puzzle mean rectangle area non-decreasing within each tier', () => {
    for (const tier of TIERS) {
      const means = tierPuzzles(tier.size).map(
        (puzzle) =>
          (puzzle.width * puzzle.height) /
          puzzle.solution.length,
      );
      for (let index = 1; index < means.length; index++) {
        expect(means[index]!).toBeGreaterThanOrEqual(means[index - 1]! - 1e-9);
      }
    }
  });
});

describe('independent verifier', () => {
  it('reports no problems for any bundled puzzle', () => {
    const problems = PUZZLES.flatMap(verifyPuzzle);
    expect(problems).toEqual([]);
  });

  it('accepts the freshly generated corpus', () => {
    const problems = generatePuzzles().flatMap(verifyPuzzle);
    expect(problems).toEqual([]);
  });
});
