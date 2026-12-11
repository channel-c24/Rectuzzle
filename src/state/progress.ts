import type { Puzzle } from '../domain/types';
import {
  CLASSIC_PROGRESS_VERSION,
  type ClassicProgressRecord,
} from '../storage/classicProgress';
import type { StarRating } from './starRating';

export interface RetainedProgressIds {
  /** Unknown-at-load unlocked IDs, preserved verbatim for the next save. */
  readonly unlockedPuzzleIds: readonly string[];
  /** Unknown-at-load completed IDs, preserved verbatim for the next save. */
  readonly completedPuzzleIds: readonly string[];
}

export interface ProgressState {
  readonly unlockedCount: number;
  readonly completedIndices: readonly number[];
  readonly bestStarsByPuzzleId: Readonly<Record<string, StarRating>>;
  readonly retainedProgressIds: RetainedProgressIds;
}

/** Payload accepted by the `hydrate` action. Mirrors the runtime progress shape. */
export type ProgressSnapshot = ProgressState;

export interface CompleteLevelAction {
  readonly type: 'completeLevel';
  readonly index: number;
  readonly totalLevels: number;
  readonly puzzleId?: string;
  readonly stars?: StarRating | null;
}

export interface HydrateAction {
  readonly type: 'hydrate';
  readonly snapshot: ProgressSnapshot;
}

export interface ResetProgressAction {
  readonly type: 'reset';
}

export type ProgressAction = CompleteLevelAction | HydrateAction | ResetProgressAction;

function emptyRetainedProgressIds(): RetainedProgressIds {
  return { unlockedPuzzleIds: [], completedPuzzleIds: [] };
}

export function createInitialProgress(): ProgressState {
  return {
    unlockedCount: 1,
    completedIndices: [],
    bestStarsByPuzzleId: {},
    retainedProgressIds: emptyRetainedProgressIds(),
  };
}

export function isLevelUnlocked(state: ProgressState, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < state.unlockedCount;
}

export function isLevelCompleted(state: ProgressState, index: number): boolean {
  return state.completedIndices.includes(index);
}

function isStarRating(value: unknown): value is StarRating {
  return value === 1 || value === 2 || value === 3;
}

function insertSorted(indices: readonly number[], index: number): readonly number[] {
  return [...indices, index].sort((a, b) => a - b);
}

function sortedUniqueIndices(indices: readonly number[]): readonly number[] {
  return Array.from(new Set(indices)).sort((a, b) => a - b);
}

function uniqueSortedIds(ids: readonly string[]): readonly string[] {
  return Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))).sort();
}

