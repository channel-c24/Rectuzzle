import * as React from 'react';
import { act } from 'react';

import { PUZZLES } from '../../src/data';
import { createInitialProgress, progressToRecord } from '../../src/state/progress';
import type { StarRating } from '../../src/state/starRating';
import {
  useClassicProgress,
  type ClassicProgressApi,
  type ClassicProgressLoadStatus,
} from '../../src/state/useClassicProgress';
import {
  CLASSIC_PROGRESS_BACKUP_KEY,
  CLASSIC_PROGRESS_KEY,
  CLASSIC_PROGRESS_VERSION,
  parseClassicProgress,
  serializeClassicProgress,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { renderTree } from '../support/testRenderer';

const IDS = PUZZLES.map((puzzle) => puzzle.id);
const UNLOCK_ALL = { unlockAll: true };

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

function record(overrides: Partial<ClassicProgressRecord> = {}): ClassicProgressRecord {
  return {
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: [],
    completedPuzzleIds: [],
    bestStarsByPuzzleId: {},
    ...overrides,
  };
}

function storedRecord(overrides: Partial<ClassicProgressRecord> = {}): string {
  return serializeClassicProgress(record(overrides));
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

function createProbe(storage: KeyValueStorage, unlockAll = false) {
  let api: ClassicProgressApi | null = null;

  function Probe() {
    api = useClassicProgress(PUZZLES, storage, unlockAll ? UNLOCK_ALL : undefined);
    return null;
  }

  return {
    Probe,
    get api(): ClassicProgressApi {
      if (api === null) {
        throw new Error('The progress hook has not rendered yet.');
      }
      return api;
    },
  };
}

async function flush(turns = 8): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

function expectStatus(
  probe: ReturnType<typeof createProbe>,
  status: ClassicProgressLoadStatus,
): void {
  expect(probe.api.loadStatus).toBe(status);
}

function lastMainRecord(storage: MemoryStorage): ClassicProgressRecord {
  const raw = storage.values.get(CLASSIC_PROGRESS_KEY);
  if (raw === undefined) {
    throw new Error('Expected a saved Classic progress record.');
  }
  const parsed = parseClassicProgress(raw);
  if (parsed === null) {
    throw new Error('Expected the saved Classic progress record to be valid.');
  }
  return parsed;
}

describe('useClassicProgress load gating', () => {
  it('never writes before the initial read resolves', async () => {
    const read = deferred<string | null>();
    const writes: { key: string; value: string }[] = [];
    const storage: KeyValueStorage = {
      getItem: () => read.promise,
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
      expect(writes).toHaveLength(0);

      read.resolve(null);
      await flush();
      expectStatus(probe, 'ready');
    } finally {
      mounted.unmount();
      read.reject(new Error('test cleanup'));
    }
  });

  it('treats a rejected read as session-only with no writes', async () => {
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

      probe.api.completePuzzle(IDS[0]!, 3);
      await flush();
      expect(probe.api.progress.unlockedCount).toBe(2);
      expect(probe.api.progress.completedIndices).toEqual([0]);
      expect(writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('hydrates a loaded record without a redundant startup write', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
        completedPuzzleIds: [IDS[0]!],
        bestStarsByPuzzleId: { [IDS[0]!]: 3 },
      }),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.progress.unlockedCount).toBe(2);
      expect(probe.api.progress.completedIndices).toEqual([0]);
      expect(probe.api.progress.bestStarsByPuzzleId).toEqual({ [IDS[0]!]: 3 });
      expect(storage.writes).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('reports a missing record as ready and enables later writes', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');

      probe.api.completePuzzle(IDS[0]!, 2);
      await flush();

      expect(storage.writes.some((write) => write.key === CLASSIC_PROGRESS_KEY)).toBe(true);
      expect(lastMainRecord(storage).bestStarsByPuzzleId[IDS[0]!]).toBe(2);
    } finally {
      mounted.unmount();
    }
  });
});

describe('useClassicProgress corrupt-record backup', () => {
  it('awaits a successful backup before enabling normal writes', async () => {
    const raw = '{"version":1,"unlockedPuzzleIds":[]}';
    const backupGate = deferred<void>();
    const values = new Map<string, string>([[CLASSIC_PROGRESS_KEY, raw]]);
    const writes: { key: string; value: string }[] = [];
    let backupStarted = false;
    const storage: KeyValueStorage = {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => {
        writes.push({ key, value });
        if (key === CLASSIC_PROGRESS_BACKUP_KEY) {
          backupStarted = true;
          await backupGate.promise;
        }
        values.set(key, value);
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(backupStarted).toBe(true);
      expectStatus(probe, 'loading');
      expect(writes.filter((write) => write.key === CLASSIC_PROGRESS_KEY)).toHaveLength(0);

      probe.api.completePuzzle(IDS[0]!, 2);
      await flush();
      expect(writes.filter((write) => write.key === CLASSIC_PROGRESS_KEY)).toHaveLength(0);

      backupGate.resolve();
      await flush();

      expectStatus(probe, 'ready');
      expect(values.get(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(raw);
      const saved = parseClassicProgress(values.get(CLASSIC_PROGRESS_KEY) ?? null);
      expect(saved?.completedPuzzleIds).toEqual([IDS[0]!]);
      expect(saved?.bestStarsByPuzzleId[IDS[0]!]).toBe(2);
    } finally {
      mounted.unmount();
      backupGate.reject(new Error('test cleanup'));
    }
  });

  it('disables writes for the session when the backup fails', async () => {
    const raw = 'not json';
    const values = new Map<string, string>([[CLASSIC_PROGRESS_KEY, raw]]);
    const writes: string[] = [];
    const storage: KeyValueStorage = {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key) => {
        writes.push(key);
        if (key === CLASSIC_PROGRESS_BACKUP_KEY) {
          throw new Error('backup failed');
        }
      },
      removeItem: async () => undefined,
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'unavailable');
      expect(values.get(CLASSIC_PROGRESS_KEY)).toBe(raw);
      expect(writes).toEqual([CLASSIC_PROGRESS_BACKUP_KEY]);

      probe.api.completePuzzle(IDS[0]!, 3);
      await flush();

      expect(writes).toEqual([CLASSIC_PROGRESS_BACKUP_KEY]);
      expect(values.get(CLASSIC_PROGRESS_KEY)).toBe(raw);
      expect(values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
    } finally {
      mounted.unmount();
    }
  });
});

describe('useClassicProgress hydration and persistence', () => {
  it('merges progress made while loading and persists the union', async () => {
    const read = deferred<string | null>();
    const storage = new MemoryStorage();
    const originalGetItem = storage.getItem.bind(storage);
    storage.getItem = async (key) => {
      if (key === CLASSIC_PROGRESS_KEY) {
        return read.promise;
      }
      return originalGetItem(key);
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush(2);
      probe.api.completePuzzle(IDS[0]!, 3);
      await flush(2);

      read.resolve(
        storedRecord({
          unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
          completedPuzzleIds: [],
        }),
      );
      await flush();

      expectStatus(probe, 'ready');
      expect(probe.api.progress.unlockedCount).toBe(2);
      expect(probe.api.progress.completedIndices).toEqual([0]);
      expect(probe.api.progress.bestStarsByPuzzleId).toEqual({ [IDS[0]!]: 3 });

      const saved = lastMainRecord(storage);
      expect(saved.completedPuzzleIds).toEqual([IDS[0]!]);
      expect(saved.unlockedPuzzleIds).toEqual(
        expect.arrayContaining([IDS[0]!, IDS[1]!]),
      );
      expect(saved.bestStarsByPuzzleId[IDS[0]!]).toBe(3);
    } finally {
      mounted.unmount();
      read.reject(new Error('test cleanup'));
    }
  });

  it('never lowers the best star rating across replays', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      probe.api.completePuzzle(IDS[0]!, 3);
      await flush();
      probe.api.completePuzzle(IDS[0]!, 1 as StarRating);
      await flush();

      expect(lastMainRecord(storage).bestStarsByPuzzleId[IDS[0]!]).toBe(3);
    } finally {
      mounted.unmount();
    }
  });

  it('persists only the newest serialized progress', async () => {
    const storage = new MemoryStorage();
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      probe.api.completePuzzle(IDS[0]!, 2);
      probe.api.completePuzzle(IDS[1]!, 3);
      await flush(12);

      const saved = lastMainRecord(storage);
      expect(saved.completedPuzzleIds).toEqual([IDS[0]!, IDS[1]!]);
      expect(saved.unlockedPuzzleIds).toEqual(
        expect.arrayContaining([IDS[0]!, IDS[1]!, IDS[2]!]),
      );
      expect(saved.bestStarsByPuzzleId).toEqual({
        [IDS[0]!]: 2,
        [IDS[1]!]: 3,
      });
    } finally {
      mounted.unmount();
    }
  });

  it('retains unknown IDs across a load, completion, and save', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, 'legacy-unlocked'],
        completedPuzzleIds: ['legacy-completed'],
        bestStarsByPuzzleId: { 'legacy-stars': 2 },
      }),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.progress.retainedProgressIds).toEqual({
        unlockedPuzzleIds: ['legacy-unlocked'],
        completedPuzzleIds: ['legacy-completed'],
      });

      probe.api.completePuzzle(IDS[0]!, 3);
      await flush();

      const saved = lastMainRecord(storage);
      expect(saved.unlockedPuzzleIds).toEqual(
        expect.arrayContaining([IDS[0]!, 'legacy-unlocked']),
      );
      expect(saved.completedPuzzleIds).toEqual(
        expect.arrayContaining([IDS[0]!, 'legacy-completed']),
      );
      expect(saved.bestStarsByPuzzleId['legacy-stars']).toBe(2);
      expect(saved.bestStarsByPuzzleId[IDS[0]!]).toBe(3);
    } finally {
      mounted.unmount();
    }
  });
});

