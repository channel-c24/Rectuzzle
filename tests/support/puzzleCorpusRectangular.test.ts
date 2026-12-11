import { PUZZLES } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import {
  TIERS,
  canonicalKey,
  canonicalKeyForBoard,
  canonicalRects,
  canonicalRectsForBoard,
} from './puzzleCorpus';

type PointMap = (row: number, col: number) => readonly [number, number];

function rect(row: number, col: number, width: number, height: number): Rect {
  return { row, col, width, height };
}

function transformRect(entry: Rect, map: PointMap): Rect {
  const a = map(entry.row, entry.col);
  const b = map(entry.row + entry.height - 1, entry.col + entry.width - 1);
  return {
    row: Math.min(a[0], b[0]),
    col: Math.min(a[1], b[1]),
    width: Math.abs(a[1] - b[1]) + 1,
    height: Math.abs(a[0] - b[0]) + 1,
  };
}

function rectListKey(rects: readonly Rect[]): string {
  return [...rects]
    .sort(
      (a, b) => a.row - b.row || a.col - b.col || a.width - b.width || a.height - b.height,
    )
    .map((entry) => `${entry.row},${entry.col},${entry.width},${entry.height}`)
    .join('|');
}

function d2Maps(width: number, height: number): readonly PointMap[] {
  return [
    (row, col) => [row, col],
    (row, col) => [row, width - 1 - col],
    (row, col) => [height - 1 - row, col],
    (row, col) => [height - 1 - row, width - 1 - col],
  ];
}

const PORTRAIT_RECTS: readonly Rect[] = [rect(1, 2, 3, 2), rect(5, 6, 1, 4)];
const LANDSCAPE_RECTS: readonly Rect[] = [rect(2, 1, 2, 3), rect(6, 4, 4, 1)];

describe('rectangular D2 canonicalization', () => {
  it('applies every D2 transform to the 8x10 fixture with explicit coordinates', () => {
    const [identity, mirrorCols, mirrorRows, rotate180] = d2Maps(8, 10);

    expect(PORTRAIT_RECTS.map((entry) => transformRect(entry, identity!))).toEqual([
      rect(1, 2, 3, 2),
      rect(5, 6, 1, 4),
    ]);
    expect(PORTRAIT_RECTS.map((entry) => transformRect(entry, mirrorCols!))).toEqual([
      rect(1, 3, 3, 2),
      rect(5, 1, 1, 4),
    ]);
    expect(PORTRAIT_RECTS.map((entry) => transformRect(entry, mirrorRows!))).toEqual([
      rect(7, 2, 3, 2),
      rect(1, 6, 1, 4),
    ]);
    expect(PORTRAIT_RECTS.map((entry) => transformRect(entry, rotate180!))).toEqual([
      rect(7, 3, 3, 2),
      rect(1, 1, 1, 4),
    ]);
  });

  it('produces one canonical key from all four D2 transforms on 8x10', () => {
    const expectedRects = canonicalRectsForBoard(PORTRAIT_RECTS, 8, 10);
    const expectedKey = canonicalKeyForBoard(PORTRAIT_RECTS, 8, 10);
    const transformedKeys = d2Maps(8, 10).map((map) => {
      const transformed = PORTRAIT_RECTS.map((entry) => transformRect(entry, map));
      expect(canonicalRectsForBoard(transformed, 8, 10)).toEqual(expectedRects);
      return canonicalKeyForBoard(transformed, 8, 10);
    });

    expect(transformedKeys.every((key) => key === expectedKey)).toBe(true);
  });

  it('produces one canonical key from all four D2 transforms on 10x8', () => {
    const expectedRects = canonicalRectsForBoard(LANDSCAPE_RECTS, 10, 8);
    const expectedKey = canonicalKeyForBoard(LANDSCAPE_RECTS, 10, 8);
    const transformedKeys = d2Maps(10, 8).map((map) => {
      const transformed = LANDSCAPE_RECTS.map((entry) => transformRect(entry, map));
      expect(canonicalRectsForBoard(transformed, 10, 8)).toEqual(expectedRects);
      return canonicalKeyForBoard(transformed, 10, 8);
    });

    expect(new Set(transformedKeys)).toEqual(new Set([expectedKey]));
  });

  it('keeps the four transforms of each asymmetric fixture distinct before canonicalization', () => {
    for (const [rects, width, height] of [
      [PORTRAIT_RECTS, 8, 10],
      [LANDSCAPE_RECTS, 10, 8],
    ] as const) {
      const keys = d2Maps(width, height).map((map) =>
        rectListKey(rects.map((entry) => transformRect(entry, map))),
      );
      expect(new Set(keys).size).toBe(4);
    }
  });

  it('does not identify 90-degree/transpose-equivalent sets on a rectangular board', () => {
    const tall = [rect(0, 0, 2, 3)];
    const wide = [rect(0, 0, 3, 2)];

    expect(canonicalKeyForBoard(tall, 8, 10)).toBe('8x10|0,0,2,3');
    expect(canonicalKeyForBoard(wide, 8, 10)).toBe('8x10|0,0,3,2');
    expect(canonicalKeyForBoard(tall, 8, 10)).not.toBe(
      canonicalKeyForBoard(wide, 8, 10),
    );

    // Contrast: the square helper deliberately includes transpose/90-degree.
    expect(canonicalKey(tall, 4)).toBe(canonicalKey(wide, 4));
  });
});

