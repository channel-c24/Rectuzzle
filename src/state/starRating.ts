/**
 * Classic-mode star rating for a completed puzzle attempt.
 *
 * `solutionRectCount` is the rectangle count of the puzzle's canonical,
 * validated solution (`puzzle.solution.length`), not the rectangle count of
 * the partition the player happened to draw. Catalog validation rejects empty
 * or invalid solutions, so every puzzle that reaches gameplay has at least one
 * solution rectangle and the reference value stays stable for the attempt.
 *
 * `removalCount` is the number of actual rectangle-removal operations in the
 * current attempt. Previews, cancelled gestures, and taps that remove nothing
 * are not removals and must not be counted by the caller.
 *
 * Thresholds use integer products only, never floating-point percentages:
 *   3 stars: 4 * K <= R
 *   2 stars: 4 * K >  R && 2 * K <= R
 *   1 star : 2 * K >  R
 *
 * A completed puzzle therefore always earns at least one star; this function
 * cannot return zero. Invalid inputs return `null` instead of inventing a
 * fallback reference value, so callers can hide the rating rather than show a
 * fabricated one.
 */
export type StarRating = 1 | 2 | 3;

export function starsForRemovals(
  solutionRectCount: number,
  removalCount: number,
): StarRating | null {
  if (
    !Number.isFinite(solutionRectCount) ||
    !Number.isInteger(solutionRectCount) ||
    solutionRectCount < 1
  ) {
    return null;
  }

  if (
    !Number.isFinite(removalCount) ||
    !Number.isInteger(removalCount) ||
    removalCount < 0
  ) {
    return null;
  }

  if (4 * removalCount <= solutionRectCount) {
    return 3;
  }

  if (2 * removalCount <= solutionRectCount) {
    return 2;
  }

  return 1;
}
