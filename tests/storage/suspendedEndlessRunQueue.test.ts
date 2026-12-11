import { createEndlessRun, endlessReducer, type EndlessRunState } from '../../src/state/endlessRun';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  enqueueSuspendedEndlessRunClear,
  enqueueSuspendedEndlessRunLoad,
  enqueueSuspendedEndlessRunSave,
} from '../../src/storage/suspendedEndlessRunQueue';

const SEED = 123;
const START_MS = 1_000_000;

function solvedRun(): EndlessRunState {
  const run = createEndlessRun(SEED, START_MS);
  return endlessReducer(run, {
    type: 'solve',
    ordinal: 0,
    nowMs: START_MS + 1_000,
    rectCount: run.puzzle.solution.length,
    removalCount: 0,
  });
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

async function tick(): Promise<void> {
  for (let turn = 0; turn < 8; turn += 1) {
    await Promise.resolve();
  }
}

class ControlledStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly events: string[] = [];
  readonly firstRead = deferred<string | null>();
  failSave = false;

  async getItem(key: string): Promise<string | null> {
    this.events.push(`get:${key}`);
    if (this.events.filter((event) => event.startsWith('get:')).length === 1) {
      return this.firstRead.promise;
    }
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.events.push(`set:${key}`);
    if (this.failSave) {
      throw new Error('save failed');
    }
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.events.push(`remove:${key}`);
    this.values.delete(key);
  }
}

describe('suspended Endless run operation versions', () => {
  it('allocates strictly increasing versions synchronously', async () => {
    const storage = new ControlledStorage();
    storage.firstRead.resolve(null);

    const load = enqueueSuspendedEndlessRunLoad(storage);
    const save = enqueueSuspendedEndlessRunSave(storage, solvedRun());
    const clear = enqueueSuspendedEndlessRunClear(storage);

    expect(load.version).toBe(1);
    expect(save.version).toBe(2);
    expect(clear.version).toBe(3);

    await Promise.all([load.promise, save.promise, clear.promise]);
  });

  it('allocates independent version sequences per storage instance', async () => {
    const first = new ControlledStorage();
    const second = new ControlledStorage();
    first.firstRead.resolve(null);
    second.firstRead.resolve(null);

    const firstLoad = enqueueSuspendedEndlessRunLoad(first);
    const secondLoad = enqueueSuspendedEndlessRunLoad(second);
    const firstClear = enqueueSuspendedEndlessRunClear(first);

    expect(firstLoad.version).toBe(1);
    expect(secondLoad.version).toBe(1);
    expect(firstClear.version).toBe(2);

    await Promise.all([firstLoad.promise, secondLoad.promise, firstClear.promise]);
  });
});

describe('suspended Endless run queue ordering', () => {
  it('does not start a save or clear before the initial read resolves', async () => {
    const storage = new ControlledStorage();
    const load = enqueueSuspendedEndlessRunLoad(storage);
    const save = enqueueSuspendedEndlessRunSave(storage, solvedRun());
    const clear = enqueueSuspendedEndlessRunClear(storage);

    await tick();
    expect(storage.events).toEqual(['get:rectpuzzle.endless.suspendedRun.v1']);

    storage.firstRead.resolve(null);
    await load.promise;
    await save.promise;
    await clear.promise;

    expect(storage.events).toEqual([
      'get:rectpuzzle.endless.suspendedRun.v1',
      'set:rectpuzzle.endless.suspendedRun.v1',
      'remove:rectpuzzle.endless.suspendedRun.v1',
    ]);
    expect(storage.values.has('rectpuzzle.endless.suspendedRun.v1')).toBe(false);
  });

  it('keeps the queue usable after a failed save', async () => {
    const storage = new ControlledStorage();
    storage.firstRead.resolve(null);
    storage.failSave = true;

    const save = enqueueSuspendedEndlessRunSave(storage, solvedRun());
    const clear = enqueueSuspendedEndlessRunClear(storage);
    const load = enqueueSuspendedEndlessRunLoad(storage);

    await expect(save.promise).rejects.toThrow('save failed');
    await expect(clear.promise).resolves.toBeUndefined();
    await expect(load.promise).resolves.toEqual({ status: 'missing' });
    expect(storage.values.has('rectpuzzle.endless.suspendedRun.v1')).toBe(false);
  });

  it('serializes writes across operations queued at the same time', async () => {
    const storage = new ControlledStorage();
    storage.firstRead.resolve(null);
    const run = solvedRun();

    const firstSave = enqueueSuspendedEndlessRunSave(storage, run);
    const clear = enqueueSuspendedEndlessRunClear(storage);
    const secondSave = enqueueSuspendedEndlessRunSave(storage, run);

    await Promise.all([firstSave.promise, clear.promise, secondSave.promise]);

    expect(storage.events).toEqual([
      'set:rectpuzzle.endless.suspendedRun.v1',
      'remove:rectpuzzle.endless.suspendedRun.v1',
      'set:rectpuzzle.endless.suspendedRun.v1',
    ]);
    expect(storage.values.has('rectpuzzle.endless.suspendedRun.v1')).toBe(true);
  });
});
