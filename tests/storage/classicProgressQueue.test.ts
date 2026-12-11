import {
  CLASSIC_PROGRESS_BACKUP_KEY,
  CLASSIC_PROGRESS_KEY,
  CLASSIC_PROGRESS_VERSION,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';
import {
  classicProgressQueueFor,
  enqueueClassicProgressBackupClear,
  enqueueClassicProgressLoad,
  enqueueClassicProgressSave,
  enqueueInvalidClassicProgressBackup,
} from '../../src/storage/classicProgressQueue';
import type { KeyValueStorage } from '../../src/storage/keyValue';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly writes: Array<{ key: string; value: string }> = [];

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

function record(completed: readonly string[] = []): ClassicProgressRecord {
  return {
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: ['4x4-001'],
    completedPuzzleIds: completed,
    bestStarsByPuzzleId: {},
  };
}

describe('classicProgressQueueFor', () => {
  it('returns the same queue for the same storage instance', () => {
    const storage = new MemoryStorage();

    expect(classicProgressQueueFor(storage)).toBe(classicProgressQueueFor(storage));
  });

  it('isolates queues between different storage instances', () => {
    expect(classicProgressQueueFor(new MemoryStorage())).not.toBe(
      classicProgressQueueFor(new MemoryStorage()),
    );
  });
});

describe('Classic progress operation versions', () => {
  it('allocates strictly increasing versions synchronously', async () => {
    const storage = new MemoryStorage();

    const load = enqueueClassicProgressLoad(storage);
    const save = enqueueClassicProgressSave(storage, record());
    const backup = enqueueInvalidClassicProgressBackup(storage, 'bad');

    expect(load.version).toBe(1);
    expect(save.version).toBe(2);
    expect(backup.version).toBe(3);

    await Promise.all([load.promise, save.promise, backup.promise]);
  });

  it('allocates independent version sequences per storage instance', async () => {
    const first = new MemoryStorage();
    const second = new MemoryStorage();

    const firstLoad = enqueueClassicProgressLoad(first);
    const secondLoad = enqueueClassicProgressLoad(second);
    const firstSave = enqueueClassicProgressSave(first, record());

    expect(firstLoad.version).toBe(1);
    expect(secondLoad.version).toBe(1);
    expect(firstSave.version).toBe(2);

    await Promise.all([firstLoad.promise, secondLoad.promise, firstSave.promise]);
  });
});

describe('Classic progress queue ordering', () => {
  it('serializes load, save, and a later load', async () => {
    const storage = new MemoryStorage();

    const firstLoad = enqueueClassicProgressLoad(storage);
    const save = enqueueClassicProgressSave(storage, record(['4x4-002']));
    const secondLoad = enqueueClassicProgressLoad(storage);

    await expect(firstLoad.promise).resolves.toEqual({ status: 'missing' });
    await expect(save.promise).resolves.toBeUndefined();
    await expect(secondLoad.promise).resolves.toEqual({
      status: 'loaded',
      record: record(['4x4-002']),
    });
  });

  it('awaits a backup before a following save', async () => {
    const raw = 'not json';
    const storage = new MemoryStorage({ [CLASSIC_PROGRESS_KEY]: raw });

    const load = enqueueClassicProgressLoad(storage);
    const backup = enqueueInvalidClassicProgressBackup(storage, raw);
    const save = enqueueClassicProgressSave(storage, record());

    await expect(load.promise).resolves.toEqual({ status: 'invalid', raw });
    await expect(backup.promise).resolves.toBeUndefined();
    await expect(save.promise).resolves.toBeUndefined();

    expect(storage.values.get(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(raw);
    expect(storage.writes.map((write) => write.key)).toEqual([
      CLASSIC_PROGRESS_BACKUP_KEY,
      CLASSIC_PROGRESS_KEY,
    ]);
  });

  it('does not start a second write until the first resolves', async () => {
    const firstWrite = deferred<void>();
    const events: string[] = [];
    let writeIndex = 0;
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async (key, value) => {
        writeIndex += 1;
        const index = writeIndex;
        events.push(`start:${index}:${key}:${value}`);
        if (index === 1) {
          await firstWrite.promise;
        }
        events.push(`end:${index}`);
      },
      removeItem: async () => undefined,
    };

    const first = enqueueClassicProgressSave(storage, record());
    const second = enqueueClassicProgressSave(storage, record(['4x4-002']));

    await Promise.resolve();
    expect(events).toEqual([
      `start:1:${CLASSIC_PROGRESS_KEY}:${JSON.stringify(record())}`,
    ]);

    firstWrite.resolve();
    await Promise.all([first.promise, second.promise]);

    expect(events).toEqual([
      `start:1:${CLASSIC_PROGRESS_KEY}:${JSON.stringify(record())}`,
      'end:1',
      `start:2:${CLASSIC_PROGRESS_KEY}:${JSON.stringify(record(['4x4-002']))}`,
      'end:2',
    ]);
  });

  it('keeps a read failure as an error outcome and continues the queue', async () => {
    let reads = 0;
    const storage: KeyValueStorage = {
      getItem: async () => {
        reads += 1;
        throw new Error('read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };

    const failedLoad = enqueueClassicProgressLoad(storage);
    const save = enqueueClassicProgressSave(storage, record());

    await expect(failedLoad.promise).resolves.toEqual({ status: 'error' });
    await expect(save.promise).resolves.toBeUndefined();
    expect(reads).toBe(1);
  });
});

describe('Classic progress backup clear', () => {
  it('removes only the corrupt backup and preserves valid progress', async () => {
    const raw = 'not json';
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: JSON.stringify(record(['4x4-002'])),
      [CLASSIC_PROGRESS_BACKUP_KEY]: raw,
    });

    await expect(
      enqueueClassicProgressBackupClear(storage).promise,
    ).resolves.toBeUndefined();

    expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
    expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toBe(
      JSON.stringify(record(['4x4-002'])),
    );
  });

  it('serializes the clear after a pending save', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_BACKUP_KEY]: 'not json',
    });

    const save = enqueueClassicProgressSave(storage, record(['4x4-002']));
    const clear = enqueueClassicProgressBackupClear(storage);
    const load = enqueueClassicProgressLoad(storage);

    await expect(save.promise).resolves.toBeUndefined();
    await expect(clear.promise).resolves.toBeUndefined();
    await expect(load.promise).resolves.toEqual({
      status: 'loaded',
      record: record(['4x4-002']),
    });
    expect(storage.values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
  });
});
