import * as React from 'react';
import { act } from 'react';

import {
  DEFAULT_SETTINGS,
  SETTINGS_BACKUP_KEY,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  parseSettings,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import {
  useSettingsState,
  type SettingsApi,
  type SettingsLoadStatus,
} from '../../src/settings/useSettings';
import {
  CLASSIC_PROGRESS_KEY,
  serializeClassicProgress,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { renderTree } from '../support/testRenderer';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function record(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
  return {
    version: SETTINGS_VERSION,
    hapticsEnabled: true,
    soundEnabled: true,
    classicTutorialCompleted: false,
    language: null,
    theme: 'dark',
    seenModeIntros: { classic: false, endless: false },
    ...overrides,
  };
}

function classicProgressRaw(): string {
  const progress: ClassicProgressRecord = {
    version: 1,
    unlockedPuzzleIds: ['4x4-001'],
    completedPuzzleIds: [],
    bestStarsByPuzzleId: {},
  };
  return serializeClassicProgress(progress);
}

function classicProgressWithCompleted(): string {
  const progress: ClassicProgressRecord = {
    version: 1,
    unlockedPuzzleIds: ['4x4-001', '4x4-002'],
    completedPuzzleIds: ['4x4-001'],
    bestStarsByPuzzleId: { '4x4-001': 3 },
  };
  return serializeClassicProgress(progress);
}

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly writes: { key: string; value: string }[] = [];

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.writes.push({ key, value });
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

function createProbe(storage: KeyValueStorage) {
  let api: SettingsApi | null = null;

  function Probe() {
    api = useSettingsState(storage);
    return null;
  }

  return {
    Probe,
    get api(): SettingsApi {
      if (api === null) {
        throw new Error('The settings hook has not rendered yet.');
      }
      return api;
    },
  };
}

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

function expectStatus(
  probe: ReturnType<typeof createProbe>,
  status: SettingsLoadStatus,
): void {
  expect(probe.api.loadStatus).toBe(status);
}

function lastSavedSettings(storage: MemoryStorage): SettingsRecord {
  const raw = storage.values.get(SETTINGS_KEY);
  if (raw === undefined) {
    throw new Error('Expected a saved settings record.');
  }
  const parsed = parseSettings(raw);
  if (parsed === null) {
    throw new Error('Expected the saved settings record to be valid.');
  }
  return parsed;
}

describe('useSettingsState hydration', () => {
  it('persists the inferred eligible decision for a new player', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.settings).toEqual(DEFAULT_SETTINGS);
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(storage.writes).toEqual([
        { key: SETTINGS_KEY, value: serializeSettings(DEFAULT_SETTINGS) },
      ]);
      expect(lastSavedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('marks a returning player tutorial as completed without touching Classic progress', async () => {
    const classicRaw = classicProgressRaw();
    const storage = new MemoryStorage({ [CLASSIC_PROGRESS_KEY]: classicRaw });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.settings.classicTutorialCompleted).toBe(true);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(storage.writes).toEqual([
        {
          key: SETTINGS_KEY,
          value: serializeSettings(record({ classicTutorialCompleted: true })),
        },
      ]);
      expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toBe(classicRaw);
    } finally {
      mounted.unmount();
    }
  });

  it('treats a returning player with completed puzzle IDs as ineligible', async () => {
    const classicRaw = classicProgressWithCompleted();
    const storage = new MemoryStorage({ [CLASSIC_PROGRESS_KEY]: classicRaw });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.settings.classicTutorialCompleted).toBe(true);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(storage.writes).toHaveLength(1);
      expect(lastSavedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toBe(classicRaw);
    } finally {
      mounted.unmount();
    }
  });

  it('hydrates a stored record without a redundant startup write', async () => {
    const stored = record({
      hapticsEnabled: false,
      soundEnabled: false,
      classicTutorialCompleted: true,
    });
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(stored),
      [CLASSIC_PROGRESS_KEY]: classicProgressRaw(),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.settings).toEqual(stored);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(storage.writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps a stored eligible record eligible without a startup write', async () => {
    const stored = record({ classicTutorialCompleted: false });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(stored) });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(probe.api.settings).toEqual(stored);
      expect(storage.writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('accepts a pre-fix v1 settings record unchanged', async () => {
    const raw = JSON.stringify({
      version: 1,
      hapticsEnabled: false,
      soundEnabled: true,
      classicTutorialCompleted: false,
    });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: raw });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.settings).toEqual(
        record({ hapticsEnabled: false, classicTutorialCompleted: false }),
      );
      expect(probe.api.settings.language).toBeNull();
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(storage.values.get(SETTINGS_KEY)).toBe(raw);
      expect(storage.writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the persisted decision across a relaunch after Classic progress exists', async () => {
    const storage = new MemoryStorage();
    const first = createProbe(storage);
    const firstMount = await renderTree(React.createElement(first.Probe));

    try {
      await flush();
      expect(first.api.tutorialEligibility).toBe('eligible');
      expect(storage.writes).toHaveLength(1);
    } finally {
      firstMount.unmount();
    }

    // Simulate the initial Classic progress record that the app persists on
    // first launch. Before the fix, this alone made the next launch look like a
    // returning player.
    storage.values.set(CLASSIC_PROGRESS_KEY, classicProgressRaw());

    const second = createProbe(storage);
    const secondMount = await renderTree(React.createElement(second.Probe));

    try {
      await flush();
      expectStatus(second, 'ready');
      expect(second.api.tutorialEligibility).toBe('eligible');
      expect(second.api.settings.classicTutorialCompleted).toBe(false);
      expect(storage.writes).toHaveLength(1);
    } finally {
      secondMount.unmount();
    }
  });

  it('does not report ready until the initial decision is persisted', async () => {
    const initialWrite = deferred<void>();
    const writes: { key: string; value: string }[] = [];
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async (key, value) => {
        writes.push({ key, value });
        await initialWrite.promise;
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(2);
      expectStatus(probe, 'loading');
      expect(probe.api.tutorialEligibility).toBe('unresolved');
      expect(writes).toEqual([
        { key: SETTINGS_KEY, value: serializeSettings(DEFAULT_SETTINGS) },
      ]);

      initialWrite.resolve(undefined);
      await flush();

      expectStatus(probe, 'ready');
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(probe.api.settings).toEqual(DEFAULT_SETTINGS);
    } finally {
      mounted.unmount();
      initialWrite.reject(new Error('test cleanup'));
    }
  });

  it('writes the initial decision exactly once', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(30);
      expectStatus(probe, 'ready');
      expect(storage.writes).toEqual([
        { key: SETTINGS_KEY, value: serializeSettings(DEFAULT_SETTINGS) },
      ]);
    } finally {
      mounted.unmount();
    }
  });

  it('stays loading and writes nothing before the initial read resolves', async () => {
    const settingsRead = deferred<string | null>();
    const writes: { key: string; value: string }[] = [];
    const storage: KeyValueStorage = {
      getItem: async (key) => {
        if (key === SETTINGS_KEY) {
          return settingsRead.promise;
        }
        return null;
      },
      setItem: async (key, value) => {
        writes.push({ key, value });
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(2);
      expectStatus(probe, 'loading');
      expect(probe.api.tutorialEligibility).toBe('unresolved');
      expect(writes).toHaveLength(0);

      settingsRead.resolve(null);
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(writes).toEqual([
        { key: SETTINGS_KEY, value: serializeSettings(DEFAULT_SETTINGS) },
      ]);
    } finally {
      mounted.unmount();
      settingsRead.reject(new Error('test cleanup'));
    }
  });
});

