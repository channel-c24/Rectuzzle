import { PUZZLES } from '../../src/data';
import { solutionKey, solvePuzzle, type SolverClassification } from '../support/puzzleSolver';

interface SolverBaselineEntry {
  readonly id: string;
  readonly classification: SolverClassification;
  readonly solutionCount: number;
  readonly solutionKeys: readonly string[];
  readonly nodes: number;
  readonly exhaustive: boolean;
  readonly proven: boolean;
  readonly budgetExhausted: boolean;
}

// Frozen catalog order captured from the working-tree catalog before the
// rectangular-board migration. This sequence must not change silently.
const EXPECTED_IDS: readonly string[] = [
  '4x4-001',
  '4x4-002',
  '4x4-003',
  '4x4-004',
  '5x5-005',
  '5x5-006',
  '5x5-007',
  '5x5-008',
  '5x5-009',
  '5x5-010',
  '6x6-011',
  '6x6-012',
  '6x6-013',
  '6x6-014',
  '6x6-015',
  '6x6-016',
  '6x6-017',
  '6x6-018',
  '6x6-019',
  '6x6-020',
  '7x7-021',
  '7x7-022',
  '7x7-023',
  '7x7-024',
  '7x7-025',
  '7x7-026',
  '7x7-027',
  '7x7-028',
  '7x7-029',
  '7x7-030',
];

// Square dimension fingerprint captured as [width, height]. The normalized
// puzzle domain uses `width` and `height`, while legacy puzzle JSON may still
// use `size`. The width/height migration must preserve these exact dimensions.
const EXPECTED_DIMENSIONS: readonly (readonly [number, number])[] = [
  [4, 4],
  [4, 4],
  [4, 4],
  [4, 4],
  [5, 5],
  [5, 5],
  [5, 5],
  [5, 5],
  [5, 5],
  [5, 5],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [6, 6],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
  [7, 7],
];

// Literal solver output captured with `solvePuzzle(puzzle, { countAll: true })`
// before any rectangular-board work. Solution keys are the exact output of
// `solutionKey()` in the solver's deterministic discovery order.
const EXPECTED_BASELINE: readonly SolverBaselineEntry[] = [
  {
    id: '4x4-001',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,1,3|0,2,1,3|0,3,1,3|2,0,1,2|3,1,3,1'],
    nodes: 4,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '4x4-002',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,2,2|2,2,2,1|3,0,4,1'],
    nodes: 3,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '4x4-003',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,2,2|0,3,1,4|2,0,3,2'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '4x4-004',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,3,1|1,1,3,1|2,0,4,2'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '5x5-005',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,1,2|0,2,2,2|0,4,1,3|2,0,1,3|2,1,3,1|3,1,4,1|4,1,4,1'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '5x5-006',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,5|2,0,1,3|3,1,3,2'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '5x5-007',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,4|0,3,2,4|3,0,2,1|4,0,5,1'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '5x5-008',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,1,3|0,2,3,3|2,0,1,3|3,1,4,2'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '5x5-009',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,1,4|0,2,3,4|2,0,1,3|4,1,4,1'],
    nodes: 3,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '5x5-010',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,2|0,1,2,2|0,3,2,3|2,0,3,1|3,0,5,2'],
    nodes: 3,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-011',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: [
      '0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,4|3,0,5,1|4,0,6,1|5,0,3,1|5,3,3,1',
    ],
    nodes: 2,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-012',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: [
      '0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,3|3,0,1,3|3,1,1,3|3,2,4,3',
    ],
    nodes: 6,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-013',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,3|3,0,1,3|3,1,5,3'],
    nodes: 4,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-014',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,6|3,0,5,1|4,0,5,2'],
    nodes: 6,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-015',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,3|3,0,6,3'],
    nodes: 2,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-016',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,2,2|0,3,3,2|2,1,2,4|2,3,3,1|3,0,1,3|3,3,3,3'],
    nodes: 4,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-017',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,2,5|0,4,2,6|3,0,2,2|5,0,4,1'],
    nodes: 3,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-018',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,4,1|1,2,1,5|1,3,3,5|3,0,2,3'],
    nodes: 5,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-019',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,4,1|1,2,4,5|3,0,1,3|3,1,1,3'],
    nodes: 5,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '6x6-020',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,4,2|2,2,4,4|3,0,1,3|3,1,1,3'],
    nodes: 3,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-021',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: [
      '0,0,1,3|0,1,1,3|0,2,1,3|0,3,3,1|0,6,1,4|1,3,3,1|2,3,3,1|3,0,3,1|3,3,3,1|4,0,5,3|4,5,1,3|4,6,1,3',
    ],
    nodes: 8,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-022',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: [
      '0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,3,1|1,4,3,1|2,4,3,1|3,0,2,2|3,2,2,2|3,4,3,2|5,0,7,2',
    ],
    nodes: 12,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-023',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: [
      '0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,7|0,4,3,1|1,4,3,1|2,4,3,1|3,0,2,4|3,2,1,4|3,4,3,4',
    ],
    nodes: 5,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-024',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,1,3|0,6,1,3|3,0,7,1|4,0,7,3'],
    nodes: 1,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-025',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,2,3|0,4,3,3|3,0,1,4|3,1,1,4|3,2,5,2|5,2,5,1|6,2,5,1'],
    nodes: 8,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-026',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,3|0,3,1,3|0,4,1,3|0,5,2,3|3,0,6,4|3,6,1,4'],
    nodes: 2,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-027',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,1,3|0,3,4,3|3,0,2,2|3,2,1,4|3,3,4,4|5,0,2,2'],
    nodes: 6,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-028',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,1,3|0,2,4,5|0,6,1,5|3,0,2,2|5,0,7,1|6,0,3,1|6,3,4,1'],
    nodes: 2,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-029',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,2,2|0,3,4,2|2,1,3,1|2,4,3,1|3,0,1,4|3,1,6,1|4,1,6,3'],
    nodes: 6,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
  {
    id: '7x7-030',
    classification: 'unique',
    solutionCount: 1,
    solutionKeys: ['0,0,1,3|0,1,3,1|0,4,3,1|1,1,1,5|1,2,5,5|3,0,1,4|6,1,3,1|6,4,3,1'],
    nodes: 10,
    exhaustive: true,
    proven: true,
    budgetExhausted: false,
  },
];

