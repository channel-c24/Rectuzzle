import { PUZZLES } from '../../src/data';
import {
  ENDLESS_RAMP_LENGTH,
  endlessPuzzleAt,
  normalizeEndlessSeed,
  squareTier,
} from '../../src/data/endlessLadder';
import type { Puzzle } from '../../src/domain/types';

const CATALOG_IDS = new Set(PUZZLES.map((puzzle) => puzzle.id));

function idsFrom(startOrdinal: number, count: number, seed: number): string[] {
  return Array.from({ length: count }, (_, index) => endlessPuzzleAt(startOrdinal + index, seed).id);
}

function sizesFrom(startOrdinal: number, count: number, seed: number): number[] {
  return Array.from(
    { length: count },
    (_, index) => {
      const puzzle = endlessPuzzleAt(startOrdinal + index, seed);
      expect(puzzle.width).toBe(puzzle.height);
      return puzzle.width;
    },
  );
}

describe('endlessPuzzleAt', () => {
  const indexOf = new Map(PUZZLES.map((puzzle, index) => [puzzle.id, index]));

  it('only serves square catalog puzzles', () => {
    const ids = idsFrom(0, 200, 99);
    expect(ids.every((id) => CATALOG_IDS.has(id))).toBe(true);
    expect(sizesFrom(0, 200, 99).length).toBe(200);
  });

  it('is deterministic for the same seed', () => {
    for (const ordinal of [0, 5, 30, 45, 76, 250]) {
      expect(endlessPuzzleAt(ordinal, 7)).toBe(endlessPuzzleAt(ordinal, 7));
    }
  });

  it('starts near the easiest puzzles and climbs the catalog', () => {
    for (const seed of [1, 2, 3, 99]) {
      const start = idsFrom(0, 5, seed).map((id) => indexOf.get(id)!);
      const later = idsFrom(ENDLESS_RAMP_LENGTH, 5, seed).map((id) => indexOf.get(id)!);
      expect(Math.max(...start)).toBeLessThan(PUZZLES.length * 0.2);
      expect(Math.min(...later)).toBeGreaterThan(PUZZLES.length * 0.6);
    }
  });

  it('stays in the hard part of the catalog after the ramp', () => {
    const tail = idsFrom(ENDLESS_RAMP_LENGTH, 100, 4).map((id) => indexOf.get(id)!);
    expect(Math.min(...tail)).toBeGreaterThan(PUZZLES.length * 0.6);
    expect(new Set(tail).size).toBeGreaterThan(5);
  });

  it('never shows the same puzzle twice in a row', () => {
    for (const seed of [1, 2, 3]) {
      const ids = idsFrom(0, 300, seed);
      for (let index = 1; index < ids.length; index += 1) {
        expect(ids[index]).not.toBe(ids[index - 1]);
      }
    }
  });

  it('uses the seed to vary the run', () => {
    expect(idsFrom(0, 30, 1)).not.toEqual(idsFrom(0, 30, 2));
  });

  it('normalizes invalid ordinals and seeds defensively', () => {
    expect(endlessPuzzleAt(-5, 3)).toBe(endlessPuzzleAt(0, 3));
    expect(endlessPuzzleAt(NaN, 3)).toBe(endlessPuzzleAt(0, 3));
    expect(endlessPuzzleAt(Infinity, 3)).toBe(endlessPuzzleAt(0, 3));
    expect(endlessPuzzleAt(3.9, 3)).toBe(endlessPuzzleAt(3, 3));
    expect(endlessPuzzleAt(30, NaN)).toBe(endlessPuzzleAt(30, 0));
    expect(endlessPuzzleAt(30, Infinity)).toBe(endlessPuzzleAt(30, 0));
  });

  it('resolves very large ordinals', () => {
    expect(endlessPuzzleAt(1_000_000, 5).width).toBeGreaterThanOrEqual(10);
  });
  it('rejects rectangular puzzles before they enter the ladder', () => {
    const rectangular: Puzzle = {
      version: 1,
      id: 'rect-6x8',
      width: 6,
      height: 8,
      clues: [{ row: 0, col: 0, value: 48 }],
      solution: [{ row: 0, col: 0, width: 6, height: 8 }],
    };

    expect(() => squareTier(rectangular)).toThrow(RangeError);
    expect(() => squareTier(rectangular)).toThrow(
      'Rectangular boards are not supported in Endless yet.',
    );
    expect(squareTier(PUZZLES[0]!)).toBe(5);
  });
});

describe('normalizeEndlessSeed', () => {
  it('coerces finite seeds to uint32', () => {
    expect(normalizeEndlessSeed(1)).toBe(1);
    expect(normalizeEndlessSeed(2 ** 32 + 5)).toBe(5);
    expect(normalizeEndlessSeed(-1)).toBe(4_294_967_295);
  });

  it('maps non-finite seeds to zero', () => {
    expect(normalizeEndlessSeed(NaN)).toBe(0);
    expect(normalizeEndlessSeed(Infinity)).toBe(0);
    expect(normalizeEndlessSeed(-Infinity)).toBe(0);
  });
});
