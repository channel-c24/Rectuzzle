import { rectsEqual, rectsOverlap } from './geometry';
import type { Puzzle, Rect } from './types';

export interface Hint {
  /** The solution rectangle the hint places on the board. */
  readonly rect: Rect;
  /** Wrong rectangles on the board that sit where the hint goes and are taken away. */
  readonly conflicts: readonly Rect[];
}

/**
 * Picks the next rectangle a hint should reveal.
 *
 * Rectangles that are already placed correctly stay as they are. The hint
 * prefers a missing solution rectangle that fits without touching anything
 * the player placed, in reading order (top row first). Only when every
 * missing rectangle is blocked by a wrong placement does it pick the first
 * one and list the wrong rectangles that must make room for it.
 */
export function findHint(puzzle: Puzzle, placed: readonly Rect[]): Hint | null {
  const missing = puzzle.solution
    .filter((target) => !placed.some((rect) => rectsEqual(rect, target)))
    .slice()
    .sort((a, b) => a.row - b.row || a.col - b.col);

  if (missing.length === 0) {
    return null;
  }

  const conflictsFor = (target: Rect) => placed.filter((rect) => rectsOverlap(rect, target));
  const free = missing.find((target) => conflictsFor(target).length === 0);
  if (free !== undefined) {
    return { rect: free, conflicts: [] };
  }
  const target = missing[0]!;
  return { rect: target, conflicts: conflictsFor(target) };
}
