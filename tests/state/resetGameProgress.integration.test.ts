import * as React from 'react';
import { act } from 'react';

import { PUZZLES } from '../../src/data';
import {
  DEFAULT_SETTINGS,
  SETTINGS_BACKUP_KEY,
  SETTINGS_KEY,
  parseSettings,
  serializeSettings,
} from '../../src/settings/settings';
import { useSettingsState, type SettingsApi } from '../../src/settings/useSettings';
import {
  CLASSIC_PROGRESS_BACKUP_KEY,
  CLASSIC_PROGRESS_KEY,
  CLASSIC_PROGRESS_VERSION,
  parseClassicProgress,
  serializeClassicProgress,
} from '../../src/storage/classicProgress';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { PERSONAL_BEST_KEY, serializePersonalBest } from '../../src/storage/personalBest';
import { createInitialProgress } from '../../src/state/progress';
import { resetGameProgress } from '../../src/state/resetGameProgress';
import {
  useClassicProgress,
  type ClassicProgressApi,
} from '../../src/state/useClassicProgress';
import { renderTree } from '../support/testRenderer';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();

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
    this.values.delete(key);
  }
}

async function flush(turns = 12): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

interface ProbeHandle {
  settings: SettingsApi | null;
  classic: ClassicProgressApi | null;
}

function Probe({
  storage,
  handle,
}: {
  readonly storage: KeyValueStorage;
  readonly handle: ProbeHandle;
}): null {
  const settings = useSettingsState(storage);
  const classic = useClassicProgress(PUZZLES, storage);
  handle.settings = settings;
  handle.classic = classic;
  return null;
}

const IDS = PUZZLES.map((puzzle) => puzzle.id);

function seededStorage(): MemoryStorage {
  return new MemoryStorage({
    [SETTINGS_KEY]: serializeSettings({
      ...DEFAULT_SETTINGS,
      hapticsEnabled: false,
      soundEnabled: false,
      classicTutorialCompleted: true,
      language: 'tr',
    }),
    [SETTINGS_BACKUP_KEY]: 'settings backup kept',
    [CLASSIC_PROGRESS_KEY]: serializeClassicProgress({
      version: CLASSIC_PROGRESS_VERSION,
      unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
      completedPuzzleIds: [IDS[0]!],
      bestStarsByPuzzleId: { [IDS[0]!]: 3 },
    }),
    [CLASSIC_PROGRESS_BACKUP_KEY]: 'corrupt progress backup',
    [PERSONAL_BEST_KEY]: serializePersonalBest({ bestScore: 900 }),
    'unrelated.key': 'kept',
  });
}

describe('resetGameProgress with the real state hooks', () => {
  it('clears every progress domain, preserves settings, and survives a remount', async () => {
    const storage = seededStorage();
    const handle: ProbeHandle = { settings: null, classic: null };
    const mounted = await renderTree(
      React.createElement(Probe, { storage, handle }),
    );

    try {
      await flush();
      expect(handle.settings?.loadStatus).toBe('ready');
      expect(handle.classic?.loadStatus).toBe('ready');
      expect(handle.classic?.progress.completedIndices).toEqual([0]);

      await act(async () => {
        await resetGameProgress({
          storage,
          resetTutorialCompletion: handle.settings!.resetTutorialCompletion,
          resetClassicProgress: handle.classic!.resetProgress,
        });
      });
      await flush();

      expect(handle.settings?.settings).toEqual({
        ...DEFAULT_SETTINGS,
        hapticsEnabled: false,
        soundEnabled: false,
        classicTutorialCompleted: false,
        language: 'tr',
      });
      expect(handle.classic?.progress).toEqual(createInitialProgress());
      expect(parseSettings(storage.values.get(SETTINGS_KEY) ?? null)).toEqual({
        ...DEFAULT_SETTINGS,
        hapticsEnabled: false,
        soundEnabled: false,
        classicTutorialCompleted: false,
        language: 'tr',
      });
      expect(parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null)).toEqual({
        version: CLASSIC_PROGRESS_VERSION,
        unlockedPuzzleIds: [IDS[0]!],
        completedPuzzleIds: [],
        bestStarsByPuzzleId: {},
      });
      expect(storage.values.has(PERSONAL_BEST_KEY)).toBe(false);
      expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
      expect(storage.values.get(SETTINGS_BACKUP_KEY)).toBe('settings backup kept');
      expect(storage.values.get('unrelated.key')).toBe('kept');
    } finally {
      mounted.unmount();
    }

    const remountedHandle: ProbeHandle = { settings: null, classic: null };
    const remounted = await renderTree(
      React.createElement(Probe, { storage, handle: remountedHandle }),
    );

    try {
      await flush();
      expect(remountedHandle.settings?.settings).toEqual({
        ...DEFAULT_SETTINGS,
        hapticsEnabled: false,
        soundEnabled: false,
        classicTutorialCompleted: false,
        language: 'tr',
      });
      expect(remountedHandle.classic?.progress).toEqual(createInitialProgress());
    } finally {
      remounted.unmount();
    }
  });
});
