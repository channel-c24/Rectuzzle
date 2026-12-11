import { PUZZLES } from '../../src/data';
import { validatePartition } from '../../src/domain/rules';
import {
  normalizeSolution,
  solvePuzzle,
  type SolverClassification,
} from '../support/puzzleSolver';

function countClassification(
  classifications: ReadonlyMap<string, SolverClassification>,
  classification: SolverClassification,
): number {
  return [...classifications.values()].filter((value) => value === classification).length;
}

describe('catalog uniqueness audit', () => {
  it('audits the repaired working-tree catalog', () => {
    expect(PUZZLES).toHaveLength(30);
    expect(PUZZLES[0]!.id).toBe('4x4-001');
    expect(PUZZLES[29]!.id).toBe('7x7-030');
  });

  it('proves the exact solution count for every puzzle', () => {
    const classifications = new Map<string, SolverClassification>();
    const solutionCounts = new Map<string, number>();

    for (const puzzle of PUZZLES) {
      const result = solvePuzzle(puzzle, { countAll: true });
      classifications.set(puzzle.id, result.classification);
      solutionCounts.set(puzzle.id, result.solutionCount);

      expect(result.errors).toEqual([]);
      expect(result.budgetExhausted).toBe(false);
      expect(result.exhaustive).toBe(true);
      expect(result.proven).toBe(true);
      expect(result.classification).toBe('unique');
      expect(result.solutionCount).toBe(1);
      expect(result.solutionCount).toBe(result.solutions.length);

      for (const solution of result.solutions) {
        expect(validatePartition(puzzle, solution).valid).toBe(true);
      }

      // Every declared solution must be rediscovered and validated.
      expect(result.solutions).toContainEqual(normalizeSolution(puzzle.solution));
    }

    expect(countClassification(classifications, 'unique')).toBe(30);
    expect(countClassification(classifications, 'multiple')).toBe(0);
    expect(countClassification(classifications, 'none')).toBe(0);
    expect(countClassification(classifications, 'unknown')).toBe(0);
    expect(countClassification(classifications, 'malformed')).toBe(0);
    expect([...solutionCounts.values()].every((count) => count === 1)).toBe(true);
  });

  it('proves uniqueness while stopping at the second solution', () => {
    for (const puzzle of PUZZLES) {
      const result = solvePuzzle(puzzle);

      expect(result.errors).toEqual([]);
      expect(result.budgetExhausted).toBe(false);
      expect(result.proven).toBe(true);
      expect(result.classification).toBe('unique');
      expect(result.solutionCount).toBe(1);
      // Reaching the end of the search proves there is no second solution.
      expect(result.exhaustive).toBe(true);
    }
  });

  it('validates every declared catalog solution against the domain rules', () => {
    for (const puzzle of PUZZLES) {
      expect(validatePartition(puzzle, puzzle.solution).valid).toBe(true);
      expect(validatePartition(puzzle, normalizeSolution(puzzle.solution)).valid).toBe(true);
    }
  });

  it('proves the repaired 7x7-025 is unique and still discoverable', () => {
    const puzzle = PUZZLES.find((entry) => entry.id === '7x7-025');
    expect(puzzle).toBeDefined();
    if (puzzle === undefined) {
      return;
    }

    const result = solvePuzzle(puzzle, { countAll: true });
    expect(result.classification).toBe('unique');
    expect(result.solutionCount).toBe(1);
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.solutions).toContainEqual(normalizeSolution(puzzle.solution));
  });
});
