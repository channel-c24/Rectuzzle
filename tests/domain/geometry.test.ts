import { isWithinBoard, normalizeRect, rectArea, rectCells, rectsEqual, rectsOverlap } from '../../src/domain/geometry';
import type { Rect } from '../../src/domain/types';

describe('rectArea', () => {
  it('computes the area of a unit rectangle', () => {
    expect(rectArea({ row: 0, col: 0, width: 1, height: 1 })).toBe(1);
  });

  it('computes the area of a multi-cell rectangle', () => {
    expect(rectArea({ row: 2, col: 1, width: 4, height: 3 })).toBe(12);
  });
});

describe('normalizeRect', () => {
  it('produces the same rectangle regardless of corner order', () => {
    const a = normalizeRect({ row: 0, col: 0 }, { row: 1, col: 2 });
    const b = normalizeRect({ row: 1, col: 2 }, { row: 0, col: 0 });
    expect(a).toEqual({ row: 0, col: 0, width: 3, height: 2 });
    expect(b).toEqual(a);
  });

  it('handles a single repeated cell as a 1x1 rectangle', () => {
    expect(normalizeRect({ row: 2, col: 3 }, { row: 2, col: 3 })).toEqual({
      row: 2,
      col: 3,
      width: 1,
      height: 1,
    });
  });
});

describe('rectCells', () => {
  it('enumerates every covered cell', () => {
    const cells = rectCells({ row: 1, col: 1, width: 2, height: 2 });
    expect(cells).toHaveLength(4);
    expect(cells).toEqual(
      expect.arrayContaining([
        { row: 1, col: 1 },
        { row: 1, col: 2 },
        { row: 2, col: 1 },
        { row: 2, col: 2 },
      ]),
    );
  });
});

describe('isWithinBoard', () => {
  const inside: Rect = { row: 0, col: 0, width: 4, height: 4 };
  it('accepts a rectangle that fills the board', () => {
    expect(isWithinBoard(4, inside)).toBe(true);
  });

  it('rejects a rectangle that exceeds the board', () => {
    expect(isWithinBoard(4, { row: 3, col: 3, width: 2, height: 2 })).toBe(false);
  });

  it('rejects a rectangle with a non-positive dimension', () => {
    expect(isWithinBoard(4, { row: 0, col: 0, width: 0, height: 2 })).toBe(false);
  });
});

describe('rectsEqual', () => {
  it('compares rectangles by geometry', () => {
    expect(rectsEqual({ row: 1, col: 2, width: 3, height: 1 }, { row: 1, col: 2, width: 3, height: 1 })).toBe(true);
    expect(rectsEqual({ row: 1, col: 2, width: 3, height: 1 }, { row: 1, col: 2, width: 1, height: 3 })).toBe(false);
  });
});

describe('rectsOverlap', () => {
  it('detects overlapping rectangles', () => {
    expect(rectsOverlap({ row: 0, col: 0, width: 2, height: 2 }, { row: 1, col: 1, width: 2, height: 2 })).toBe(true);
  });

  it('treats edge-adjacent rectangles as non-overlapping', () => {
    expect(rectsOverlap({ row: 0, col: 0, width: 2, height: 2 }, { row: 0, col: 2, width: 2, height: 2 })).toBe(false);
  });
});
