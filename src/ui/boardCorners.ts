import type { Rect } from '../domain/types';

/**
 * Geometry of the premium board: a rounded tray holding recessed wells, with
 * placed rectangles drawn as raised tiles (like the logo pieces).
 *
 * Every cell keeps its full `cellSize` footprint, so touch math is unchanged.
 * Wells and tiles are inset by half a gap on each side, which leaves an even
 * gap between neighbours.
 */

/** Radius of the tray's outer corners. */
export const BOARD_CORNER_RADIUS = 18;

/** Space between the tray's edge and the first row/column of cells. */
export const TRAY_PADDING = 5;

/** Gap between neighbouring wells/tiles; scales down on dense boards. */
export function cellGap(cellSize: number): number {
  return Math.max(2, Math.min(4, cellSize * 0.07));
}

/** Corner radius of an empty well. */
export function wellRadius(cellSize: number): number {
  return Math.max(3, Math.min(7, cellSize * 0.12));
}

/** Corner radius of a placed tile (and of overlays that trace it). */
export function tileRadius(cellSize: number): number {
  return Math.max(4, Math.min(9, cellSize * 0.15));
}

/** Width of the even frame drawn around every side of a placed tile. */
export function tileFrameWidth(cellSize: number): number {
  return Math.max(1.5, Math.min(2.5, Math.round(cellSize * 0.07) / 2));
}

export interface InsetFrame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Frame of a rectangle in board pixels, inset by half a gap on every side. */
export function insetRectFrame(rect: Rect, cellSize: number, extra = 0): InsetFrame {
  const half = cellGap(cellSize) / 2 - extra;
  return {
    left: rect.col * cellSize + half,
    top: rect.row * cellSize + half,
    width: rect.width * cellSize - half * 2,
    height: rect.height * cellSize - half * 2,
  };
}
