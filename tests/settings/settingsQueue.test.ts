import {
  SETTINGS_BACKUP_KEY,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  type SettingsRecord,
} from '../../src/settings/settings';
import {
  enqueueInvalidSettingsBackup,
  enqueueSettingsLoad,
  enqueueSettingsSave,
  settingsQueueFor,
} from '../../src/settings/settingsQueue';
import type { KeyValueStorage } from '../../src/storage/keyValue';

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

describe('settingsQueueFor', () => {
  it('returns the same queue for the same storage instance', () => {
    const storage = new MemoryStorage();

    expect(settingsQueueFor(storage)).toBe(settingsQueueFor(storage));
  });

  it('isolates queues between different storage instances', () => {
    expect(settingsQueueFor(new MemoryStorage())).not.toBe(
      settingsQueueFor(new MemoryStorage()),
    );
  });
});

describe('settings operation versions', () => {
  it('allocates strictly increasing versions synchronously', async () => {
    const storage = new MemoryStorage();

    const load = enqueueSettingsLoad(storage);
    const save = enqueueSettingsSave(storage, record());
    const backup = enqueueInvalidSettingsBackup(storage, 'bad');

    expect(load.version).toBe(1);
    expect(save.version).toBe(2);
    expect(backup.version).toBe(3);

    await Promise.all([load.promise, save.promise, backup.promise]);
  });

  it('allocates independent version sequences per storage instance', async () => {
    const first = new MemoryStorage();
    const second = new MemoryStorage();

    const firstLoad = enqueueSettingsLoad(first);
    const secondLoad = enqueueSettingsLoad(second);
    const firstSave = enqueueSettingsSave(first, record());

    expect(firstLoad.version).toBe(1);
    expect(secondLoad.version).toBe(1);
    expect(firstSave.version).toBe(2);

    await Promise.all([firstLoad.promise, secondLoad.promise, firstSave.promise]);
  });
});

describe('settings queue ordering', () => {
  it('serializes load, save, and a later load', async () => {
    const storage = new MemoryStorage();

    const firstLoad = enqueueSettingsLoad(storage);
    const save = enqueueSettingsSave(
      storage,
      record({ hapticsEnabled: false, soundEnabled: false }),
    );
    const secondLoad = enqueueSettingsLoad(storage);

    await expect(firstLoad.promise).resolves.toEqual({
      status: 'missing',
      record: record(),
    });
    await expect(save.promise).resolves.toBeUndefined();
    await expect(secondLoad.promise).resolves.toEqual({
      status: 'loaded',
      record: record({ hapticsEnabled: false, soundEnabled: false }),
    });
  });

  it('awaits a backup before a following save', async () => {
    const raw = 'not json';
    const storage = new MemoryStorage({ [SETTINGS_KEY]: raw });

    const load = enqueueSettingsLoad(storage);
    const backup = enqueueInvalidSettingsBackup(storage, raw);
    const save = enqueueSettingsSave(storage, record());

    await expect(load.promise).resolves.toEqual({
      status: 'invalid',
      raw,
      record: record(),
    });
    await expect(backup.promise).resolves.toBeUndefined();
    await expect(save.promise).resolves.toBeUndefined();

    expect(storage.values.get(SETTINGS_BACKUP_KEY)).toBe(raw);
    expect(storage.writes.map((write) => write.key)).toEqual([
      SETTINGS_BACKUP_KEY,
      SETTINGS_KEY,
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

    const first = enqueueSettingsSave(storage, record());
    const second = enqueueSettingsSave(storage, record({ soundEnabled: false }));

    await Promise.resolve();
    expect(events).toEqual([
      `start:1:${SETTINGS_KEY}:${JSON.stringify(record())}`,
    ]);

    firstWrite.resolve();
    await Promise.all([first.promise, second.promise]);

    expect(events).toEqual([
      `start:1:${SETTINGS_KEY}:${JSON.stringify(record())}`,
      'end:1',
      `start:2:${SETTINGS_KEY}:${JSON.stringify(record({ soundEnabled: false }))}`,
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

    const failedLoad = enqueueSettingsLoad(storage);
    const save = enqueueSettingsSave(storage, record());

    await expect(failedLoad.promise).resolves.toEqual({ status: 'error' });
    await expect(save.promise).resolves.toBeUndefined();
    expect(reads).toBe(1);
  });
});
