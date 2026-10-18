import type { Coord, Rect } from '../domain/types';
import { normalizeRect } from '../domain/geometry';

function clampIndex(value: number, size: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (value < 0) {
    return 0;
  }
  if (value > size - 1) {
    return size - 1;
  }
  return value;
}

export function cellFromPoint(x: number, y: number, cellSize: number, size: number): Coord {
  return {
    row: clampIndex(Math.floor(y / cellSize), size),
    col: clampIndex(Math.floor(x / cellSize), size),
  };
}

export type GestureResult =
  | { readonly kind: 'tap'; readonly coord: Coord }
  | { readonly kind: 'drag'; readonly rect: Rect };

export function resolveGesture(start: Coord, end: Coord, moved: boolean): GestureResult {
  const sameCell = start.row === end.row && start.col === end.col;
  if (sameCell && !moved) {
    return { kind: 'tap', coord: end };
  }
  return { kind: 'drag', rect: normalizeRect(start, end) };
}
