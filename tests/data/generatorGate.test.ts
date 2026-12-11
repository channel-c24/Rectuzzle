import { PUZZLES } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import { solvePuzzle, type SolverResult } from '../support/puzzleSolver';
import {
  TIERS,
  auditCandidateUniqueness,
  canonicalKey,
  canonicalRects,
  generatePuzzles,
  isProvenUniqueResult,
  type Candidate,
} from '../support/puzzleCorpus';

function rect(row: number, col: number, width: number, height: number): Rect {
  return { row, col, width, height };
}

// The exact former catalog partition that produced two valid solutions.
const OLD_7X7_025_RECTS: readonly Rect[] = [
  rect(0, 0, 1, 3),
  rect(0, 1, 2, 3),
  rect(0, 3, 3, 3),
  rect(0, 6, 1, 6),
  rect(3, 0, 1, 4),
  rect(3, 1, 5, 2),
  rect(5, 1, 5, 1),
  rect(6, 1, 3, 1),
  rect(6, 4, 3, 1),
];

function candidateFromRects(rects: readonly Rect[], size: number): Candidate {
  const canonical = canonicalRects(rects, size);
  const areas = canonical.map((entry) => entry.width * entry.height);
  const area2Count = areas.filter((area) => area === 2).length;
  const shapes = [...new Set(canonical.map((entry) => `${entry.height}x${entry.width}`))];
  const clueValues = [...new Set(areas)].sort((a, b) => a - b);

  return {
    key: canonicalKey(rects, size),
    rects: canonical,
    count: canonical.length,
    shapes,
    clueValues,
    area2Count,
    area2Fraction: area2Count / canonical.length,
    maxClue: Math.max(...areas),
    meanArea: areas.reduce((total, area) => total + area, 0) / canonical.length,
  };
}

function solverResult(overrides: Partial<SolverResult>): SolverResult {
  return {
    classification: 'unique',
    solutions: [],
    solutionCount: 1,
    exhaustive: true,
    budgetExhausted: false,
    proven: true,
    nodes: 1,
    errors: [],
    ...overrides,
  };
}

function catalogPuzzle(id: string) {
  const puzzle = PUZZLES.find((entry) => entry.id === id);
  if (puzzle === undefined) {
    throw new Error(`Expected catalog puzzle ${id}.`);
  }
  return puzzle;
}

describe('isProvenUniqueResult', () => {
  it('accepts only a proven, exhaustive, exactly-one-solution result', () => {
    expect(isProvenUniqueResult(solverResult({}))).toBe(true);
  });

  it('rejects every non-unique classification', () => {
    for (const classification of ['multiple', 'none', 'unknown', 'malformed'] as const) {
      expect(isProvenUniqueResult(solverResult({ classification }))).toBe(false);
    }
  });

  it('rejects a unique result without a complete proof', () => {
    expect(isProvenUniqueResult(solverResult({ exhaustive: false }))).toBe(false);
    expect(isProvenUniqueResult(solverResult({ proven: false }))).toBe(false);
    expect(isProvenUniqueResult(solverResult({ budgetExhausted: true }))).toBe(false);
    expect(isProvenUniqueResult(solverResult({ solutionCount: 0 }))).toBe(false);
    expect(isProvenUniqueResult(solverResult({ solutionCount: 2 }))).toBe(false);
  });
});

describe('candidate gate', () => {
  it('accepts a known unique candidate', () => {
    const candidate = candidateFromRects(catalogPuzzle('4x4-003').solution, 4);
    const audit = auditCandidateUniqueness(TIERS[0]!, candidate);

    expect(audit.result.classification).toBe('unique');
    expect(audit.result.solutionCount).toBe(1);
    expect(audit.result.exhaustive).toBe(true);
    expect(audit.result.proven).toBe(true);
    expect(audit.result.budgetExhausted).toBe(false);
    expect(audit.accepted).toBe(true);
    expect(isProvenUniqueResult(audit.result)).toBe(true);
  });

  it('rejects the former multiple-solution 7x7-025 candidate', () => {
    const candidate = candidateFromRects(OLD_7X7_025_RECTS, 7);
    const audit = auditCandidateUniqueness(TIERS[3]!, candidate);

    expect(audit.result.classification).toBe('multiple');
    expect(audit.result.solutionCount).toBe(2);
    expect(audit.result.proven).toBe(true);
    expect(audit.accepted).toBe(false);
    expect(isProvenUniqueResult(audit.result)).toBe(false);
  });
});

describe('generated catalog gate', () => {
  it('selects only proven-unique candidates', () => {
    for (const puzzle of generatePuzzles()) {
      const result = solvePuzzle(puzzle, { countAll: true });

      expect(result.errors).toEqual([]);
      expect(result.classification).toBe('unique');
      expect(result.solutionCount).toBe(1);
      expect(result.exhaustive).toBe(true);
      expect(result.proven).toBe(true);
      expect(result.budgetExhausted).toBe(false);
    }
  });

  it('is deterministic across repeated generation', () => {
    const first = generatePuzzles();
    const second = generatePuzzles();

    expect(second).toEqual(first);
    expect(second.map((puzzle) => puzzle.id)).toEqual(first.map((puzzle) => puzzle.id));
  });

  it('keeps the repaired 7x7-025 at nine rectangles and proven unique', () => {
    const puzzle = generatePuzzles().find((entry) => entry.id === '7x7-025');
    expect(puzzle).toBeDefined();
    if (puzzle === undefined) {
      return;
    }

    expect(puzzle.solution).toHaveLength(9);
    const result = solvePuzzle(puzzle, { countAll: true });
    expect(result.classification).toBe('unique');
    expect(result.solutionCount).toBe(1);
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
  });

  it('does not contain the former multiple-solution partition', () => {
    const oldKey = canonicalKey(OLD_7X7_025_RECTS, 7);
    const sevenBySeven = generatePuzzles()
      .filter((puzzle) => puzzle.width === 7 && puzzle.height === 7)
      .map((puzzle) => canonicalKey(puzzle.solution, 7));

    expect(sevenBySeven).not.toContain(oldKey);
  });

  it('preserves the catalog IDs, tier counts, and anchors', () => {
    const generated = generatePuzzles();

    expect(generated).toHaveLength(30);
    expect(generated.map((puzzle) => puzzle.id)).toEqual(PUZZLES.map((puzzle) => puzzle.id));
    for (const tier of TIERS) {
      expect(
        generated.filter((puzzle) => puzzle.width === tier.size && puzzle.height === tier.size),
      ).toHaveLength(tier.count);
    }
    expect(generated[0]).toEqual(catalogPuzzle('4x4-001'));
    expect(generated.find((puzzle) => puzzle.id === '5x5-007')).toEqual(catalogPuzzle('5x5-007'));
  });
});
