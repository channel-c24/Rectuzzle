import type { Coord, Rect } from '../../src/domain/types';
import {
  BOARD_CORNER_RADIUS,
  RECT_CORNER_RADIUS,
  cellCornerRadii,
} from '../../src/ui/boardCorners';

const CELL = 40;

function radii(rect: Rect, cell: Coord, radius = RECT_CORNER_RADIUS, cellSize = CELL) {
  return cellCornerRadii(rect, cell, radius, cellSize);
}

describe('corner radius constants', () => {
  it('exposes the approved board and rectangle radii', () => {
    expect(BOARD_CORNER_RADIUS).toBe(10);
    expect(RECT_CORNER_RADIUS).toBe(6);
  });
});

describe('cellCornerRadii', () => {
  it('rounds one distinct corner on each cell of a 2x2 rectangle', () => {
    const rect: Rect = { row: 0, col: 0, width: 2, height: 2 };

    expect(radii(rect, { row: 0, col: 0 })).toEqual({ borderTopLeftRadius: 6 });
    expect(radii(rect, { row: 0, col: 1 })).toEqual({ borderTopRightRadius: 6 });
    expect(radii(rect, { row: 1, col: 0 })).toEqual({ borderBottomLeftRadius: 6 });
    expect(radii(rect, { row: 1, col: 1 })).toEqual({ borderBottomRightRadius: 6 });
  });

  it('rounds only the four corner cells of a 3x3 rectangle', () => {
    const rect: Rect = { row: 1, col: 1, width: 3, height: 3 };

    expect(radii(rect, { row: 1, col: 1 })).toEqual({ borderTopLeftRadius: 6 });
    expect(radii(rect, { row: 1, col: 3 })).toEqual({ borderTopRightRadius: 6 });
    expect(radii(rect, { row: 3, col: 1 })).toEqual({ borderBottomLeftRadius: 6 });
    expect(radii(rect, { row: 3, col: 3 })).toEqual({ borderBottomRightRadius: 6 });

    // Edge-centre and centre cells keep square corners.
    const interior: Coord[] = [
      { row: 1, col: 2 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
      { row: 2, col: 3 },
      { row: 3, col: 2 },
    ];
    for (const cell of interior) {
      expect(radii(rect, cell)).toBeNull();
    }
  });

  it('rounds both corners on the ends of a 1x3 horizontal rectangle', () => {
    const rect: Rect = { row: 2, col: 0, width: 3, height: 1 };

    expect(radii(rect, { row: 2, col: 0 })).toEqual({
      borderTopLeftRadius: 6,
      borderBottomLeftRadius: 6,
    });
    expect(radii(rect, { row: 2, col: 1 })).toBeNull();
    expect(radii(rect, { row: 2, col: 2 })).toEqual({
      borderTopRightRadius: 6,
      borderBottomRightRadius: 6,
    });
  });

  it('rounds both corners on the ends of a 3x1 vertical rectangle', () => {
    const rect: Rect = { row: 0, col: 4, width: 1, height: 3 };

    expect(radii(rect, { row: 0, col: 4 })).toEqual({
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
    });
    expect(radii(rect, { row: 1, col: 4 })).toBeNull();
    expect(radii(rect, { row: 2, col: 4 })).toEqual({
      borderBottomLeftRadius: 6,
      borderBottomRightRadius: 6,
    });
  });

  it('rounds both cells of a 1x2 rectangle', () => {
    const rect: Rect = { row: 5, col: 0, width: 2, height: 1 };

    expect(radii(rect, { row: 5, col: 0 })).toEqual({
      borderTopLeftRadius: 6,
      borderBottomLeftRadius: 6,
    });
    expect(radii(rect, { row: 5, col: 1 })).toEqual({
      borderTopRightRadius: 6,
      borderBottomRightRadius: 6,
    });
  });

  it('returns null for a cell outside the owning rectangle', () => {
    const rect: Rect = { row: 1, col: 1, width: 2, height: 2 };

    expect(radii(rect, { row: 0, col: 0 })).toBeNull();
    expect(radii(rect, { row: 1, col: 0 })).toBeNull();
    expect(radii(rect, { row: 0, col: 1 })).toBeNull();
    expect(radii(rect, { row: 3, col: 3 })).toBeNull();
    expect(radii(rect, { row: 1, col: 3 })).toBeNull();
    expect(radii(rect, { row: 3, col: 1 })).toBeNull();
  });

  it('clamps the radius to at most half the cell size', () => {
    const rect: Rect = { row: 0, col: 0, width: 1, height: 1 };
    const cell: Coord = { row: 0, col: 0 };

    expect(radii(rect, cell, 6, 40)).toEqual({
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
      borderBottomLeftRadius: 6,
      borderBottomRightRadius: 6,
    });
    expect(radii(rect, cell, 6, 8)).toEqual({
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      borderBottomLeftRadius: 4,
      borderBottomRightRadius: 4,
    });
    expect(radii(rect, cell, 6, 4)).toEqual({
      borderTopLeftRadius: 2,
      borderTopRightRadius: 2,
      borderBottomLeftRadius: 2,
      borderBottomRightRadius: 2,
    });
    expect(radii(rect, cell, 100, 40)).toEqual({
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderBottomLeftRadius: 20,
      borderBottomRightRadius: 20,
    });
  });

  it('never returns a negative radius', () => {
    const rect: Rect = { row: 0, col: 0, width: 1, height: 1 };

    expect(radii(rect, { row: 0, col: 0 }, -5, 40)).toEqual({
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
    });
  });
});
