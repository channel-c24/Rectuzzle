import { PUZZLES } from '../../src/data';
import { rectArea } from '../../src/domain/geometry';
import {
  containsCell,
  validateMove,
  validatePartition,
  validatePuzzleDefinition,
} from '../../src/domain/rules';
import type { Rect } from '../../src/domain/types';
import { createInitialState, gameReducer } from '../../src/state/gameReducer';
import {
  TUTORIAL_PUZZLE,
  TUTORIAL_PUZZLE_ID,
} from '../../src/tutorial/tutorialPuzzle';
import { normalizeSolution, solvePuzzle } from '../support/puzzleSolver';

function rectKey(rect: Rect): string {
  return `${rect.row}:${rect.col}:${rect.width}:${rect.height}`;
}

function allRectangles(width: number, height: number): Rect[] {
  const rectangles: Rect[] = [];
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      for (let rectangleHeight = 1; row + rectangleHeight <= height; rectangleHeight += 1) {
        for (let rectangleWidth = 1; col + rectangleWidth <= width; rectangleWidth += 1) {
          rectangles.push({
            row,
            col,
            width: rectangleWidth,
            height: rectangleHeight,
          });
        }
      }
    }
  }
  return rectangles;
}

function validSinglePlacements(): Rect[] {
  return allRectangles(TUTORIAL_PUZZLE.width, TUTORIAL_PUZZLE.height).filter(
    (rect) => validateMove(TUTORIAL_PUZZLE, [], rect).valid,
  );
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) {
    return [items.slice()];
  }

  const result: T[][] = [];
  items.forEach((item, index) => {
    const rest = [...items.slice(0, index), ...items.slice(index + 1)];
    for (const permutation of permutations(rest)) {
      result.push([item, ...permutation]);
    }
  });
  return result;
}

describe('tutorial puzzle definition', () => {
  it('is structurally valid and uses the approved 4x4 layout', () => {
    expect(validatePuzzleDefinition(TUTORIAL_PUZZLE).valid).toBe(true);
    expect(TUTORIAL_PUZZLE.id).toBe(TUTORIAL_PUZZLE_ID);
    expect(TUTORIAL_PUZZLE.width).toBe(4);
    expect(TUTORIAL_PUZZLE.height).toBe(4);
    expect(TUTORIAL_PUZZLE.clues).toEqual([
      { row: 2, col: 0, value: 4 },
      { row: 0, col: 3, value: 3 },
      { row: 2, col: 1, value: 4 },
      { row: 2, col: 3, value: 3 },
      { row: 3, col: 1, value: 2 },
    ]);
    expect(TUTORIAL_PUZZLE.solution).toEqual([
      { row: 0, col: 0, width: 1, height: 4 },
      { row: 0, col: 1, width: 3, height: 1 },
      { row: 1, col: 1, width: 2, height: 2 },
      { row: 1, col: 3, width: 1, height: 3 },
      { row: 3, col: 1, width: 2, height: 1 },
    ]);
  });

  it('is not part of the production puzzle catalog', () => {
    expect(PUZZLES.some((puzzle) => puzzle.id === TUTORIAL_PUZZLE_ID)).toBe(false);
  });

  it('has a valid complete solution covering the board exactly', () => {
    const result = validatePartition(TUTORIAL_PUZZLE, TUTORIAL_PUZZLE.solution);
    expect(result.valid).toBe(true);
    expect(
      TUTORIAL_PUZZLE.solution.reduce((total, rect) => total + rectArea(rect), 0),
    ).toBe(TUTORIAL_PUZZLE.width * TUTORIAL_PUZZLE.height);
    expect(
      TUTORIAL_PUZZLE.clues.reduce((total, clue) => total + clue.value, 0),
    ).toBe(TUTORIAL_PUZZLE.width * TUTORIAL_PUZZLE.height);
  });

  it('uses five distinct shapes rather than identical strips', () => {
    const shapes = TUTORIAL_PUZZLE.solution.map((rect) => `${rect.width}x${rect.height}`);

    expect(new Set(shapes).size).toBe(5);
    expect(shapes.sort()).toEqual(['1x3', '1x4', '2x1', '2x2', '3x1']);
    expect(TUTORIAL_PUZZLE.solution.every((rect) => rect.height === 1)).toBe(false);
    expect(TUTORIAL_PUZZLE.solution.every((rect) => rect.width === 1)).toBe(false);
  });
});

describe('tutorial puzzle unique solution', () => {
  it('proves the declared solution is the only complete solution', () => {
    const result = solvePuzzle(TUTORIAL_PUZZLE, { countAll: true });

    expect(result.errors).toEqual([]);
    expect(result.classification).toBe('unique');
    expect(result.solutionCount).toBe(1);
    expect(result.exhaustive).toBe(true);
    expect(result.proven).toBe(true);
    expect(result.budgetExhausted).toBe(false);
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0]).toEqual(normalizeSolution(TUTORIAL_PUZZLE.solution));
  });

  it('has six valid single placements: five intended plus the E-left alternative', () => {
    const validRectangles = validSinglePlacements();

    expect(validRectangles.map(rectKey).sort()).toEqual(
      [
        '0:0:1:4',
        '0:1:3:1',
        '1:1:2:2',
        '1:3:1:3',
        '3:0:2:1',
        '3:1:2:1',
      ].sort(),
    );
    expect(validRectangles).toHaveLength(6);
  });

  it('cannot complete the board after the E-left alternative blocks the forced strip', () => {
    const eLeft: Rect = { row: 3, col: 0, width: 2, height: 1 };
    const forcedStrip: Rect = { row: 0, col: 0, width: 1, height: 4 };
    const aCandidates = validSinglePlacements().filter((rect) =>
      containsCell(rect, { row: 2, col: 0 }),
    );

    // Every complete partition must cover the clue at (2, 0), and this is its
    // only valid rectangle. The E-left alternative overlaps it.
    expect(aCandidates).toEqual([forcedStrip]);
    expect(validateMove(TUTORIAL_PUZZLE, [eLeft], forcedStrip).valid).toBe(false);

    const placed = gameReducer(createInitialState(TUTORIAL_PUZZLE), {
      type: 'placeRect',
      rect: eLeft,
    });
    expect(placed.feedback?.kind).toBe('success');
    expect(placed.placed).toHaveLength(1);

    const result = solvePuzzle(TUTORIAL_PUZZLE, { countAll: true });
    expect(
      result.solutions[0]!.some((rect) => rectKey(rect) === rectKey(eLeft)),
    ).toBe(false);
  });

  it('reaches the same complete state in all 120 intended placement orders', () => {
    const orders = permutations(TUTORIAL_PUZZLE.solution);

    expect(orders).toHaveLength(120);
    for (const order of orders) {
      const state = order.reduce(
        (current, rect) =>
          gameReducer(current, {
            type: 'placeRect',
            rect,
          }),
        createInitialState(TUTORIAL_PUZZLE),
      );
      expect(state.won).toBe(true);
      expect(state.placed).toHaveLength(5);
    }
  });
});