function sameNumberArray(first: readonly number[], second: readonly number[]): boolean {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

function sameStringArray(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

function mergeBestStars(
  current: Readonly<Record<string, StarRating>>,
  incoming: Readonly<Record<string, StarRating>>,
): Readonly<Record<string, StarRating>> {
  let next: Record<string, StarRating> | null = null;

  for (const [puzzleId, stars] of Object.entries(incoming)) {
    if (puzzleId.length === 0 || !isStarRating(stars)) {
      continue;
    }
    const existing = current[puzzleId];
    if (existing !== undefined && existing >= stars) {
      continue;
    }
    if (next === null) {
      next = { ...current };
    }
    next[puzzleId] = stars;
  }

  return next ?? current;
}

function acceptCompletionStars(
  current: Readonly<Record<string, StarRating>>,
  puzzleId: string | undefined,
  stars: StarRating | null | undefined,
): Readonly<Record<string, StarRating>> {
  if (puzzleId === undefined || puzzleId.length === 0 || !isStarRating(stars)) {
    return current;
  }

  const existing = current[puzzleId];
  if (existing !== undefined && existing >= stars) {
    return current;
  }

  return { ...current, [puzzleId]: stars };
}

export function progressReducer(state: ProgressState, action: ProgressAction): ProgressState {
  switch (action.type) {
    case 'completeLevel': {
      const { index, totalLevels } = action;
      if (!Number.isInteger(index) || index < 0 || index >= totalLevels) {
        return state;
      }
      if (!isLevelUnlocked(state, index)) {
        return state;
      }

      const nextUnlocked = Math.min(totalLevels, Math.max(state.unlockedCount, index + 2));
      const alreadyCompleted = isLevelCompleted(state, index);
      const bestStarsByPuzzleId = acceptCompletionStars(
        state.bestStarsByPuzzleId,
        action.puzzleId,
        action.stars,
      );
      if (
        alreadyCompleted &&
        nextUnlocked === state.unlockedCount &&
        bestStarsByPuzzleId === state.bestStarsByPuzzleId
      ) {
        return state;
      }

      return {
        ...state,
        unlockedCount: nextUnlocked,
        completedIndices: alreadyCompleted
          ? state.completedIndices
          : insertSorted(state.completedIndices, index),
        bestStarsByPuzzleId,
      };
    }

    case 'hydrate': {
      const { snapshot } = action;
      const snapshotUnlockedCount =
        Number.isInteger(snapshot.unlockedCount) && snapshot.unlockedCount >= 1
          ? snapshot.unlockedCount
          : 1;
      const unlockedCount = Math.max(state.unlockedCount, snapshotUnlockedCount);

      const mergedCompletedIndices = sortedUniqueIndices([
        ...state.completedIndices,
        ...snapshot.completedIndices,
      ]);
      const completedIndices = sameNumberArray(mergedCompletedIndices, state.completedIndices)
        ? state.completedIndices
        : mergedCompletedIndices;

      const bestStarsByPuzzleId = mergeBestStars(
        state.bestStarsByPuzzleId,
        snapshot.bestStarsByPuzzleId,
      );

      const mergedRetainedUnlocked = uniqueSortedIds([
        ...state.retainedProgressIds.unlockedPuzzleIds,
        ...(snapshot.retainedProgressIds?.unlockedPuzzleIds ?? []),
      ]);
      const retainedUnlockedIds = sameStringArray(
        mergedRetainedUnlocked,
        state.retainedProgressIds.unlockedPuzzleIds,
      )
        ? state.retainedProgressIds.unlockedPuzzleIds
        : mergedRetainedUnlocked;

      const mergedRetainedCompleted = uniqueSortedIds([
        ...state.retainedProgressIds.completedPuzzleIds,
        ...(snapshot.retainedProgressIds?.completedPuzzleIds ?? []),
      ]);
      const retainedCompletedIds = sameStringArray(
        mergedRetainedCompleted,
        state.retainedProgressIds.completedPuzzleIds,
      )
        ? state.retainedProgressIds.completedPuzzleIds
        : mergedRetainedCompleted;

      if (
        unlockedCount === state.unlockedCount &&
        completedIndices === state.completedIndices &&
        bestStarsByPuzzleId === state.bestStarsByPuzzleId &&
        retainedUnlockedIds === state.retainedProgressIds.unlockedPuzzleIds &&
        retainedCompletedIds === state.retainedProgressIds.completedPuzzleIds
      ) {
        return state;
      }

      return {
        ...state,
        unlockedCount,
        completedIndices,
        bestStarsByPuzzleId,
        retainedProgressIds: {
          unlockedPuzzleIds: retainedUnlockedIds,
          completedPuzzleIds: retainedCompletedIds,
        },
      };
    }

    case 'reset':
      return createInitialProgress();
  }
}

interface IdIndex {
  readonly indexById: ReadonlyMap<string, number>;
}

function buildIdIndex(levels: readonly Puzzle[]): IdIndex {
  const indexById = new Map<string, number>();
  levels.forEach((puzzle, index) => {
    indexById.set(puzzle.id, index);
  });
  return { indexById };
}

function partitionKnownIndices(
  ids: readonly string[],
  indexById: ReadonlyMap<string, number>,
): { readonly knownIndices: readonly number[]; readonly unknownIds: readonly string[] } {
  const knownIndices: number[] = [];
  const unknownIds: string[] = [];

  for (const id of ids) {
    if (typeof id !== 'string' || id.length === 0) {
      continue;
    }
    const index = indexById.get(id);
    if (index === undefined) {
      unknownIds.push(id);
    } else {
      knownIndices.push(index);
    }
  }

  return {
    knownIndices: sortedUniqueIndices(knownIndices),
    unknownIds: uniqueSortedIds(unknownIds),
  };
}

/**
 * Adapts the ID-based persisted record to the index-based runtime interface.
 *
 * A completed level at index `i` always unlocks its immediate successor, so
 * the reconstructed count is at least `i + 2`, capped at the catalog length.
 */
export function progressFromRecord(
  record: ClassicProgressRecord,
  levels: readonly Puzzle[],
): ProgressSnapshot {
  const { indexById } = buildIdIndex(levels);
  const unlocked = partitionKnownIndices(record.unlockedPuzzleIds, indexById);
  const completed = partitionKnownIndices(record.completedPuzzleIds, indexById);

  const maxUnlockedIndex = unlocked.knownIndices.at(-1) ?? -1;
  const maxCompletedIndex = completed.knownIndices.at(-1) ?? -1;
  const requiredForCompleted =
    maxCompletedIndex >= 0 ? Math.min(levels.length, maxCompletedIndex + 2) : 1;

  const unlockedCount = Math.min(
    levels.length,
    Math.max(1, maxUnlockedIndex + 1, requiredForCompleted),
  );

  return {
    unlockedCount,
    completedIndices: completed.knownIndices,
    bestStarsByPuzzleId: { ...record.bestStarsByPuzzleId },
    retainedProgressIds: {
      unlockedPuzzleIds: unlocked.unknownIds,
      completedPuzzleIds: completed.unknownIds,
    },
  };
}

function uniqueRecordIds(ids: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || id.length === 0 || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(id);
  }
  return result;
}

function sortedStarRecord(
  stars: Readonly<Record<string, StarRating>>,
): Readonly<Record<string, StarRating>> {
  const result: Record<string, StarRating> = {};
  for (const puzzleId of Object.keys(stars).sort()) {
    const starsForPuzzle = stars[puzzleId];
    if (isStarRating(starsForPuzzle)) {
      result[puzzleId] = starsForPuzzle;
    }
  }
  return result;
}

/**
 * Adapts the index-based runtime interface to the ID-based persisted record.
 *
 * The written unlocked prefix includes the completed level and its immediate
 * successor, capped at the catalog length, so reloading can never lock a
 * completed level's successor.
 */
export function progressToRecord(
  state: ProgressState,
  levels: readonly Puzzle[],
): ClassicProgressRecord {
  const totalLevels = levels.length;
  const completedIndices = sortedUniqueIndices(
    state.completedIndices.filter(
      (index) => Number.isInteger(index) && index >= 0 && index < totalLevels,
    ),
  );

  const maxCompletedIndex = completedIndices.at(-1) ?? -1;
  const requiredForCompleted = maxCompletedIndex >= 0 ? maxCompletedIndex + 2 : 1;
  const safeUnlockedCount =
    totalLevels === 0
      ? 0
      : Math.min(
          totalLevels,
          Math.max(1, state.unlockedCount, requiredForCompleted),
        );

  const knownUnlockedIds = levels.slice(0, safeUnlockedCount).map((puzzle) => puzzle.id);
  const knownCompletedIds = completedIndices.map((index) => levels[index]!.id);

  return {
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: uniqueRecordIds([
      ...knownUnlockedIds,
      ...state.retainedProgressIds.unlockedPuzzleIds,
    ]),
    completedPuzzleIds: uniqueRecordIds([
      ...knownCompletedIds,
      ...state.retainedProgressIds.completedPuzzleIds,
    ]),
    bestStarsByPuzzleId: sortedStarRecord(state.bestStarsByPuzzleId),
  };
}
