import { DEFAULT_PUZZLE, PUZZLES, getPuzzleById } from '../../src/data';
import { createInitialState, gameReducer } from '../../src/state/gameReducer';
import {
  createInitialProgress,
  isLevelCompleted,
  isLevelUnlocked,
  progressFromRecord,
  progressReducer,
  progressToRecord,
  type ProgressState,
} from '../../src/state/progress';
import type { StarRating } from '../../src/state/starRating';
import {
  CLASSIC_PROGRESS_VERSION,
  serializeClassicProgress,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const TOTAL = 30;
const IDS = PUZZLES.map((puzzle) => puzzle.id);

function complete(state: ProgressState, index: number, totalLevels = TOTAL): ProgressState {
  return progressReducer(state, { type: 'completeLevel', index, totalLevels });
}

function completeWithStars(
  state: ProgressState,
  index: number,
  puzzleId: string,
  stars: StarRating | null,
  totalLevels = TOTAL,
): ProgressState {
  return progressReducer(state, {
    type: 'completeLevel',
    index,
    totalLevels,
    puzzleId,
    stars,
  });
}

function progressState(overrides: Partial<ProgressState> = {}): ProgressState {
  return { ...createInitialProgress(), ...overrides };
}

function progressRecord(
  overrides: Partial<ClassicProgressRecord> = {},
): ClassicProgressRecord {
  return {
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: [],
    completedPuzzleIds: [],
    bestStarsByPuzzleId: {},
    ...overrides,
  };
}

function serializedUnlockedIds(record: ClassicProgressRecord): readonly string[] {
  const parsed = JSON.parse(serializeClassicProgress(record)) as {
    unlockedPuzzleIds: readonly string[];
  };
  return parsed.unlockedPuzzleIds;
}

describe('createInitialProgress', () => {
  it('unlocks the first level and completes none', () => {
    const state = createInitialProgress();
    expect(state.unlockedCount).toBe(1);
    expect(state.completedIndices).toEqual([]);
    expect(isLevelUnlocked(state, 0)).toBe(true);
    expect(isLevelUnlocked(state, 1)).toBe(false);
    expect(isLevelCompleted(state, 0)).toBe(false);
  });
});

describe('isLevelUnlocked', () => {
  it('rejects negative and non-integer indices', () => {
    const state = createInitialProgress();
    expect(isLevelUnlocked(state, -1)).toBe(false);
    expect(isLevelUnlocked(state, 1.5)).toBe(false);
  });

  it('locks everything at or beyond the unlock boundary', () => {
    const state = complete(createInitialProgress(), 0);
    expect(isLevelUnlocked(state, 1)).toBe(true);
    expect(isLevelUnlocked(state, 2)).toBe(false);
  });
});

describe('progressReducer completeLevel', () => {
  it('marks a completed level and unlocks the next', () => {
    const state = complete(createInitialProgress(), 0);
    expect(state.completedIndices).toEqual([0]);
    expect(state.unlockedCount).toBe(2);
  });

  it('distinguishes unlocked-but-incomplete from completed', () => {
    const state = complete(createInitialProgress(), 0);
    expect(isLevelCompleted(state, 0)).toBe(true);
    expect(isLevelUnlocked(state, 1)).toBe(true);
    expect(isLevelCompleted(state, 1)).toBe(false);
    expect(isLevelUnlocked(state, 2)).toBe(false);
  });

  it('keeps completion indices sorted and unique across sequential completions', () => {
    let state = createInitialProgress();
    state = complete(state, 0);
    state = complete(state, 1);
    state = complete(state, 2);
    expect(state.completedIndices).toEqual([0, 1, 2]);
    expect(state.unlockedCount).toBe(4);
  });

  it('ignores completion of a locked level', () => {
    const state = createInitialProgress();
    expect(complete(state, 5)).toBe(state);
    expect(state.completedIndices).toEqual([]);
    expect(state.unlockedCount).toBe(1);
  });

  it('ignores negative, non-integer, and out-of-range indices', () => {
    const state = createInitialProgress();
    expect(complete(state, -1)).toBe(state);
    expect(complete(state, 1.5)).toBe(state);
    expect(complete(state, TOTAL)).toBe(state);
    expect(complete(state, TOTAL + 10)).toBe(state);
  });

  it('is idempotent when re-completing an already completed level', () => {
    const once = complete(createInitialProgress(), 0);
    const twice = complete(once, 0);
    expect(twice).toBe(once);
    expect(twice.completedIndices).toEqual([0]);
    expect(twice.unlockedCount).toBe(2);
  });

  it('never decreases unlock or completion progress', () => {
    let state = createInitialProgress();
    const actions: readonly number[] = [0, 0, 1, 5, -1, 2, 7, 2, 3];
    let previousUnlocked = state.unlockedCount;
    let previousCompleted = state.completedIndices.length;
    for (const index of actions) {
      state = complete(state, index);
      expect(state.unlockedCount).toBeGreaterThanOrEqual(previousUnlocked);
      expect(state.completedIndices.length).toBeGreaterThanOrEqual(previousCompleted);
      previousUnlocked = state.unlockedCount;
      previousCompleted = state.completedIndices.length;
    }
    expect(state.completedIndices).toEqual([0, 1, 2, 3]);
  });

  it('does not create a level 31 when completing the last level', () => {
    let state = createInitialProgress();
    for (let index = 0; index < TOTAL; index++) {
      state = complete(state, index);
    }
    expect(state.unlockedCount).toBe(TOTAL);
    expect(state.completedIndices).toEqual(Array.from({ length: TOTAL }, (_, index) => index));
    expect(isLevelUnlocked(state, TOTAL)).toBe(false);
    expect(isLevelCompleted(state, TOTAL - 1)).toBe(true);
  });
});

describe('progress independence from gameplay', () => {
  it('is unaffected by restarting a level', () => {
    const progress = complete(complete(createInitialProgress(), 0), 1);
    let game = createInitialState(DEFAULT_PUZZLE);
    game = gameReducer(game, { type: 'restart' });

    expect(game.placed).toEqual([]);
    expect(progress.completedIndices).toEqual([0, 1]);
    expect(progress.unlockedCount).toBe(3);
  });
});

describe('catalog level mapping', () => {
  it('orders levels across the four size tiers', () => {
    expect(PUZZLES).toHaveLength(30);
    expect(PUZZLES[0]!.id).toBe('4x4-001');
    expect(PUZZLES[6]!.id).toBe('5x5-007');
    expect(PUZZLES[29]!.id).toBe('7x7-030');
    expect(getPuzzleById('5x5-007')).toBe(PUZZLES[6]);
  });
});

describe('progress stars', () => {
  it('stores the best stars for accepted completions', () => {
    const state = completeWithStars(createInitialProgress(), 0, IDS[0]!, 3);
    expect(state.bestStarsByPuzzleId).toEqual({ [IDS[0]!]: 3 });
    expect(state.completedIndices).toEqual([0]);
  });

  it('merges stars max-only across replays', () => {
    let state = completeWithStars(createInitialProgress(), 0, IDS[0]!, 2);
    state = completeWithStars(state, 0, IDS[0]!, 1);
    expect(state.bestStarsByPuzzleId[IDS[0]!]).toBe(2);

    state = completeWithStars(state, 0, IDS[0]!, 3);
    expect(state.bestStarsByPuzzleId[IDS[0]!]).toBe(3);
  });

  it('ignores null, zero, out-of-range, and non-integer stars', () => {
    const invalid: readonly (StarRating | null)[] = [
      null,
      0 as unknown as StarRating,
      4 as unknown as StarRating,
      1.5 as unknown as StarRating,
      -1 as unknown as StarRating,
      '3' as unknown as StarRating,
    ];
    for (const stars of invalid) {
      const state = completeWithStars(createInitialProgress(), 0, IDS[0]!, stars);
      expect(state.bestStarsByPuzzleId).toEqual({});
    }
  });

  it('preserves stars on actions without a rating', () => {
    const withStars = completeWithStars(createInitialProgress(), 0, IDS[0]!, 2);
    const replay = progressReducer(withStars, {
      type: 'completeLevel',
      index: 0,
      totalLevels: TOTAL,
    });
    expect(replay.bestStarsByPuzzleId).toEqual({ [IDS[0]!]: 2 });
  });

  it('does not record stars for a locked level', () => {
    const state = completeWithStars(createInitialProgress(), 5, IDS[5]!, 3);
    expect(state.bestStarsByPuzzleId).toEqual({});
    expect(state.completedIndices).toEqual([]);
  });
});

describe('progress hydrate', () => {
  it('monotonically merges progress made while loading', () => {
    const runtime = completeWithStars(createInitialProgress(), 0, IDS[0]!, 2);
    const hydrated = progressReducer(runtime, {
      type: 'hydrate',
      snapshot: progressState({
        unlockedCount: 4,
        completedIndices: [2],
        bestStarsByPuzzleId: { [IDS[2]!]: 3 },
      }),
    });

    expect(hydrated.unlockedCount).toBe(4);
    expect(hydrated.completedIndices).toEqual([0, 2]);
    expect(hydrated.bestStarsByPuzzleId).toEqual({
      [IDS[0]!]: 2,
      [IDS[2]!]: 3,
    });
  });

  it('merges retained unknown IDs and keeps stars max-only', () => {
    const runtime: ProgressState = progressState({
      bestStarsByPuzzleId: { [IDS[0]!]: 2, 'legacy-a': 3 },
      retainedProgressIds: {
        unlockedPuzzleIds: ['legacy-b'],
        completedPuzzleIds: ['legacy-c'],
      },
    });
    const hydrated = progressReducer(runtime, {
      type: 'hydrate',
      snapshot: progressState({
        bestStarsByPuzzleId: { [IDS[0]!]: 1, 'legacy-a': 2, 'legacy-d': 1 },
        retainedProgressIds: {
          unlockedPuzzleIds: ['legacy-b', 'legacy-e'],
          completedPuzzleIds: ['legacy-c', 'legacy-f'],
        },
      }),
    });

    expect(hydrated.bestStarsByPuzzleId).toEqual({
      [IDS[0]!]: 2,
      'legacy-a': 3,
      'legacy-d': 1,
    });
    expect(hydrated.retainedProgressIds.unlockedPuzzleIds).toEqual([
      'legacy-b',
      'legacy-e',
    ]);
    expect(hydrated.retainedProgressIds.completedPuzzleIds).toEqual([
      'legacy-c',
      'legacy-f',
    ]);
  });

  it('preserves identity when hydration adds nothing', () => {
    const state = completeWithStars(createInitialProgress(), 0, IDS[0]!, 2);
    expect(progressReducer(state, { type: 'hydrate', snapshot: state })).toBe(state);
  });
});

describe('progress reset', () => {
  it('returns canonical initial progress and clears every earned field', () => {
    const state = progressState({
      unlockedCount: 12,
      completedIndices: [0, 1, 2, 5],
      bestStarsByPuzzleId: { [IDS[0]!]: 3, 'legacy-stars': 2 },
      retainedProgressIds: {
        unlockedPuzzleIds: ['legacy-unlocked'],
        completedPuzzleIds: ['legacy-completed'],
      },
    });

    const reset = progressReducer(state, { type: 'reset' });

    expect(reset).toEqual(createInitialProgress());
    expect(reset.unlockedCount).toBe(1);
    expect(reset.completedIndices).toEqual([]);
    expect(reset.bestStarsByPuzzleId).toEqual({});
    expect(reset.retainedProgressIds).toEqual({
      unlockedPuzzleIds: [],
      completedPuzzleIds: [],
    });
  });
});

describe('progressFromRecord unlock reconstruction', () => {
  it('unlocks the successor of a completed first level', () => {
    const snapshot = progressFromRecord(
      progressRecord({ completedPuzzleIds: [IDS[0]!] }),
      PUZZLES,
    );
    expect(snapshot.unlockedCount).toBe(2);
    expect(snapshot.completedIndices).toEqual([0]);
  });

  it('unlocks the successor of a completed middle level', () => {
    const snapshot = progressFromRecord(
      progressRecord({ completedPuzzleIds: [IDS[14]!] }),
      PUZZLES,
    );
    expect(snapshot.unlockedCount).toBe(16);
    expect(snapshot.completedIndices).toEqual([14]);
  });

  it('caps reconstruction at the catalog length for the final level', () => {
    const snapshot = progressFromRecord(
      progressRecord({ completedPuzzleIds: [IDS[29]!] }),
      PUZZLES,
    );
    expect(snapshot.unlockedCount).toBe(30);
    expect(snapshot.completedIndices).toEqual([29]);
  });

  it('repairs inconsistent unlock/completion data', () => {
    const snapshot = progressFromRecord(
      progressRecord({
        unlockedPuzzleIds: [IDS[0]!],
        completedPuzzleIds: [IDS[5]!],
      }),
      PUZZLES,
    );
    expect(snapshot.unlockedCount).toBe(7);
    expect(isLevelUnlocked(snapshot, 6)).toBe(true);
  });

  it('honours an explicit larger unlock set', () => {
    const snapshot = progressFromRecord(
      progressRecord({ unlockedPuzzleIds: [IDS[9]!] }),
      PUZZLES,
    );
    expect(snapshot.unlockedCount).toBe(10);
    expect(snapshot.completedIndices).toEqual([]);
  });

  it('keeps the fresh-start minimum and never downgrades a larger unlock set', () => {
    expect(progressFromRecord(progressRecord(), PUZZLES).unlockedCount).toBe(1);

    const snapshot = progressFromRecord(
      progressRecord({
        unlockedPuzzleIds: [IDS[2]!],
        completedPuzzleIds: [IDS[0]!],
      }),
      PUZZLES,
    );
    expect(snapshot.unlockedCount).toBe(3);
  });

  it('caps a single-level catalog at one unlocked level', () => {
    const snapshot = progressFromRecord(
      progressRecord({ completedPuzzleIds: [IDS[0]!] }),
      [PUZZLES[0]!],
    );
    expect(snapshot.unlockedCount).toBe(1);
  });

  it('retains unknown IDs without inferring progress from them', () => {
    const snapshot = progressFromRecord(
      progressRecord({
        unlockedPuzzleIds: ['legacy-unlocked', IDS[0]!],
        completedPuzzleIds: ['legacy-completed'],
        bestStarsByPuzzleId: { 'legacy-stars': 2 },
      }),
      PUZZLES,
    );

    expect(snapshot.unlockedCount).toBe(1);
    expect(snapshot.completedIndices).toEqual([]);
    expect(snapshot.bestStarsByPuzzleId).toEqual({ 'legacy-stars': 2 });
    expect(snapshot.retainedProgressIds).toEqual({
      unlockedPuzzleIds: ['legacy-unlocked'],
      completedPuzzleIds: ['legacy-completed'],
    });
  });
});

describe('progressToRecord successor-unlock invariant', () => {
  it('T1 persists a completed first level and its successor', () => {
    const record = progressToRecord(
      progressState({ completedIndices: [0], unlockedCount: 1 }),
      PUZZLES,
    );

    expect(record.unlockedPuzzleIds).toEqual([IDS[0]!, IDS[1]!]);
    expect(serializedUnlockedIds(record)).toEqual([IDS[0]!, IDS[1]!]);
    expect(progressFromRecord(record, PUZZLES).unlockedCount).toBe(2);
  });

  it('T2 persists indices 0 through 6 for a completed level 5', () => {
    const record = progressToRecord(
      progressState({ completedIndices: [5], unlockedCount: 1 }),
      PUZZLES,
    );

    expect(record.unlockedPuzzleIds).toEqual(IDS.slice(0, 7));
    expect(record.unlockedPuzzleIds).toHaveLength(7);
  });

  it('T3 caps the final level at the catalog length without a phantom successor', () => {
    const record = progressToRecord(
      progressState({ completedIndices: [29], unlockedCount: 1 }),
      PUZZLES,
    );

    expect(record.unlockedPuzzleIds).toEqual(IDS.slice(0, 30));
    expect(record.unlockedPuzzleIds).toHaveLength(30);
    expect(record.unlockedPuzzleIds).not.toContain(IDS[30]);
    expect(serializedUnlockedIds(record)).toHaveLength(30);
    expect(progressFromRecord(record, PUZZLES).unlockedCount).toBe(30);
  });

  it('T4 preserves the existing valid unlocked prefix without completions', () => {
    expect(
      progressToRecord(progressState({ completedIndices: [], unlockedCount: 1 }), PUZZLES)
        .unlockedPuzzleIds,
    ).toEqual([IDS[0]!]);
    expect(
      progressToRecord(progressState({ completedIndices: [], unlockedCount: 5 }), PUZZLES)
        .unlockedPuzzleIds,
    ).toEqual(IDS.slice(0, 5));
  });

  it('T4b clamps a zero unlocked count to the minimum unlock', () => {
    expect(
      progressToRecord(progressState({ completedIndices: [], unlockedCount: 0 }), PUZZLES)
        .unlockedPuzzleIds,
    ).toEqual([IDS[0]!]);
  });

  it('T5 ignores out-of-range and non-integer completed indices', () => {
    const record = progressToRecord(
      progressState({
        completedIndices: [30, -1, 1.5, Number.NaN],
        unlockedCount: 1,
      }),
      PUZZLES,
    );

    expect(record.unlockedPuzzleIds).toEqual([IDS[0]!]);
    expect(record.completedPuzzleIds).toEqual([]);
  });

  it('T5b uses only the valid completed index when mixed with out-of-range data', () => {
    const record = progressToRecord(
      progressState({ completedIndices: [0, 42], unlockedCount: 1 }),
      PUZZLES,
    );

    expect(record.unlockedPuzzleIds).toEqual(IDS.slice(0, 2));
    expect(record.completedPuzzleIds).toEqual([IDS[0]!]);
  });

  it('T6 returns empty ID lists for an empty catalog', () => {
    const record = progressToRecord(
      progressState({ completedIndices: [0], unlockedCount: 1 }),
      [],
    );

    expect(record.unlockedPuzzleIds).toEqual([]);
    expect(record.completedPuzzleIds).toEqual([]);
    expect(JSON.parse(serializeClassicProgress(record))).toMatchObject({
      unlockedPuzzleIds: [],
      completedPuzzleIds: [],
    });
  });

  it('T6b preserves retained unknown IDs with an empty catalog', () => {
    const record = progressToRecord(
      progressState({
        retainedProgressIds: {
          unlockedPuzzleIds: ['ext-1'],
          completedPuzzleIds: [],
        },
      }),
      [],
    );

    expect(record.unlockedPuzzleIds).toEqual(['ext-1']);
  });

  it('T7 round-trips to a stable serialized unlocked set', () => {
    const first = progressToRecord(
      progressState({
        completedIndices: [0, 5, 29],
        unlockedCount: 30,
        bestStarsByPuzzleId: { [IDS[0]!]: 3, 'legacy-stars': 1 },
        retainedProgressIds: {
          unlockedPuzzleIds: ['legacy-unlocked'],
          completedPuzzleIds: ['legacy-completed'],
        },
      }),
      PUZZLES,
    );
    const second = progressToRecord(progressFromRecord(first, PUZZLES), PUZZLES);

    expect(second).toEqual(first);
    expect(serializedUnlockedIds(second)).toEqual(serializedUnlockedIds(first));
  });

  it('keeps every completed known ID inside the written unlocked prefix', () => {
    const record = progressToRecord(
      progressState({ completedIndices: [0, 3, 12], unlockedCount: 1 }),
      PUZZLES,
    );

    for (const completedId of record.completedPuzzleIds) {
      expect(record.unlockedPuzzleIds).toContain(completedId);
    }
  });
});

describe('unknown-ID retention round trips', () => {
  it('preserves unknown IDs in all three collections through runtime and save', () => {
    const loaded = progressRecord({
      unlockedPuzzleIds: [IDS[0]!, 'legacy-unlocked'],
      completedPuzzleIds: [IDS[0]!, 'legacy-completed'],
      bestStarsByPuzzleId: { [IDS[0]!]: 2, 'legacy-stars': 3 },
    });

    const snapshot = progressFromRecord(loaded, PUZZLES);
    const saved = progressToRecord(snapshot, PUZZLES);

    expect(saved.unlockedPuzzleIds).toEqual(
      expect.arrayContaining([IDS[0]!, 'legacy-unlocked']),
    );
    expect(saved.completedPuzzleIds).toEqual(
      expect.arrayContaining([IDS[0]!, 'legacy-completed']),
    );
    expect(saved.bestStarsByPuzzleId['legacy-stars']).toBe(3);

    const parsed = JSON.parse(serializeClassicProgress(saved)) as ClassicProgressRecord;
    expect(parsed.unlockedPuzzleIds).toEqual(
      expect.arrayContaining([IDS[0]!, 'legacy-unlocked']),
    );
    expect(parsed.completedPuzzleIds).toEqual(
      expect.arrayContaining([IDS[0]!, 'legacy-completed']),
    );
    expect(parsed.bestStarsByPuzzleId['legacy-stars']).toBe(3);
  });

  it('does not promote unknown completed IDs into unlocked IDs', () => {
    const snapshot = progressFromRecord(
      progressRecord({ completedPuzzleIds: ['legacy-completed'] }),
      PUZZLES,
    );
    const saved = progressToRecord(snapshot, PUZZLES);

    expect(saved.completedPuzzleIds).toEqual(['legacy-completed']);
    expect(saved.unlockedPuzzleIds).not.toContain('legacy-completed');
  });
});
