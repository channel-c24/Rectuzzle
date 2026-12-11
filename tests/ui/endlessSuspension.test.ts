jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Rigid: 'rigid', Medium: 'medium' },
  impactAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import * as React from 'react';
import { act } from 'react';
import { AppState } from 'react-native';

import { PERSONAL_BEST_KEY } from '../../src/storage/personalBest';
import { createEndlessRun, endlessReducer, type EndlessRunState } from '../../src/state/endlessRun';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  SUSPENDED_ENDLESS_RUN_KEY,
  parseSuspendedEndlessRun,
  serializeSuspendedEndlessRun,
} from '../../src/storage/suspendedEndlessRun';
import { EndlessScreen } from '../../src/ui/EndlessScreen';
import {
  findByTestID,
  findNode,
  press,
  renderTree,
  textsIn,
  type MountedTree,
} from '../support/testRenderer';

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

function suspendedRaw(run: EndlessRunState = solvedRun()): string {
  return serializeSuspendedEndlessRun(run);
}

async function flush(turns = 12): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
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

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly writes: Array<{ key: string; value: string }> = [];
  readonly removals: string[] = [];
  readError: Error | null = null;
  saveError: Error | null = null;

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    if (this.readError !== null) {
      throw this.readError;
    }
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    if (this.saveError !== null) {
      throw this.saveError;
    }
    this.writes.push({ key, value });
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.removals.push(key);
    this.values.delete(key);
  }
}

class DeferredReadStorage extends MemoryStorage {
  readonly read = deferred<string | null>();

  async getItem(): Promise<string | null> {
    return this.read.promise;
  }
}

async function renderEndless(
  storage: KeyValueStorage,
  onExitToModes = jest.fn(),
): Promise<MountedTree> {
  const mounted = await renderTree(
    React.createElement(EndlessScreen, { onExitToModes, storage }),
  );
  await flush();
  return mounted;
}

function savedRun(storage: MemoryStorage): EndlessRunState | null {
  return parseSuspendedEndlessRun(storage.values.get(SUSPENDED_ENDLESS_RUN_KEY) ?? null);
}

const appStateMock = AppState as unknown as {
  addEventListener: (
    type: string,
    handler: (state: string) => void,
  ) => { remove: () => void };
};

const originalAddEventListener = appStateMock.addEventListener;
let appStateHandlers: Array<(state: string) => void> = [];

beforeEach(() => {
  appStateHandlers = [];
  appStateMock.addEventListener = (type, handler) => {
    if (type === 'change') {
      appStateHandlers.push(handler);
    }
    return { remove: jest.fn() };
  };
});

afterEach(() => {
  appStateMock.addEventListener = originalAddEventListener;
  appStateHandlers = [];
});

function latestAppStateListener(): ((state: string) => void) | undefined {
  return appStateHandlers[appStateHandlers.length - 1];
}

