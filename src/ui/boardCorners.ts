import type { Coord, Rect } from '../domain/types';

/** Radius of the four outermost corners of the whole puzzle grid. */
export const BOARD_CORNER_RADIUS = 10;

/** Radius of the true exterior corners of a placed rectangle (and its overlays). */
export const RECT_CORNER_RADIUS = 6;

export interface CellCornerRadii {
  readonly borderTopLeftRadius?: number;
  readonly borderTopRightRadius?: number;
  readonly borderBottomLeftRadius?: number;
  readonly borderBottomRightRadius?: number;
}

/**
 * Returns the corner radii a single cell needs so that only the *actual*
 * exterior corners of its owning rectangle are rounded.
 *
 * A cell corner is exterior only when it lies on both the rectangle's outer
 * row edge and its outer column edge. Interior cells and edge-centre cells
 * therefore return `null`, which keeps shared edges square and seamless.
 *
 * `radius` is clamped to at most half the cell size so a small cell can never
 * be rounded past its own centre.
 */
export function cellCornerRadii(
  rect: Rect,
  cell: Coord,
  radius: number,
  cellSize: number,
): CellCornerRadii | null {
  const inside =
    cell.row >= rect.row &&
    cell.row < rect.row + rect.height &&
    cell.col >= rect.col &&
    cell.col < rect.col + rect.width;

  if (!inside) {
    return null;
  }

  const isTop = cell.row === rect.row;
  const isBottom = cell.row === rect.row + rect.height - 1;
  const isLeft = cell.col === rect.col;
  const isRight = cell.col === rect.col + rect.width - 1;

  const topLeft = isTop && isLeft;
  const topRight = isTop && isRight;
  const bottomLeft = isBottom && isLeft;
  const bottomRight = isBottom && isRight;

  if (!topLeft && !topRight && !bottomLeft && !bottomRight) {
    return null;
  }

  const clamped = Math.max(0, Math.min(radius, cellSize / 2));
  const radii: {
    borderTopLeftRadius?: number;
    borderTopRightRadius?: number;
    borderBottomLeftRadius?: number;
    borderBottomRightRadius?: number;
  } = {};

  if (topLeft) {
    radii.borderTopLeftRadius = clamped;
  }
  if (topRight) {
    radii.borderTopRightRadius = clamped;
  }
  if (bottomLeft) {
    radii.borderBottomLeftRadius = clamped;
  }
  if (bottomRight) {
    radii.borderBottomRightRadius = clamped;
  }

  return radii;
}
