// Deterministic selection of a palette slot for a newly placed rectangle.
//
// Priority:
//   1. A palette color not used by any placed rectangle (guarantees no color
//      clash, including with edge-adjacent rectangles).
//   2. Otherwise, a palette color not used by any edge-adjacent rectangle.
//   3. Otherwise (palette exhausted among the adjacent rectangles), the color
//      with the fewest adjacent conflicts, breaking ties by the lowest palette
//      index. This step cannot promise a conflict-free color; it is the
//      documented minimum-conflict fallback.
export function pickColorIndex(
  allColorIndices: readonly number[],
  adjacentColorIndices: readonly number[],
  paletteSize: number,
): number {
  if (paletteSize <= 0) {
    return 0;
  }

  const globallyUsed = new Set(allColorIndices);
  for (let index = 0; index < paletteSize; index++) {
    if (!globallyUsed.has(index)) {
      return index;
    }
  }

  const adjacentUsed = new Set(adjacentColorIndices);
  for (let index = 0; index < paletteSize; index++) {
    if (!adjacentUsed.has(index)) {
      return index;
    }
  }

  const conflicts = new Array<number>(paletteSize).fill(0);
  for (const colorIndex of adjacentColorIndices) {
    if (colorIndex >= 0 && colorIndex < paletteSize) {
      conflicts[colorIndex] = (conflicts[colorIndex] ?? 0) + 1;
    }
  }

  let bestIndex = 0;
  let bestConflicts = Number.POSITIVE_INFINITY;
  for (let index = 0; index < paletteSize; index++) {
    if (conflicts[index]! < bestConflicts) {
      bestConflicts = conflicts[index]!;
      bestIndex = index;
    }
  }
  return bestIndex;
}