describe('square solver baseline', () => {
  it('freezes the catalog count, identities and order', () => {
    expect(PUZZLES).toHaveLength(30);
    expect(PUZZLES.map((puzzle) => puzzle.id)).toEqual(EXPECTED_IDS);
    expect(EXPECTED_BASELINE.map((entry) => entry.id)).toEqual(EXPECTED_IDS);
    expect(new Set(EXPECTED_IDS).size).toBe(EXPECTED_IDS.length);
  });

  it('freezes the square dimension fingerprint', () => {
    expect(PUZZLES.map((puzzle) => [puzzle.width, puzzle.height])).toEqual(EXPECTED_DIMENSIONS);
    expect(PUZZLES.every((puzzle) => puzzle.width === puzzle.height)).toBe(true);
    expect(PUZZLES.every((puzzle) => !('size' in puzzle))).toBe(true);
  });

  it('matches the frozen solver result for every puzzle', () => {
    for (const expected of EXPECTED_BASELINE) {
      const puzzle = PUZZLES.find((entry) => entry.id === expected.id);
      if (puzzle === undefined) {
        throw new Error(`Baseline references a missing puzzle: ${expected.id}`);
      }

      const result = solvePuzzle(puzzle, { countAll: true });
      const actual = {
        classification: result.classification,
        solutionCount: result.solutionCount,
        solutionKeys: result.solutions.map((solution) => solutionKey(solution)),
        exhaustive: result.exhaustive,
        proven: result.proven,
        budgetExhausted: result.budgetExhausted,
      };
      const frozen = {
        classification: expected.classification,
        solutionCount: expected.solutionCount,
        solutionKeys: expected.solutionKeys,
        exhaustive: expected.exhaustive,
        proven: expected.proven,
        budgetExhausted: expected.budgetExhausted,
      };

      expect(result.errors).toEqual([]);
      expect(actual).toEqual(frozen);

      // Node counts are frozen as a regression diagnostic, not as an
      // unconditional semantic invariant. A future deliberate solver algorithm
      // change may update an expected node count only with an explicit
      // explanation and review. Never regenerate this fixture automatically to
      // make a failing test pass.
      expect(result.nodes).toBe(expected.nodes);
    }
  });
});
