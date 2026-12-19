import { CLASSIC_BEST_TIMES_KEY } from '../../src/storage/classicBestTimes';
import { DAILY_STREAK_KEY } from '../../src/storage/dailyStreak';
import {
  CLASSIC_PROGRESS_BACKUP_KEY,
  CLASSIC_PROGRESS_KEY,
} from '../../src/storage/classicProgress';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { PERSONAL_BEST_KEY } from '../../src/storage/personalBest';
import { SETTINGS_BACKUP_KEY, SETTINGS_KEY } from '../../src/settings/settings';
import {
  ResetGameProgressError,
  resetGameProgress,
  type ResetGameProgressStep,
} from '../../src/state/resetGameProgress';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly removals: string[] = [];

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.removals.push(key);
    this.values.delete(key);
  }
}

function seededStorage(): MemoryStorage {
  return new MemoryStorage({
    [SETTINGS_KEY]: '{"version":1,"hapticsEnabled":false,"soundEnabled":false,"classicTutorialCompleted":true}',
    [SETTINGS_BACKUP_KEY]: 'settings backup kept',
    [CLASSIC_PROGRESS_KEY]: '{"version":1,"unlockedPuzzleIds":["4x4-001"],"completedPuzzleIds":["4x4-001"],"bestStarsByPuzzleId":{"4x4-001":3}}',
    [CLASSIC_PROGRESS_BACKUP_KEY]: 'corrupt progress backup',
    [PERSONAL_BEST_KEY]: '{"version":1,"bestScore":900}',
    'unrelated.key': 'kept',
  });
}

describe('resetGameProgress', () => {
  it('runs the approved steps in order', async () => {
    const storage = seededStorage();
    const operations: string[] = [];
    const originalRemove = storage.removeItem.bind(storage);
    storage.removeItem = async (key) => {
      operations.push(`remove:${key}`);
      await originalRemove(key);
    };

    await resetGameProgress({
      storage,
      resetTutorialCompletion: async () => {
        operations.push('tutorial');
      },
      resetClassicProgress: async () => {
        operations.push('classic-progress');
      },
    });

    expect(operations).toEqual([
      'tutorial',
      `remove:${PERSONAL_BEST_KEY}`,
      'classic-progress',
      `remove:${CLASSIC_PROGRESS_BACKUP_KEY}`,
      `remove:${CLASSIC_BEST_TIMES_KEY}`,
      `remove:${DAILY_STREAK_KEY}`,
    ]);
  });

  it('clears progress domains while preserving settings and unrelated data', async () => {
    const storage = seededStorage();
    const settingsBefore = storage.values.get(SETTINGS_KEY);
    const settingsBackupBefore = storage.values.get(SETTINGS_BACKUP_KEY);

    await resetGameProgress({
      storage,
      resetTutorialCompletion: async () => {
        storage.values.set(
          SETTINGS_KEY,
          '{"version":1,"hapticsEnabled":false,"soundEnabled":false,"classicTutorialCompleted":false}',
        );
      },
      resetClassicProgress: async () => {
        storage.values.set(
          CLASSIC_PROGRESS_KEY,
          '{"version":1,"unlockedPuzzleIds":["4x4-001"],"completedPuzzleIds":[],"bestStarsByPuzzleId":{}}',
        );
      },
    });

    expect(storage.values.has(PERSONAL_BEST_KEY)).toBe(false);
    expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
    expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toContain(
      '"completedPuzzleIds":[]',
    );
    expect(storage.values.get(SETTINGS_KEY)).not.toBe(settingsBefore);
    expect(storage.values.get(SETTINGS_BACKUP_KEY)).toBe(settingsBackupBefore);
    expect(storage.values.get('unrelated.key')).toBe('kept');
  });

  it('stops at the first failure and reports the failing step', async () => {
    const storage = seededStorage();
    const operations: string[] = [];
    storage.removeItem = async (key) => {
      operations.push(key);
      throw new Error('remove failed');
    };
    const resetClassicProgress = jest.fn(async () => undefined);

    await expect(
      resetGameProgress({
        storage,
        resetTutorialCompletion: async () => {
          operations.push('tutorial');
        },
        resetClassicProgress,
      }),
    ).rejects.toMatchObject<Partial<ResetGameProgressError>>({
      name: 'ResetGameProgressError',
      step: 'personal-best',
      originalError: expect.objectContaining({ message: 'remove failed' }),
    });

    expect(operations).toEqual(['tutorial', PERSONAL_BEST_KEY]);
    expect(resetClassicProgress).not.toHaveBeenCalled();
  });

  it('does not clear the corrupt backup when Classic progress reset fails', async () => {
    const storage = seededStorage();

    await expect(
      resetGameProgress({
        storage,
        resetTutorialCompletion: async () => undefined,
        resetClassicProgress: async () => {
          throw new Error('classic failed');
        },
      }),
    ).rejects.toMatchObject<Partial<ResetGameProgressError>>({
      step: 'classic-progress',
    });

    expect(storage.removals).toEqual([PERSONAL_BEST_KEY]);
    expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(true);
  });

  it('can retry after a partial failure and finish idempotently', async () => {
    const storage = seededStorage();
    let failClassic = true;
    const resetTutorialCompletion = jest.fn(async () => {
      storage.values.set(
        SETTINGS_KEY,
        '{"version":1,"hapticsEnabled":false,"soundEnabled":false,"classicTutorialCompleted":false}',
      );
    });
    const resetClassicProgress = jest.fn(async () => {
      if (failClassic) {
        failClassic = false;
        throw new Error('classic failed');
      }
      storage.values.set(
        CLASSIC_PROGRESS_KEY,
        '{"version":1,"unlockedPuzzleIds":["4x4-001"],"completedPuzzleIds":[],"bestStarsByPuzzleId":{}}',
      );
    });

    await expect(
      resetGameProgress({
        storage,
        resetTutorialCompletion,
        resetClassicProgress,
      }),
    ).rejects.toBeInstanceOf(ResetGameProgressError);

    expect(storage.values.has(PERSONAL_BEST_KEY)).toBe(false);
    expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(true);

    await expect(
      resetGameProgress({
        storage,
        resetTutorialCompletion,
        resetClassicProgress,
      }),
    ).resolves.toBeUndefined();

    expect(resetTutorialCompletion).toHaveBeenCalledTimes(2);
    expect(resetClassicProgress).toHaveBeenCalledTimes(2);
    expect(storage.values.has(PERSONAL_BEST_KEY)).toBe(false);
    expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
    expect(storage.values.get(SETTINGS_BACKUP_KEY)).toBe('settings backup kept');
    expect(storage.values.get('unrelated.key')).toBe('kept');
  });

  it('exposes the failing step type', () => {
    const step: ResetGameProgressStep = 'classic-backup';
    expect(step).toBe('classic-backup');
  });
});
