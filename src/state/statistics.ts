import type { PuzzleCatalog } from '../domain/types';
import type { ClassicBestTimes } from '../storage/classicBestTimes';
import type { ProgressState } from './progress';

export interface BoardSizeBestTime {
  /** Board edge length for square boards (5 for 5×5). */
  readonly width: number;
  readonly height: number;
  /** Fastest time on any level of this size, or null when none is recorded. */
  readonly bestMs: number | null;
  /** 1-based level number of that fastest time. */
  readonly levelNumber: number | null;
}

export interface GameStatistics {
  readonly solvedCount: number;
  readonly levelCount: number;
  readonly totalStars: number;
  readonly maxStars: number;
  readonly threeStarCount: number;
  readonly bestTimesBySize: readonly BoardSizeBestTime[];
}

export const MAX_STARS_PER_LEVEL = 3;

/**
 * Puts the Statistics screen numbers together from saved data only. Board
 * sizes appear in catalog order, one row per size, even before any time is
 * recorded, so the player sees what can still be filled in.
 */
export function buildGameStatistics(
  puzzles: PuzzleCatalog,
  progress: Pick<ProgressState, 'completedIndices' | 'bestStarsByPuzzleId'>,
  bestTimes: ClassicBestTimes,
): GameStatistics {
  const solved = new Set(
    progress.completedIndices.filter((index) => index >= 0 && index < puzzles.length),
  );

  let totalStars = 0;
  let threeStarCount = 0;
  const sizes = new Map<string, { width: number; height: number; bestMs: number | null; levelNumber: number | null }>();

  puzzles.forEach((puzzle, index) => {
    const stars = progress.bestStarsByPuzzleId[puzzle.id];
    if (stars !== undefined) {
      totalStars += stars;
      if (stars === MAX_STARS_PER_LEVEL) {
        threeStarCount += 1;
      }
    }

    const key = `${puzzle.width}x${puzzle.height}`;
    let entry = sizes.get(key);
    if (entry === undefined) {
      entry = { width: puzzle.width, height: puzzle.height, bestMs: null, levelNumber: null };
      sizes.set(key, entry);
    }
    const ms = bestTimes[puzzle.id];
    if (ms !== undefined && (entry.bestMs === null || ms < entry.bestMs)) {
      entry.bestMs = ms;
      entry.levelNumber = index + 1;
    }
  });

  return {
    solvedCount: solved.size,
    levelCount: puzzles.length,
    totalStars,
    maxStars: puzzles.length * MAX_STARS_PER_LEVEL,
    threeStarCount,
    bestTimesBySize: [...sizes.values()],
  };
}

/** "0:42", "12:05" or "1:02:10". Any recorded time shows at least 0:01. */
export function formatSolveTime(ms: number): string {
  const totalSeconds = Math.max(1, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = seconds.toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${ss}`;
  }
  return `${minutes}:${ss}`;
}
