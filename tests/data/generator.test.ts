import { PUZZLES } from '../../src/data';
import { timeLimitForPuzzle } from '../../src/state/endlessDifficulty';
import {
  createRng,
  solveWithLogic,
  tryGenerate,
  type GenRect,
} from '../../scripts/generator/core';
import { normalizeSolution } from '../support/puzzleSolver';
import { LEGACY_PUZZLES } from '../fixtures/legacyPuzzles';

function key(rects: readonly GenRect[]): string {
  return JSON.stringify(normalizeSolution(rects));
}

describe('puzzle generator core', () => {
  it('is deterministic for the same seed', () => {
    const first = tryGenerate(7, createRng(5), { maxArea: 10, targetArea: 5 });
    const second = tryGenerate(7, createRng(5), { maxArea: 10, targetArea: 5 });
    expect(first).toEqual(second);
  });

  it('only returns puzzles the logic solver fully solves to the declared answer', () => {
    const rng = createRng(77);
    let produced = 0;
    for (let attempt = 0; attempt < 200 && produced < 15; attempt += 1) {
      const puzzle = tryGenerate(6 + (attempt % 4), rng, { maxArea: 12, targetArea: 4 });
      if (puzzle === null) {
        continue;
      }
      produced += 1;
      const result = solveWithLogic(puzzle);
      expect(result.solved).toBe(true);
      expect(key(result.rects)).toBe(key(puzzle.solution));
      expect(puzzle.solution.every((rect) => rect.width * rect.height >= 2)).toBe(true);
    }
    expect(produced).toBe(15);
  });

  it('agrees with the hand-made legacy puzzles', () => {
    for (const puzzle of LEGACY_PUZZLES) {
      const result = solveWithLogic(puzzle);
      if (result.solved) {
        expect(key(result.rects)).toBe(key(puzzle.solution));
      }
    }
  });
});

describe('bundled generated catalog', () => {
  it('solves every bundled puzzle by reasoning alone, to its declared answer', () => {
    for (const puzzle of PUZZLES) {
      const result = solveWithLogic(puzzle);
      expect(result.solved).toBe(true);
      expect(key(result.rects)).toBe(key(puzzle.solution));
    }
  });

  it('grows the board size from 5x5 and never shrinks it', () => {
    expect(PUZZLES[0]!.width).toBe(5);
    for (let index = 1; index < PUZZLES.length; index += 1) {
      expect(PUZZLES[index]!.width).toBeGreaterThanOrEqual(PUZZLES[index - 1]!.width);
      expect(PUZZLES[index]!.width).toBe(PUZZLES[index]!.height);
    }
    expect(PUZZLES[PUZZLES.length - 1]!.width).toBe(12);
  });

  it('gives every bundled puzzle an Endless time limit', () => {
    for (const puzzle of PUZZLES) {
      expect(timeLimitForPuzzle(puzzle.width, puzzle.clues.length)).not.toBeNull();
    }
  });
});
