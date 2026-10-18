import type { Coord, Rect } from './types';

export function rectArea(rect: Rect): number {
  return rect.width * rect.height;
}

export function normalizeRect(a: Coord, b: Coord): Rect {
  return {
    row: Math.min(a.row, b.row),
    col: Math.min(a.col, b.col),
    width: Math.abs(a.col - b.col) + 1,
    height: Math.abs(a.row - b.row) + 1,
  };
}

export function rectCells(rect: Rect): Coord[] {
  const cells: Coord[] = [];
  for (let row = rect.row; row < rect.row + rect.height; row++) {
    for (let col = rect.col; col < rect.col + rect.width; col++) {
      cells.push({ row, col });
    }
  }
  return cells;
}

export function isWithinBoard(size: number, rect: Rect): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.row >= 0 &&
    rect.col >= 0 &&
    rect.row + rect.height <= size &&
    rect.col + rect.width <= size
  );
}

export function rectsEqual(a: Rect, b: Rect): boolean {
  return a.row === b.row && a.col === b.col && a.width === b.width && a.height === b.height;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.col < b.col + b.width &&
    b.col < a.col + a.width &&
    a.row < b.row + b.height &&
    b.row < a.row + a.height
  );
}