describe('useSettingsState persistence', () => {
  it('persists haptics and sound independently', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();

      probe.api.setHapticsEnabled(false);
      await flush();
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.settings.soundEnabled).toBe(true);
      expect(lastSavedSettings(storage).hapticsEnabled).toBe(false);
      expect(lastSavedSettings(storage).soundEnabled).toBe(true);

      probe.api.setSoundEnabled(false);
      await flush();
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(lastSavedSettings(storage)).toEqual(
        record({ hapticsEnabled: false, soundEnabled: false }),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('keeps settings across a remount', async () => {
    const storage = new MemoryStorage();
    const first = createProbe(storage);
    const firstMount = await renderTree(React.createElement(first.Probe));

    try {
      await flush();
      first.api.setHapticsEnabled(false);
      first.api.setSoundEnabled(false);
      await flush();
    } finally {
      firstMount.unmount();
    }

    const second = createProbe(storage);
    const secondMount = await renderTree(React.createElement(second.Probe));

    try {
      await flush();
      expect(second.api.settings.hapticsEnabled).toBe(false);
      expect(second.api.settings.soundEnabled).toBe(false);
    } finally {
      secondMount.unmount();
    }
  });

  it('resets the Classic tutorial flag and persists it', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(
        record({
          classicTutorialCompleted: true,
          seenModeIntros: { classic: true, endless: true },
        }),
      ),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(probe.api.settings.classicTutorialCompleted).toBe(true);

      probe.api.resetClassicTutorial();
      await flush();

      expect(probe.api.settings.classicTutorialCompleted).toBe(false);
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(lastSavedSettings(storage).classicTutorialCompleted).toBe(false);
      expect(lastSavedSettings(storage).seenModeIntros).toEqual({
        classic: false,
        endless: false,
      });
    } finally {
      mounted.unmount();
    }
  });

  it('resetTutorialCompletion persists false while preserving other settings', async () => {
    const stored = record({
      classicTutorialCompleted: true,
      hapticsEnabled: false,
      soundEnabled: false,
    });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(stored) });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(probe.api.settings).toEqual(stored);

      await act(async () => {
        await probe.api.resetTutorialCompletion();
      });
      await flush();

      expect(probe.api.settings).toEqual(
        record({ classicTutorialCompleted: false, hapticsEnabled: false, soundEnabled: false }),
      );
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(lastSavedSettings(storage)).toEqual(
        record({ classicTutorialCompleted: false, hapticsEnabled: false, soundEnabled: false }),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('does not write a reset when the tutorial is already incomplete', async () => {
    const stored = record({ classicTutorialCompleted: false, hapticsEnabled: false });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(stored) });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(storage.writes).toHaveLength(0);

      await act(async () => {
        await probe.api.resetTutorialCompletion();
      });
      await flush();

      expect(storage.writes).toHaveLength(0);
      expect(probe.api.settings).toEqual(stored);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the tutorial completed when the reset write fails', async () => {
    const stored = record({ classicTutorialCompleted: true, hapticsEnabled: false });
    const storage: KeyValueStorage = {
      getItem: async (key) => (key === SETTINGS_KEY ? serializeSettings(stored) : null),
      setItem: async () => {
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(probe.api.settings.classicTutorialCompleted).toBe(true);

      await act(async () => {
        await expect(probe.api.resetTutorialCompletion()).rejects.toThrow('write failed');
      });
      await flush();

      expect(probe.api.settings).toEqual(stored);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(probe.api.saveStatus).toBe('error');
    } finally {
      mounted.unmount();
    }
  });

  it('does not let a stale settings render overwrite the reset write', async () => {
    const gate = deferred<void>();
    const values = new Map<string, string>([
      [SETTINGS_KEY, serializeSettings(record({ classicTutorialCompleted: true }))],
    ]);
    const writes: { key: string; value: string }[] = [];
    let firstWrite = true;
    const storage: KeyValueStorage = {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => {
        if (key === SETTINGS_KEY && firstWrite) {
          firstWrite = false;
          await gate.promise;
        }
        writes.push({ key, value });
        values.set(key, value);
      },
      removeItem: async (key) => {
        values.delete(key);
      },
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      let resetPromise!: Promise<void>;

      await act(async () => {
        probe.api.setHapticsEnabled(false);
        resetPromise = probe.api.resetTutorialCompletion();
        await Promise.resolve();
      });

      gate.resolve();
      await act(async () => {
        await resetPromise;
      });
      await flush();

      expect(parseSettings(values.get(SETTINGS_KEY) ?? null)).toEqual(
        record({ hapticsEnabled: false, classicTutorialCompleted: false }),
      );
      expect(writes).toHaveLength(1);
      expect(probe.api.settings).toEqual(
        record({ hapticsEnabled: false, classicTutorialCompleted: false }),
      );
    } finally {
      mounted.unmount();
      gate.reject(new Error('test cleanup'));
    }
  });

  it('completes the Classic tutorial flag and persists it without touching progress', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(record({ classicTutorialCompleted: false })),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(probe.api.tutorialEligibility).toBe('eligible');

      probe.api.completeClassicTutorial();
      await flush();

      expect(probe.api.settings.classicTutorialCompleted).toBe(true);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(lastSavedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(storage.writes.some((write) => write.key === CLASSIC_PROGRESS_KEY)).toBe(false);
      expect(storage.values.has(CLASSIC_PROGRESS_KEY)).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('reports a failed completion save without changing the session value or progress', async () => {
    let failWrites = true;
    const classicRaw = classicProgressRaw();
    const storage: KeyValueStorage = {
      getItem: async (key) => {
        if (key === SETTINGS_KEY) {
          return serializeSettings(record({ classicTutorialCompleted: false }));
        }
        return key === CLASSIC_PROGRESS_KEY ? classicRaw : null;
      },
      setItem: async () => {
        if (failWrites) {
          throw new Error('write failed');
        }
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      probe.api.completeClassicTutorial();
      await flush();

      expect(probe.api.settings.classicTutorialCompleted).toBe(true);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(probe.api.saveStatus).toBe('error');
      expect(probe.api.loadStatus).toBe('ready');

      failWrites = false;
      probe.api.setHapticsEnabled(false);
      await flush();
      expect(probe.api.saveStatus).toBe('idle');
      expect(probe.api.settings.hapticsEnabled).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('preserves a toggle made while hydration is still in flight', async () => {
    const settingsRead = deferred<string | null>();
    const storage = new MemoryStorage();
    const originalGetItem = storage.getItem.bind(storage);
    storage.getItem = async (key) => {
      if (key === SETTINGS_KEY) {
        return settingsRead.promise;
      }
      return originalGetItem(key);
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(2);
      probe.api.setHapticsEnabled(false);
      await flush(2);

      settingsRead.resolve(
        serializeSettings(record({ soundEnabled: false, classicTutorialCompleted: false })),
      );
      await flush();

      expect(probe.api.loadStatus).toBe('ready');
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(lastSavedSettings(storage).hapticsEnabled).toBe(false);
    } finally {
      mounted.unmount();
      settingsRead.reject(new Error('test cleanup'));
    }
  });

  it('hydrates a stored language preference without a startup write', async () => {
    const stored = record({ language: 'tr' });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(stored) });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.settings.language).toBe('tr');
      expect(storage.writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('persists a manual language selection', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');

      probe.api.setLanguage('tr');
      await flush();

      expect(probe.api.settings.language).toBe('tr');
      expect(lastSavedSettings(storage).language).toBe('tr');
    } finally {
      mounted.unmount();
    }
  });

  it('clears the manual language preference so the device language applies again', async () => {
    const stored = record({ language: 'en' });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(stored) });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');

      probe.api.setLanguage(null);
      await flush();

      expect(probe.api.settings.language).toBeNull();
      expect(lastSavedSettings(storage).language).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('preserves a language selected while hydration is still in flight', async () => {
    const settingsRead = deferred<string | null>();
    const storage = new MemoryStorage();
    const originalGetItem = storage.getItem.bind(storage);
    storage.getItem = async (key) => {
      if (key === SETTINGS_KEY) {
        return settingsRead.promise;
      }
      return originalGetItem(key);
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(2);
      probe.api.setLanguage('en');
      await flush(2);

      settingsRead.resolve(serializeSettings(record({ language: 'tr' })));
      await flush();

      expect(probe.api.loadStatus).toBe('ready');
      expect(probe.api.settings.language).toBe('en');
      expect(lastSavedSettings(storage).language).toBe('en');
    } finally {
      mounted.unmount();
      settingsRead.reject(new Error('test cleanup'));
    }
  });

  it('preserves two same-tick changes made before hydration resolves', async () => {
    const settingsRead = deferred<string | null>();
    const storage = new MemoryStorage();
    const originalGetItem = storage.getItem.bind(storage);
    storage.getItem = async (key) => {
      if (key === SETTINGS_KEY) {
        return settingsRead.promise;
      }
      return originalGetItem(key);
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(2);
      expectStatus(probe, 'loading');

      await act(async () => {
        probe.api.setHapticsEnabled(false);
        probe.api.setSoundEnabled(false);
        settingsRead.resolve(
          serializeSettings(record({ hapticsEnabled: true, soundEnabled: true })),
        );
        await Promise.resolve();
      });
      await flush();

      expectStatus(probe, 'ready');
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(lastSavedSettings(storage)).toEqual(
        record({ hapticsEnabled: false, soundEnabled: false }),
      );
    } finally {
      mounted.unmount();
      settingsRead.reject(new Error('test cleanup'));
    }
  });
});

describe('useSettingsState save status', () => {
  it('surfaces a save failure without changing loadStatus or retrying', async () => {
    let attempts = 0;
    const storage: KeyValueStorage = {
      getItem: async (key) =>
        key === SETTINGS_KEY ? serializeSettings(record()) : null,
      setItem: async () => {
        attempts += 1;
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(probe.api.loadStatus).toBe('ready');
      expect(probe.api.saveStatus).toBe('idle');

      probe.api.setHapticsEnabled(false);
      await flush();

      expect(probe.api.loadStatus).toBe('ready');
      expect(probe.api.saveStatus).toBe('error');
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.tutorialEligibility).toBe('eligible');
      expect(attempts).toBe(1);

      await flush(30);
      expect(attempts).toBe(1);
      expect(probe.api.saveStatus).toBe('error');
    } finally {
      mounted.unmount();
    }
  });

  it('clears the save error after the latest settings persist', async () => {
    let failWrites = true;
    const values = new Map<string, string>([
      [SETTINGS_KEY, serializeSettings(record())],
    ]);
    const storage: KeyValueStorage = {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => {
        if (failWrites) {
          throw new Error('write failed');
        }
        values.set(key, value);
      },
      removeItem: async (key) => {
        values.delete(key);
      },
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      probe.api.setHapticsEnabled(false);
      await flush();
      expect(probe.api.saveStatus).toBe('error');

      failWrites = false;
      probe.api.setSoundEnabled(false);
      await flush();

      expect(probe.api.saveStatus).toBe('idle');
      expect(parseSettings(values.get(SETTINGS_KEY) ?? null)).toEqual(
        record({ hapticsEnabled: false, soundEnabled: false }),
      );
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the save error until the latest settings record persists', async () => {
    interface PendingWrite {
      readonly resolve: () => void;
      readonly reject: (reason: unknown) => void;
    }

    const pending: PendingWrite[] = [];
    const storage: KeyValueStorage = {
      getItem: async (key) =>
        key === SETTINGS_KEY ? serializeSettings(record()) : null,
      setItem: () =>
        new Promise<void>((resolve, reject) => {
          pending.push({ resolve, reject });
        }),
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();

      probe.api.setHapticsEnabled(false);
      await flush();
      expect(pending).toHaveLength(1);
      pending[0]!.reject(new Error('save failed'));
      await flush();
      expect(probe.api.saveStatus).toBe('error');

      probe.api.setSoundEnabled(false);
      await flush();
      expect(pending).toHaveLength(2);

      probe.api.setHapticsEnabled(true);
      await flush();
      expect(pending).toHaveLength(2);

      pending[1]!.resolve();
      await flush();
      expect(pending).toHaveLength(3);
      expect(probe.api.saveStatus).toBe('error');

      pending[2]!.resolve();
      await flush();
      expect(probe.api.saveStatus).toBe('idle');
    } finally {
      mounted.unmount();
    }
  });
});

describe('useSettingsState storage failures', () => {
  it('keeps defaults session-only when the initial read fails', async () => {
    const writes: { key: string; value: string }[] = [];
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async (key, value) => {
        writes.push({ key, value });
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'unavailable');
      expect(probe.api.settings).toEqual(DEFAULT_SETTINGS);
      expect(probe.api.saveStatus).toBe('idle');
      expect(probe.api.tutorialEligibility).toBe('unresolved');

      probe.api.setHapticsEnabled(false);
      probe.api.setSoundEnabled(false);
      await flush();

      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps a later write failure out of the gameplay path', async () => {
    const storage: KeyValueStorage = {
      getItem: async (key) =>
        key === SETTINGS_KEY ? serializeSettings(record()) : null,
      setItem: async () => {
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');

      probe.api.setHapticsEnabled(false);
      await flush();

      expect(probe.api.loadStatus).toBe('ready');
      expect(probe.api.saveStatus).toBe('error');
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(probe.api.tutorialEligibility).toBe('eligible');
    } finally {
      mounted.unmount();
    }
  });

  it('falls back to unavailable when the first-run decision cannot be persisted', async () => {
    let attempts = 0;
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async () => {
        attempts += 1;
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();

      // The inferred decision is not durable, so it must not be reported as a
      // successful hydration and must never be exposed as tutorial eligibility.
      expectStatus(probe, 'unavailable');
      expect(probe.api.tutorialEligibility).toBe('unresolved');
      expect(probe.api.saveStatus).toBe('error');
      expect(probe.api.settings).toEqual(DEFAULT_SETTINGS);
      expect(attempts).toBe(1);

      // A failed first write is not retried, and later changes stay session-only.
      await flush(30);
      expect(attempts).toBe(1);
      probe.api.setHapticsEnabled(false);
      await flush();
      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(attempts).toBe(1);
    } finally {
      mounted.unmount();
    }
  });

  it('backs up an invalid record and heals the main key', async () => {
    const raw = '{"version":1,"hapticsEnabled":"yes"}';
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: raw,
      [CLASSIC_PROGRESS_KEY]: classicProgressRaw(),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(14);

      expectStatus(probe, 'ready');
      expect(probe.api.settings.classicTutorialCompleted).toBe(true);
      expect(probe.api.tutorialEligibility).toBe('ineligible');
      expect(storage.values.get(SETTINGS_BACKUP_KEY)).toBe(raw);
      expect(lastSavedSettings(storage).classicTutorialCompleted).toBe(true);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps eligibility unresolved when Classic progress cannot be read', async () => {
    const writes: { key: string; value: string }[] = [];
    const storage: KeyValueStorage = {
      getItem: async (key) => {
        if (key === CLASSIC_PROGRESS_KEY) {
          throw new Error('classic read failed');
        }
        return null;
      },
      setItem: async (key, value) => {
        writes.push({ key, value });
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'unavailable');
      expect(probe.api.tutorialEligibility).toBe('unresolved');
      expect(writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the invalid record and makes no healing write when the backup write fails', async () => {
    const raw = '{"version":1,"hapticsEnabled":"yes"}';
    const values = new Map<string, string>([
      [SETTINGS_KEY, raw],
      [CLASSIC_PROGRESS_KEY, classicProgressRaw()],
    ]);
    const writes: { key: string; value: string }[] = [];
    const storage: KeyValueStorage = {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => {
        writes.push({ key, value });
        if (key === SETTINGS_BACKUP_KEY) {
          throw new Error('backup failed');
        }
        values.set(key, value);
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();

      expectStatus(probe, 'unavailable');
      expect(probe.api.tutorialEligibility).toBe('unresolved');
      expect(probe.api.saveStatus).toBe('idle');
      expect(values.get(SETTINGS_KEY)).toBe(raw);
      expect(writes).toEqual([{ key: SETTINGS_BACKUP_KEY, value: raw }]);

      probe.api.setHapticsEnabled(false);
      await flush();

      expect(probe.api.settings.hapticsEnabled).toBe(false);
      expect(values.get(SETTINGS_KEY)).toBe(raw);
      expect(writes).toHaveLength(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('useSettingsState subscription', () => {
  it('delivers the current settings immediately and stops after unsubscribe', async () => {
    const probe = createProbe(new MemoryStorage());
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      const received: SettingsRecord[] = [];
      const unsubscribe = probe.api.subscribeSettings((next) => {
        received.push(next);
      });

      expect(received).toEqual([probe.api.settings]);

      // Re-applying the current value is suppressed and must not notify.
      act(() => {
        probe.api.setSoundEnabled(true);
      });
      await flush();
      expect(received).toHaveLength(1);

      act(() => {
        probe.api.setSoundEnabled(false);
      });
      await flush();
      expect(received).toHaveLength(2);
      expect(received[1]!.soundEnabled).toBe(false);

      unsubscribe();

      act(() => {
        probe.api.setSoundEnabled(true);
      });
      await flush();
      expect(received).toHaveLength(2);

      act(() => {
        probe.api.setHapticsEnabled(false);
      });
      await flush();
      expect(received).toHaveLength(2);
    } finally {
      mounted.unmount();
    }
  });

  it('notifies synchronously before the settings render commits', async () => {
    const probe = createProbe(new MemoryStorage());
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      const notified: boolean[] = [];
      const renderVisibleDuringNotification: boolean[] = [];
      probe.api.subscribeSettings((next) => {
        notified.push(next.soundEnabled);
        renderVisibleDuringNotification.push(probe.api.settings.soundEnabled);
      });
      // Drop the immediate delivery.
      notified.length = 0;
      renderVisibleDuringNotification.length = 0;

      act(() => {
        probe.api.setSoundEnabled(false);

        // The listener already observed the authoritative OFF value while the
        // rendered settings value is still the previous one.
        expect(probe.api.settings.soundEnabled).toBe(true);
        expect(notified).toEqual([false]);
        expect(renderVisibleDuringNotification).toEqual([true]);
      });
      await flush();

      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(notified).toEqual([false]);
    } finally {
      mounted.unmount();
    }
  });

  it('isolates a throwing listener from later listeners and the settings commit', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      const throwing = jest.fn(() => {
        throw new Error('listener failure');
      });
      const survivor = jest.fn();

      probe.api.subscribeSettings(throwing);
      probe.api.subscribeSettings(survivor);
      throwing.mockClear();
      survivor.mockClear();

      act(() => {
        probe.api.setSoundEnabled(false);
      });
      await flush();

      expect(throwing).toHaveBeenCalledTimes(1);
      expect(survivor).toHaveBeenCalledTimes(1);
      expect((survivor.mock.calls[0] as [SettingsRecord])[0].soundEnabled).toBe(false);
      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(lastSavedSettings(storage).soundEnabled).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('notifies with the hydrated OFF record through the subscription', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(record({ soundEnabled: false })),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      const received: boolean[] = [];
      probe.api.subscribeSettings((next) => {
        received.push(next.soundEnabled);
      });

      await flush();

      expect(probe.api.loadStatus).toBe('ready');
      expect(probe.api.settings.soundEnabled).toBe(false);
      expect(received).toContain(false);
      expect(received[received.length - 1]).toBe(false);
    } finally {
      mounted.unmount();
    }
  });
});
