import { cellFromPoint, resolveGesture } from '../../src/ui/gesture';

describe('cellFromPoint', () => {
  const cellSize = 100;
  const width = 4;
  const height = 4;

  it('maps a point inside the first cell', () => {
    expect(cellFromPoint(0, 0, cellSize, width, height)).toEqual({ row: 0, col: 0 });
    expect(cellFromPoint(99, 99, cellSize, width, height)).toEqual({ row: 0, col: 0 });
  });

  it('maps points to the correct row and column', () => {
    expect(cellFromPoint(100, 0, cellSize, width, height)).toEqual({ row: 0, col: 1 });
    expect(cellFromPoint(250, 250, cellSize, width, height)).toEqual({ row: 2, col: 2 });
    expect(cellFromPoint(399, 399, cellSize, width, height)).toEqual({ row: 3, col: 3 });
  });

  it('clamps negative coordinates to the first cell', () => {
    expect(cellFromPoint(-25, -25, cellSize, width, height)).toEqual({ row: 0, col: 0 });
  });

  it('clamps coordinates beyond the board to the last cell', () => {
    expect(cellFromPoint(400, 400, cellSize, width, height)).toEqual({ row: 3, col: 3 });
    expect(cellFromPoint(5000, 5000, cellSize, width, height)).toEqual({ row: 3, col: 3 });
  });

  it('never returns a cell outside the board', () => {
    for (const value of [-1000, -1, 0, 399, 400, 1000]) {
      const cell = cellFromPoint(value, value, cellSize, width, height);
      expect(cell.row).toBeGreaterThanOrEqual(0);
      expect(cell.row).toBeLessThan(height);
      expect(cell.col).toBeGreaterThanOrEqual(0);
      expect(cell.col).toBeLessThan(width);
    }
  });

  it('clamps columns against width and rows against height independently', () => {
    expect(cellFromPoint(350, 550, cellSize, 4, 6)).toEqual({ row: 5, col: 3 });
    expect(cellFromPoint(550, 350, cellSize, 6, 4)).toEqual({ row: 3, col: 5 });
    expect(cellFromPoint(5000, 0, cellSize, 3, 2)).toEqual({ row: 0, col: 2 });
    expect(cellFromPoint(0, 5000, cellSize, 3, 2)).toEqual({ row: 1, col: 0 });
  });
});

describe('resolveGesture', () => {
  it('treats a stationary gesture as a tap', () => {
    expect(resolveGesture({ row: 1, col: 2 }, { row: 1, col: 2 }, false)).toEqual({
      kind: 'tap',
      coord: { row: 1, col: 2 },
    });
  });

  it('resolves a horizontal drag', () => {
    expect(resolveGesture({ row: 0, col: 0 }, { row: 0, col: 2 }, true)).toEqual({
      kind: 'drag',
      rect: { row: 0, col: 0, width: 3, height: 1 },
    });
  });

  it('resolves a vertical drag', () => {
    expect(resolveGesture({ row: 0, col: 0 }, { row: 2, col: 0 }, true)).toEqual({
      kind: 'drag',
      rect: { row: 0, col: 0, width: 1, height: 3 },
    });
  });

  it('resolves a diagonal drag', () => {
    expect(resolveGesture({ row: 0, col: 0 }, { row: 2, col: 2 }, true)).toEqual({
      kind: 'drag',
      rect: { row: 0, col: 0, width: 3, height: 3 },
    });
  });

  it('normalizes drags in either direction to the same rectangle', () => {
    const forward = resolveGesture({ row: 0, col: 0 }, { row: 1, col: 2 }, true);
    const reverse = resolveGesture({ row: 1, col: 2 }, { row: 0, col: 0 }, true);
    expect(reverse).toEqual(forward);
  });

  it('treats a same-cell gesture that moved as a 1x1 drag', () => {
    expect(resolveGesture({ row: 3, col: 3 }, { row: 3, col: 3 }, true)).toEqual({
      kind: 'drag',
      rect: { row: 3, col: 3, width: 1, height: 1 },
    });
  });

  it('treats differing cells as a drag even without a movement flag', () => {
    expect(resolveGesture({ row: 0, col: 0 }, { row: 1, col: 1 }, false)).toEqual({
      kind: 'drag',
      rect: { row: 0, col: 0, width: 2, height: 2 },
    });
  });
});
