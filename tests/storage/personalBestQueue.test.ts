import type { KeyValueStorage } from '../../src/storage/keyValue';
import { PERSONAL_BEST_KEY } from '../../src/storage/personalBest';
import {
  enqueuePersonalBestClear,
  enqueuePersonalBestLoad,
  enqueuePersonalBestRecord,
  personalBestQueueFor,
} from '../../src/storage/personalBestQueue';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();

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

describe('personalBestQueueFor', () => {
  it('returns the same queue for the same storage instance', () => {
    const storage = new MemoryStorage();

    expect(personalBestQueueFor(storage)).toBe(personalBestQueueFor(storage));
  });

  it('isolates queues between different storage instances', () => {
    const first = new MemoryStorage();
    const second = new MemoryStorage();

    expect(personalBestQueueFor(first)).not.toBe(personalBestQueueFor(second));
  });
});

describe('personal-best operation versions', () => {
  it('allocates strictly increasing versions synchronously', () => {
    const storage = new MemoryStorage();

    const load = enqueuePersonalBestLoad(storage);
    const record = enqueuePersonalBestRecord(storage, 100);
    const secondLoad = enqueuePersonalBestLoad(storage);

    expect(load.version).toBe(1);
    expect(record.version).toBe(2);
    expect(secondLoad.version).toBe(3);

    return Promise.all([load.promise, record.promise, secondLoad.promise]);
  });

  it('allocates independent version sequences per storage instance', () => {
    const first = new MemoryStorage();
    const second = new MemoryStorage();

    const firstLoad = enqueuePersonalBestLoad(first);
    const secondLoad = enqueuePersonalBestLoad(second);
    const firstRecord = enqueuePersonalBestRecord(first, 50);

    expect(firstLoad.version).toBe(1);
    expect(secondLoad.version).toBe(1);
    expect(firstRecord.version).toBe(2);

    return Promise.all([firstLoad.promise, secondLoad.promise, firstRecord.promise]);
  });

  it('serializes queued reads and read-merge-writes', async () => {
    const storage = new MemoryStorage();

    const first = enqueuePersonalBestRecord(storage, 100);
    const second = enqueuePersonalBestRecord(storage, 50);
    const load = enqueuePersonalBestLoad(storage);

    await expect(first.promise).resolves.toEqual({
      personalBest: { bestScore: 100 },
      isNewBest: true,
    });
    await expect(second.promise).resolves.toEqual({
      personalBest: { bestScore: 100 },
      isNewBest: false,
    });
    await expect(load.promise).resolves.toEqual({ bestScore: 100 });
  });
});

describe('personal-best clear operations', () => {
  it('removes the record through the serial queue', async () => {
    const storage = new MemoryStorage();
    storage.values.set(PERSONAL_BEST_KEY, '{"version":1,"bestScore":900}');

    const record = enqueuePersonalBestRecord(storage, 1200);
    const clear = enqueuePersonalBestClear(storage);
    const load = enqueuePersonalBestLoad(storage);

    await expect(record.promise).resolves.toEqual({
      personalBest: { bestScore: 1200 },
      isNewBest: true,
    });
    await expect(clear.promise).resolves.toBeUndefined();
    await expect(load.promise).resolves.toEqual({ bestScore: 0 });
    expect(storage.values.has(PERSONAL_BEST_KEY)).toBe(false);
  });

  it('propagates a removal failure while keeping the queue usable', async () => {
    let failRemove = true;
    const storage = new MemoryStorage();
    storage.values.set(PERSONAL_BEST_KEY, '{"version":1,"bestScore":900}');
    storage.removeItem = async (key) => {
      if (failRemove) {
        failRemove = false;
        throw new Error('remove failed');
      }
      storage.values.delete(key);
    };

    const clear = enqueuePersonalBestClear(storage);
    const load = enqueuePersonalBestLoad(storage);

    await expect(clear.promise).rejects.toThrow('remove failed');
    await expect(load.promise).resolves.toEqual({ bestScore: 900 });
  });
});