describe('dimension-aware canonical keys', () => {
  it('prefixes keys with the board dimensions', () => {
    expect(canonicalKeyForBoard([rect(0, 0, 1, 1)], 8, 10)).toBe('8x10|0,0,1,1');
    expect(canonicalKeyForBoard([rect(0, 0, 1, 1)], 10, 8)).toBe('10x8|0,0,1,1');
    expect(canonicalKeyForBoard([rect(0, 0, 1, 1)], 8, 8)).toBe('8x8|0,0,1,1');
  });

  it('never shares a key between boards of different dimensions', () => {
    const rects = [rect(0, 0, 1, 1)];

    expect(canonicalKeyForBoard(rects, 8, 10)).not.toBe(
      canonicalKeyForBoard(rects, 10, 8),
    );
    expect(canonicalKeyForBoard(rects, 8, 10)).not.toBe(
      canonicalKeyForBoard(rects, 8, 8),
    );
  });

  it('rejects invalid board dimensions with RangeError', () => {
    for (const [width, height] of [
      [0, 10],
      [-1, 10],
      [8.5, 10],
      [Number.NaN, 10],
      [Number.POSITIVE_INFINITY, 10],
      [8, 0],
      [8, -1],
      [8, 10.5],
    ] as const) {
      expect(() => canonicalRectsForBoard([], width, height)).toThrow(RangeError);
      expect(() => canonicalKeyForBoard([], width, height)).toThrow(RangeError);
    }
  });

  it('rejects out-of-bounds rectangles with RangeError', () => {
    const invalidRects: readonly Rect[] = [
      rect(-1, 0, 1, 2),
      rect(0, -1, 2, 1),
      rect(0, 0, 0, 2),
      rect(0, 0, 2, 0),
      rect(0, 0, 1.5, 2),
      rect(9, 0, 1, 2),
      rect(0, 8, 1, 2),
    ];

    for (const invalid of invalidRects) {
      expect(() => canonicalRectsForBoard([invalid], 8, 10)).toThrow(RangeError);
      expect(() => canonicalKeyForBoard([invalid], 8, 10)).toThrow(RangeError);
    }
  });
});

describe('square parity with the existing catalog', () => {
  it('delegates square rect canonicalization to the unchanged helper', () => {
    expect(PUZZLES).toHaveLength(30);

    for (const puzzle of PUZZLES) {
      expect(canonicalRectsForBoard(puzzle.solution, puzzle.width, puzzle.height)).toEqual(
        canonicalRects(puzzle.solution, puzzle.width),
      );
      expect(canonicalKeyForBoard(puzzle.solution, puzzle.width, puzzle.height)).toBe(
        `${puzzle.width}x${puzzle.height}|${canonicalKey(puzzle.solution, puzzle.width)}`,
      );
    }
  });

  it('keeps each square tier distinct under the dimension-aware helper', () => {
    for (const tier of TIERS) {
      const puzzles = PUZZLES.filter(
        (puzzle) => puzzle.width === tier.size && puzzle.height === tier.size,
      );
      expect(puzzles).toHaveLength(tier.count);

      const keys = new Set(
        puzzles.map((puzzle) =>
          canonicalKeyForBoard(puzzle.solution, puzzle.width, puzzle.height),
        ),
      );
      expect(keys.size).toBe(tier.count);
    }
  });
});