describe('useClassicProgress reset', () => {
  it('persists the canonical initial record and resets memory once', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
        completedPuzzleIds: [IDS[0]!],
        bestStarsByPuzzleId: { [IDS[0]!]: 3 },
      }),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expect(probe.api.progress.completedIndices).toEqual([0]);

      await act(async () => {
        await probe.api.resetProgress();
      });
      await flush();

      expect(probe.api.progress).toEqual(createInitialProgress());
      expect(lastMainRecord(storage)).toEqual(
        progressToRecord(createInitialProgress(), PUZZLES),
      );
      expect(
        storage.writes.filter((write) => write.key === CLASSIC_PROGRESS_KEY),
      ).toHaveLength(1);
    } finally {
      mounted.unmount();
    }
  });

  it('does not update memory when the reset write fails', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
        completedPuzzleIds: [IDS[0]!],
        bestStarsByPuzzleId: { [IDS[0]!]: 3 },
      }),
    });
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = async (key, value) => {
      if (key === CLASSIC_PROGRESS_KEY) {
        throw new Error('write failed');
      }
      await originalSetItem(key, value);
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      const before = probe.api.progress;

      await act(async () => {
        await expect(probe.api.resetProgress()).rejects.toThrow('write failed');
      });
      await flush();

      expect(probe.api.progress).toBe(before);
      expect(probe.api.progress.completedIndices).toEqual([0]);
      expect(lastMainRecord(storage).completedPuzzleIds).toEqual([IDS[0]!]);
    } finally {
      mounted.unmount();
    }
  });

  it('updates memory only after the reset write completes', async () => {
    const gate = deferred<void>();
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
        completedPuzzleIds: [IDS[0]!],
      }),
    });
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = async (key, value) => {
      if (key === CLASSIC_PROGRESS_KEY) {
        await gate.promise;
      }
      await originalSetItem(key, value);
    };
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      let resetPromise!: Promise<void>;
      await act(async () => {
        resetPromise = probe.api.resetProgress();
      });
      await flush(2);

      expect(probe.api.progress.completedIndices).toEqual([0]);

      gate.resolve();
      await act(async () => {
        await resetPromise;
      });
      await flush();

      expect(probe.api.progress).toEqual(createInitialProgress());
    } finally {
      mounted.unmount();
      gate.reject(new Error('test cleanup'));
    }
  });

  it('keeps the reset as the final write when a completion is pending', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
        completedPuzzleIds: [IDS[0]!],
        bestStarsByPuzzleId: { [IDS[0]!]: 2 },
      }),
    });
    const probe = createProbe(storage);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      await act(async () => {
        probe.api.completePuzzle(IDS[1]!, 3);
        await probe.api.resetProgress();
      });
      await flush(12);

      expect(lastMainRecord(storage)).toEqual(
        progressToRecord(createInitialProgress(), PUZZLES),
      );
      expect(probe.api.progress).toEqual(createInitialProgress());
    } finally {
      mounted.unmount();
    }
  });
});

