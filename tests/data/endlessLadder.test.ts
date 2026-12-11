import { PUZZLES } from '../../src/data';
import { endlessPuzzleAt, normalizeEndlessSeed, squareTier } from '../../src/data/endlessLadder';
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
  it('replays the bundled easy-to-hard order in cycle 0', () => {
    expect(idsFrom(0, PUZZLES.length, 123)).toEqual(PUZZLES.map((puzzle) => puzzle.id));
    expect(sizesFrom(0, PUZZLES.length, 123)).toEqual(PUZZLES.map((puzzle) => puzzle.width));
    expect(PUZZLES.every((puzzle) => puzzle.width === puzzle.height)).toBe(true);
  });

  it('is deterministic for the same seed beyond cycle 0', () => {
    for (const ordinal of [30, 45, 56, 76, 86, 250]) {
      expect(endlessPuzzleAt(ordinal, 7)).toBe(endlessPuzzleAt(ordinal, 7));
    }
  });

  it('drops the smallest tier in cycle 1', () => {
    const sizes = sizesFrom(30, 26, 7);
    expect(sizes.every((size) => size >= 5)).toBe(true);
    expect(new Set(sizes)).toEqual(new Set([5, 6, 7]));
  });

  it('drops the two smallest tiers from cycle 2', () => {
    const sizes = sizesFrom(56, 20, 7);
    expect(sizes.every((size) => size >= 6)).toBe(true);
    expect(new Set(sizes)).toEqual(new Set([6, 7]));
  });

  it('stays on the largest tier from cycle 3 onward', () => {
    expect(sizesFrom(76, 10, 7).every((size) => size === 7)).toBe(true);
    expect(sizesFrom(86, 10, 7).every((size) => size === 7)).toBe(true);
  });

  it('does not repeat a puzzle within a cycle', () => {
    for (const [start, count] of [
      [30, 26],
      [56, 20],
      [76, 10],
      [86, 10],
    ] as const) {
      expect(new Set(idsFrom(start, count, 11)).size).toBe(count);
    }
  });

  it('repeats the largest-tier set explicitly across tail cycles', () => {
    expect(new Set(idsFrom(76, 10, 11))).toEqual(new Set(idsFrom(86, 10, 11)));
  });

  it('produces explicit repetitions over a long run', () => {
    const ids = idsFrom(0, 200, 99);
    expect(ids.every((id) => CATALOG_IDS.has(id))).toBe(true);
    expect(new Set(ids).size).toBeLessThan(ids.length);
  });

  it('uses the seed to vary later-cycle order', () => {
    expect(idsFrom(30, 26, 1)).not.toEqual(idsFrom(30, 26, 2));
  });

  it('normalizes invalid ordinals and seeds defensively', () => {
    expect(endlessPuzzleAt(-5, 3)).toBe(endlessPuzzleAt(0, 3));
    expect(endlessPuzzleAt(NaN, 3)).toBe(endlessPuzzleAt(0, 3));
    expect(endlessPuzzleAt(Infinity, 3)).toBe(endlessPuzzleAt(0, 3));
    expect(endlessPuzzleAt(3.9, 3)).toBe(endlessPuzzleAt(3, 3));
    expect(endlessPuzzleAt(30, NaN)).toBe(endlessPuzzleAt(30, 0));
    expect(endlessPuzzleAt(30, Infinity)).toBe(endlessPuzzleAt(30, 0));
  });

  it('resolves very large ordinals without iterating every cycle', () => {
    expect(endlessPuzzleAt(1_000_000, 5).width).toBe(7);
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
    expect(squareTier(PUZZLES[0]!)).toBe(4);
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