describe('Endless suspension lifecycle', () => {
  it('starts a fresh run when no suspended record exists', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderEndless(storage);

    try {
      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'puzzle-complete-card'),
      ).toBeNull();
      expect(storage.values.has(SUSPENDED_ENDLESS_RUN_KEY)).toBe(false);
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-hydration-gate'),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('restores the exact awaiting-next run and recreates the popup', async () => {
    const expected = solvedRun();
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw(expected) });
    const mounted = await renderEndless(storage);

    try {
      const card = findByTestID(mounted.container, 'puzzle-complete-card');
      const text = textsIn(card);
      expect(text).toContain('Puzzle 1 Complete!');
      expect(text).toContain(String(expected.score));
      expect(text).toContain(String(expected.completedCount));
      expect(text).toContain(String(expected.lastScore!.total));

      const stored = savedRun(storage);
      expect(stored).not.toBeNull();
      expect(stored!.seed).toBe(expected.seed);
      expect(stored!.ordinal).toBe(expected.ordinal);
      expect(stored!.score).toBe(expected.score);
      expect(stored!.completedCount).toBe(expected.completedCount);
      expect(stored!.lastScore).toEqual(expected.lastScore);
      expect(stored!.puzzle.id).toBe(expected.puzzle.id);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the restored popup visible and does not resume the timer', async () => {
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw() });
    const mounted = await renderEndless(storage);

    try {
      const tickCalls = setIntervalSpy.mock.calls.filter((call) => call[1] === 250);
      expect(tickCalls).toHaveLength(0);
      expect(findByTestID(mounted.container, 'puzzle-complete-card')).toBeTruthy();

      const listener = latestAppStateListener();
      if (listener !== undefined) {
        await act(async () => {
          listener('active');
        });
      }

      expect(findByTestID(mounted.container, 'puzzle-complete-card')).toBeTruthy();
      expect(setIntervalSpy.mock.calls.filter((call) => call[1] === 250)).toHaveLength(0);
    } finally {
      mounted.unmount();
      setIntervalSpy.mockRestore();
    }
  });

  it('advances normally on Next and clears the suspended record', async () => {
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw() });
    const mounted = await renderEndless(storage);

    try {
      await press(findByTestID(mounted.container, 'puzzle-complete-next-button'));
      await flush();

      expect(
        findNode(mounted.container, (node) => node.props.testID === 'puzzle-complete-card'),
      ).toBeNull();
      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(
        textsIn(mounted.container).some((text) => text.startsWith('Puzzle 2')),
      ).toBe(true);
      expect(storage.values.has(SUSPENDED_ENDLESS_RUN_KEY)).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('suspends on Home instead of quitting, and repeated presses do not navigate twice', async () => {
    const expected = solvedRun();
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw(expected) });
    const onExitToModes = jest.fn();
    const mounted = await renderEndless(storage, onExitToModes);

    try {
      await press(findByTestID(mounted.container, 'puzzle-complete-home-button'));
      await flush();

      expect(onExitToModes).toHaveBeenCalledTimes(1);
      expect(savedRun(storage)).toEqual(expected);
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-result-screen'),
      ).toBeNull();
      expect(findByTestID(mounted.container, 'puzzle-complete-card')).toBeTruthy();

      await press(findByTestID(mounted.container, 'puzzle-complete-home-button'));
      await flush();
      expect(onExitToModes).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('uses the same suspension path for the Android modal back action', async () => {
    const expected = solvedRun();
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw(expected) });
    const onExitToModes = jest.fn();
    const mounted = await renderEndless(storage, onExitToModes);

    try {
      const modal = findNode(
        mounted.container,
        (node) => typeof node.props.onRequestClose === 'function',
      );
      expect(modal).not.toBeNull();

      await act(async () => {
        (modal!.props.onRequestClose as () => void)();
      });
      await flush();

      expect(onExitToModes).toHaveBeenCalledTimes(1);
      expect(savedRun(storage)).toEqual(expected);
      expect(findByTestID(mounted.container, 'puzzle-complete-card')).toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });

  it('retries persistence when the app is backgrounded while the popup is visible', async () => {
    const expected = solvedRun();
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw(expected) });
    const mounted = await renderEndless(storage);

    try {
      const listener = latestAppStateListener();
      expect(listener).toBeDefined();

      storage.values.delete(SUSPENDED_ENDLESS_RUN_KEY);
      storage.writes.length = 0;

      await act(async () => {
        listener!('background');
      });
      await flush();

      expect(savedRun(storage)).toEqual(expected);
      expect(storage.writes.some((write) => write.key === SUSPENDED_ENDLESS_RUN_KEY)).toBe(true);
    } finally {
      mounted.unmount();
    }
  });

  it('restores the same popup after unmount and remount', async () => {
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw() });
    const first = await renderEndless(storage);
    try {
      expect(textsIn(findByTestID(first.container, 'puzzle-complete-card'))).toContain(
        'Puzzle 1 Complete!',
      );
    } finally {
      first.unmount();
    }

    const second = await renderEndless(storage);
    try {
      expect(textsIn(findByTestID(second.container, 'puzzle-complete-card'))).toContain(
        'Puzzle 1 Complete!',
      );
    } finally {
      second.unmount();
    }
  });

  it('recovers the run after an app restart using the persisted storage', async () => {
    const original = solvedRun();
    const firstStorage = new MemoryStorage({
      [SUSPENDED_ENDLESS_RUN_KEY]: suspendedRaw(original),
    });
    const first = await renderEndless(firstStorage);
    first.unmount();

    // A new screen instance with a fresh in-memory storage seeded from the
    // persisted value models the app being terminated and relaunched.
    const restartedStorage = new MemoryStorage({
      [SUSPENDED_ENDLESS_RUN_KEY]: firstStorage.values.get(SUSPENDED_ENDLESS_RUN_KEY)!,
    });
    const restarted = await renderEndless(restartedStorage);

    try {
      expect(savedRun(restartedStorage)).toEqual(original);
      expect(textsIn(findByTestID(restarted.container, 'puzzle-complete-card'))).toContain(
        'Puzzle 1 Complete!',
      );
    } finally {
      restarted.unmount();
    }
  });

  it('removes an invalid record and starts a fresh run', async () => {
    const storage = new MemoryStorage({
      [SUSPENDED_ENDLESS_RUN_KEY]: '{"version":1,"run":{}}',
    });
    const mounted = await renderEndless(storage);

    try {
      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'puzzle-complete-card'),
      ).toBeNull();
      expect(storage.values.has(SUSPENDED_ENDLESS_RUN_KEY)).toBe(false);
      expect(storage.removals).toContain(SUSPENDED_ENDLESS_RUN_KEY);
    } finally {
      mounted.unmount();
    }
  });

  it('starts fresh on a read failure without overwriting or clearing the record', async () => {
    const raw = suspendedRaw();
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: raw });
    storage.readError = new Error('read failed');
    const mounted = await renderEndless(storage);

    try {
      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'puzzle-complete-card'),
      ).toBeNull();
      expect(storage.values.get(SUSPENDED_ENDLESS_RUN_KEY)).toBe(raw);
      expect(storage.writes).toEqual([]);
      expect(storage.removals).toEqual([]);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the player on the popup when Home cannot be saved', async () => {
    const expected = solvedRun();
    const raw = suspendedRaw(expected);
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: raw });
    const onExitToModes = jest.fn();
    const mounted = await renderEndless(storage, onExitToModes);

    try {
      storage.saveError = new Error('save failed');

      await press(findByTestID(mounted.container, 'puzzle-complete-home-button'));
      await flush();

      expect(onExitToModes).not.toHaveBeenCalled();
      expect(findByTestID(mounted.container, 'puzzle-complete-card')).toBeTruthy();
      expect(findByTestID(mounted.container, 'puzzle-complete-home-error')).toBeTruthy();
      expect(storage.values.get(SUSPENDED_ENDLESS_RUN_KEY)).toBe(raw);
      expect(savedRun(storage)).toEqual(expected);
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-result-screen'),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('keeps gameplay and the timer gated until the initial read resolves', async () => {
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    const storage = new DeferredReadStorage();

    try {
      const mounted = await renderTree(
        React.createElement(EndlessScreen, {
          onExitToModes: jest.fn(),
          storage,
        }),
      );
      await flush(4);

      try {
        expect(findByTestID(mounted.container, 'endless-hydration-gate')).toBeTruthy();
        expect(setIntervalSpy.mock.calls.filter((call) => call[1] === 250)).toHaveLength(0);

        storage.read.resolve(null);
        await flush();

        expect(
          findNode(mounted.container, (node) => node.props.testID === 'endless-hydration-gate'),
        ).toBeNull();
        expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      } finally {
        mounted.unmount();
      }
    } finally {
      setIntervalSpy.mockRestore();
    }
  });

  it('keeps mid-puzzle Quit Run terminating the run and never suspending it', async () => {
    const existingBest = '{"version":1,"bestScore":900}';
    const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: existingBest });
    const mounted = await renderEndless(storage);

    try {
      await press(findByTestID(mounted.container, 'endless-quit-button'));
      await flush();

      expect(findByTestID(mounted.container, 'endless-result-screen')).toBeTruthy();
      expect(storage.values.has(SUSPENDED_ENDLESS_RUN_KEY)).toBe(false);
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'puzzle-complete-card'),
      ).toBeNull();
      // The existing result/personal-best path still runs and a zero-score quit
      // does not overwrite the stored best.
      expect(storage.values.get(PERSONAL_BEST_KEY)).toBe(existingBest);
    } finally {
      mounted.unmount();
    }
  });
});
