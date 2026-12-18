import type { Rect } from '../../src/domain/types';
import {
  BOARD_CORNER_RADIUS,
  TRAY_PADDING,
  cellGap,
  insetRectFrame,
  tileFrameWidth,
  tileRadius,
  wellRadius,
} from '../../src/ui/boardCorners';

describe('board geometry constants', () => {
  it('exposes the tray radius and padding', () => {
    expect(BOARD_CORNER_RADIUS).toBe(18);
    expect(TRAY_PADDING).toBe(5);
  });
});

describe('size-dependent board geometry', () => {
  it('keeps the gap between 2 and 4 points', () => {
    expect(cellGap(10)).toBe(2);
    expect(cellGap(40)).toBeCloseTo(2.8);
    expect(cellGap(200)).toBe(4);
  });

  it('keeps radii and the tile frame within their bounds', () => {
    for (const size of [10, 28, 40, 70, 200]) {
      expect(wellRadius(size)).toBeGreaterThanOrEqual(3);
      expect(wellRadius(size)).toBeLessThanOrEqual(7);
      expect(tileRadius(size)).toBeGreaterThanOrEqual(4);
      expect(tileRadius(size)).toBeLessThanOrEqual(9);
      expect(tileFrameWidth(size)).toBeGreaterThanOrEqual(1.5);
      expect(tileFrameWidth(size)).toBeLessThanOrEqual(2.5);
    }
  });
});

describe('insetRectFrame', () => {
  it('insets a rectangle by half a gap on every side', () => {
    const rect: Rect = { row: 1, col: 2, width: 3, height: 2 };
    const cell = 50;
    const half = cellGap(cell) / 2;

    expect(insetRectFrame(rect, cell)).toEqual({
      left: 100 + half,
      top: 50 + half,
      width: 150 - half * 2,
      height: 100 - half * 2,
    });
  });

  it('can grow the frame outward for outlines', () => {
    const rect: Rect = { row: 0, col: 0, width: 1, height: 1 };
    const tight = insetRectFrame(rect, 40);
    const outline = insetRectFrame(rect, 40, 1);

    expect(outline.left).toBeCloseTo(tight.left - 1);
    expect(outline.width).toBeCloseTo(tight.width + 2);
  });

  it('leaves an even gap between neighbouring rectangles', () => {
    const cell = 40;
    const left = insetRectFrame({ row: 0, col: 0, width: 2, height: 1 }, cell);
    const right = insetRectFrame({ row: 0, col: 2, width: 1, height: 1 }, cell);

    expect(right.left - (left.left + left.width)).toBeCloseTo(cellGap(cell));
  });
});