describe('useClassicProgress unlock-all test builds', () => {
  it('opens every level, keeps saved completions and records any level', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: storedRecord({
        unlockedPuzzleIds: [IDS[0]!, IDS[1]!],
        completedPuzzleIds: [IDS[0]!],
      }),
    });
    const probe = createProbe(storage, true);
    const mounted = await renderTree(React.createElement(probe.Probe));

    try {
      await flush();
      expectStatus(probe, 'ready');
      expect(probe.api.progress.unlockedCount).toBe(PUZZLES.length);
      expect(probe.api.progress.completedIndices).toEqual([0]);

      const last = PUZZLES.length - 1;
      await act(async () => {
        probe.api.completePuzzle(IDS[last]!, 3);
      });
      await flush();
      expect(probe.api.progress.completedIndices).toEqual([0, last]);
      expect(lastMainRecord(storage).completedPuzzleIds).toContain(IDS[last]);
    } finally {
      await mounted.unmount();
    }
  });

  it('keeps the normal unlock order when the flag is off', async () => {
    const probe = createProbe(new MemoryStorage());
    const mounted = await renderTree(React.createElement(probe.Probe));
    try {
      await flush();
      expect(probe.api.progress.unlockedCount).toBe(1);
    } finally {
      await mounted.unmount();
    }
  });
});
