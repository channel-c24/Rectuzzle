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

export function isWithinBoard(boardWidth: number, boardHeight: number, rect: Rect): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.row >= 0 &&
    rect.col >= 0 &&
    rect.row + rect.height <= boardHeight &&
    rect.col + rect.width <= boardWidth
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

// Two rectangles share an edge when they touch along a horizontal or vertical
// border with a positive overlap on the other axis. Diagonal contact (corner to
// corner) does not count, and neither do separated rectangles.
export function rectsShareEdge(a: Rect, b: Rect): boolean {
  const touchesHorizontally =
    (a.row + a.height === b.row || b.row + b.height === a.row) &&
    a.col < b.col + b.width &&
    b.col < a.col + a.width;
  const touchesVertically =
    (a.col + a.width === b.col || b.col + b.width === a.col) &&
    a.row < b.row + b.height &&
    b.row < a.row + a.height;
  return touchesHorizontally || touchesVertically;
}
