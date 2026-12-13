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

import { AppRoot } from '../../App';
import {
  SETTINGS_KEY,
  parseSettings,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import {
  CLASSIC_PROGRESS_KEY,
  parseClassicProgress,
  serializeClassicProgress,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { TUTORIAL_PUZZLE } from '../../src/tutorial/tutorialPuzzle';
import {
  findByTestID,
  findNode,
  press,
  renderTree,
  styleOf,
  textsIn,
  type MountedTree,
} from '../support/testRenderer';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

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

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function settingsRecord(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
  return {
    version: 1,
    hapticsEnabled: true,
    soundEnabled: true,
    classicTutorialCompleted: false,
    language: null,
    theme: 'dark',
    seenModeIntros: { classic: true, endless: true },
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

async function flush(turns = 12): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

async function renderApp(storage: KeyValueStorage): Promise<MountedTree> {
  const mounted = await renderTree(React.createElement(AppRoot, { storage }));
  await flush();
  return mounted;
}

function savedSettings(storage: MemoryStorage): SettingsRecord {
  const raw = storage.values.get(SETTINGS_KEY);
  if (raw === undefined) {
    throw new Error('Expected saved settings.');
  }
  const parsed = parseSettings(raw);
  if (parsed === null) {
    throw new Error('Expected valid saved settings.');
  }
  return parsed;
}

async function enterClassic(mounted: MountedTree): Promise<void> {
  await press(findByTestID(mounted.container, 'mode-classic-card'));
  await flush();
}

async function enterEndless(mounted: MountedTree): Promise<void> {
  await press(findByTestID(mounted.container, 'mode-endless-card'));
  await flush();
}

async function startTutorial(mounted: MountedTree): Promise<void> {
  await press(findByTestID(mounted.container, 'tutorial-start-button'));
  await flush();
}

function boardCellSize(mounted: MountedTree, columns: number): number {
  const root = findByTestID(mounted.container, 'board-root');
  const width = styleOf(root).width;
  if (typeof width !== 'number') {
    throw new Error('Expected a numeric board width.');
  }
  return (width - 4) / columns;
}

function touchHistory(
  currentX: number,
  currentY: number,
  previousX: number,
  previousY: number,
  timestamp: number,
) {
  return {
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: timestamp,
    touchBank: [
      {
        touchActive: true,
        startPageX: previousX,
        startPageY: previousY,
        startTimeStamp: 1,
        currentPageX: currentX,
        currentPageY: currentY,
        currentTimeStamp: timestamp,
        previousPageX: previousX,
        previousPageY: previousY,
        previousTimeStamp: timestamp - 1,
      },
    ],
  };
}

async function placeRect(
  mounted: MountedTree,
  rect: { readonly row: number; readonly col: number; readonly width: number; readonly height: number },
  cellSize: number,
): Promise<void> {
  const surface = findByTestID(mounted.container, 'board-surface');
  const grant = surface.props.onResponderGrant as (event: unknown) => void;
  const move = surface.props.onResponderMove as (event: unknown) => void;
  const release = surface.props.onResponderRelease as (event: unknown) => void;
  const startX = (rect.col + 0.5) * cellSize;
  const startY = (rect.row + 0.5) * cellSize;
  const endX = (rect.col + rect.width - 0.5) * cellSize;
  const endY = (rect.row + rect.height - 0.5) * cellSize;

  await act(async () => {
    grant({
      nativeEvent: { locationX: startX, locationY: startY },
      touchHistory: touchHistory(startX, startY, startX, startY, 1),
    });
    move({
      nativeEvent: {},
      touchHistory: touchHistory(endX, endY, startX, startY, 2),
    });
    release({
      nativeEvent: {},
      touchHistory: touchHistory(endX, endY, startX, startY, 2),
    });
  });
}

describe('Classic tutorial entry', () => {
  it('shows the tutorial to an eligible new player when Classic is entered', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      expect(findByTestID(mounted.container, 'mode-classic-card')).toBeTruthy();
      expect(textsIn(mounted.container)).not.toContain('Welcome to Classic');

      await enterClassic(mounted);

      expect(findByTestID(mounted.container, 'tutorial-welcome')).toBeTruthy();
      expect(textsIn(mounted.container)).toContain('Welcome to Classic');
    } finally {
      mounted.unmount();
    }
  });

  it('hydrates settings before initializing Classic progress', async () => {
    const settingsRead = deferred<string | null>();
    const storage = new MemoryStorage();
    const originalGetItem = storage.getItem.bind(storage);
    storage.getItem = async (key) => {
      if (key === SETTINGS_KEY) {
        return settingsRead.promise;
      }
      return originalGetItem(key);
    };

    const mounted = await renderApp(storage);

    try {
      expect(findByTestID(mounted.container, 'app-loading-gate')).toBeTruthy();
      expect(storage.values.has(CLASSIC_PROGRESS_KEY)).toBe(false);

      settingsRead.resolve(null);
      await flush();

      // Settings resolved against a missing Classic progress key, so this is
      // eligible. Only now may the progress hook initialize and persist.
      expect(findByTestID(mounted.container, 'mode-classic-card')).toBeTruthy();
      expect(storage.values.has(CLASSIC_PROGRESS_KEY)).toBe(true);

      await enterClassic(mounted);
      expect(findByTestID(mounted.container, 'tutorial-welcome')).toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });

  it('shows the Endless tutorial to a new player who enters Endless first', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterEndless(mounted);

      expect(findByTestID(mounted.container, 'tutorial-welcome')).toBeTruthy();
      expect(textsIn(mounted.container)).toContain('Welcome to Endless Series');
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-game-screen'),
      ).toBeNull();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('goes straight to Endless when the tutorial was already completed', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(settingsRecord({ classicTutorialCompleted: true })),
    });
    const mounted = await renderApp(storage);

    try {
      const storedBeforeEndless = new Map(storage.values);
      await enterEndless(mounted);

      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
      expect(new Map(storage.values)).toEqual(storedBeforeEndless);
    } finally {
      mounted.unmount();
    }
  });

  it('does not show the tutorial to a returning player with Classic progress', async () => {
    const progressRaw = classicProgressRaw();
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: progressRaw,
    });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);

      // A returning player skips the tutorial but still sees how Classic
      // works once.
      expect(findByTestID(mounted.container, 'mode-intro-screen')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
      await press(findByTestID(mounted.container, 'mode-intro-continue-button'));
      await flush();

      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();
      // The returning-player inference is persisted so it cannot be re-derived
      // from progress on a later launch.
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toBe(progressRaw);
    } finally {
      mounted.unmount();
    }
  });

  it('waits for the initial settings decision to persist before mounting Classic progress', async () => {
    const initialWrite = deferred<void>();
    const storage = new MemoryStorage();
    const originalSetItem = storage.setItem.bind(storage);
    let writeStarted = false;
    storage.setItem = async (key, value) => {
      if (key === SETTINGS_KEY) {
        writeStarted = true;
        await initialWrite.promise;
      }
      await originalSetItem(key, value);
    };

    const mounted = await renderApp(storage);

    try {
      expect(findByTestID(mounted.container, 'app-loading-gate')).toBeTruthy();
      expect(writeStarted).toBe(true);
      // Classic progress must not mount, let alone persist, while the first-run
      // decision is still being written.
      expect(storage.values.has(CLASSIC_PROGRESS_KEY)).toBe(false);
      expect(storage.values.has(SETTINGS_KEY)).toBe(false);

      initialWrite.resolve(undefined);
      await flush();

      expect(findByTestID(mounted.container, 'mode-classic-card')).toBeTruthy();
      expect(storage.values.has(CLASSIC_PROGRESS_KEY)).toBe(true);
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      mounted.unmount();
      initialWrite.resolve(undefined);
    }
  });

  it('keeps a new player eligible after a relaunch before first Classic entry', async () => {
    const storage = new MemoryStorage();
    const first = await renderApp(storage);

    let progressAfterFirstLaunch: ClassicProgressRecord | null = null;
    try {
      // The first launch persists the eligible decision, then Classic progress
      // creates its initial record even though the player never entered Classic.
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
      progressAfterFirstLaunch = parseClassicProgress(
        storage.values.get(CLASSIC_PROGRESS_KEY) ?? null,
      );
      expect(progressAfterFirstLaunch).not.toBeNull();
    } finally {
      first.unmount();
    }

    const second = await renderApp(storage);

    try {
      await enterClassic(second);

      expect(findByTestID(second.container, 'tutorial-welcome')).toBeTruthy();
      expect(textsIn(second.container)).toContain('Welcome to Classic');
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null),
      ).toEqual(progressAfterFirstLaunch);
    } finally {
      second.unmount();
    }
  });

  it('falls back safely when the initial settings decision cannot be persisted', async () => {
    const storage = new MemoryStorage();
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = async (key, value) => {
      if (key === SETTINGS_KEY) {
        throw new Error('settings write failed');
      }
      await originalSetItem(key, value);
    };

    const mounted = await renderApp(storage);

    try {
      // A failed first write must not leave the launch gate up forever.
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'app-loading-gate'),
      ).toBeNull();
      expect(findByTestID(mounted.container, 'mode-classic-card')).toBeTruthy();
      expect(storage.values.has(SETTINGS_KEY)).toBe(false);

      await enterClassic(mounted);

      // The unresolved decision falls back to Level Select rather than showing
      // the tutorial without durable state.
      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
      expect(parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null)).not.toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('falls back to Level Select when settings are unavailable', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('settings read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);

      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });
});

describe('Classic tutorial persistence and navigation', () => {
  it('marks completion on Skip and proceeds to Level Select without touching progress', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      const progressBefore = parseClassicProgress(
        storage.values.get(CLASSIC_PROGRESS_KEY) ?? null,
      );

      await press(findByTestID(mounted.container, 'tutorial-skip-button'));
      await flush();

      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null),
      ).toEqual(progressBefore);
      expect(textsIn(mounted.container)).toContain('0 / 30 solved');
    } finally {
      mounted.unmount();
    }
  });

  it('does not mark completion when the tutorial is exited midway and restarts on re-entry', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      await startTutorial(mounted);
      await press(findByTestID(mounted.container, 'tutorial-exit-button'));
      await flush();

      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);

      await press(findByTestID(mounted.container, 'level-modes-button'));
      await flush();
      await enterClassic(mounted);

      expect(findByTestID(mounted.container, 'tutorial-welcome')).toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });

  it('completes after five placements, marks settings, and leaves Classic progress untouched', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      const progressBefore = parseClassicProgress(
        storage.values.get(CLASSIC_PROGRESS_KEY) ?? null,
      );
      await startTutorial(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      const rects = TUTORIAL_PUZZLE.solution;

      for (const rect of rects.slice(0, 4)) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();

      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tutorial-complete'),
      ).toBeNull();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);

      await placeRect(mounted, rects[4]!, cellSize);
      await flush();

      expect(findByTestID(mounted.container, 'tutorial-complete')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null),
      ).toEqual(progressBefore);
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null)
          ?.completedPuzzleIds,
      ).toHaveLength(0);

      await press(findByTestID(mounted.container, 'tutorial-continue-button'));
      await flush();

      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();
      expect(textsIn(mounted.container)).toContain('0 / 30 solved');
    } finally {
      mounted.unmount();
    }
  });

  it('replays from Settings and shows the tutorial on the next Classic entry', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(
        settingsRecord({ classicTutorialCompleted: true }),
      ),
    });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();

      await press(findByTestID(mounted.container, 'level-modes-button'));
      await flush();
      await press(findByTestID(mounted.container, 'mode-settings-button'));
      await flush();
      await press(findByTestID(mounted.container, 'settings-replay-tutorial-button'));
      await flush();
      await press(findByTestID(mounted.container, 'settings-back-button'));
      await flush();
      await enterClassic(mounted);

      expect(findByTestID(mounted.container, 'tutorial-welcome')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('shows the Endless Mode explanation after a replayed Classic tutorial', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(
        settingsRecord({ classicTutorialCompleted: true }),
      ),
    });
    const mounted = await renderApp(storage);

    try {
      await press(findByTestID(mounted.container, 'mode-settings-button'));
      await flush();
      await press(findByTestID(mounted.container, 'settings-replay-tutorial-button'));
      await flush();
      await press(findByTestID(mounted.container, 'settings-back-button'));
      await flush();

      await enterClassic(mounted);
      await startTutorial(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      for (const rect of TUTORIAL_PUZZLE.solution) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      await press(findByTestID(mounted.container, 'tutorial-continue-button'));
      await flush();
      await press(findByTestID(mounted.container, 'level-modes-button'));
      await flush();

      await enterEndless(mounted);
      expect(textsIn(findByTestID(mounted.container, 'mode-intro-card')).join(' ')).toContain(
        'Endless Mode',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('keeps Skip across a relaunch', async () => {
    const storage = new MemoryStorage();
    const first = await renderApp(storage);
    let progressBefore: ClassicProgressRecord | null = null;

    try {
      await enterClassic(first);
      progressBefore = parseClassicProgress(
        storage.values.get(CLASSIC_PROGRESS_KEY) ?? null,
      );
      await press(findByTestID(first.container, 'tutorial-skip-button'));
      await flush();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
    } finally {
      first.unmount();
    }

    const second = await renderApp(storage);

    try {
      await enterClassic(second);

      expect(findByTestID(second.container, 'level-progress-track')).toBeTruthy();
      expect(
        findNode(second.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null),
      ).toEqual(progressBefore);
    } finally {
      second.unmount();
    }
  });

  it('keeps completion across a relaunch', async () => {
    const storage = new MemoryStorage();
    const first = await renderApp(storage);
    let progressBefore: ClassicProgressRecord | null = null;

    try {
      await enterClassic(first);
      progressBefore = parseClassicProgress(
        storage.values.get(CLASSIC_PROGRESS_KEY) ?? null,
      );
      await startTutorial(first);
      const cellSize = boardCellSize(first, TUTORIAL_PUZZLE.width);
      for (const rect of TUTORIAL_PUZZLE.solution) {
        await placeRect(first, rect, cellSize);
      }
      await flush();

      expect(findByTestID(first.container, 'tutorial-complete')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
    } finally {
      first.unmount();
    }

    const second = await renderApp(storage);

    try {
      await enterClassic(second);

      expect(findByTestID(second.container, 'level-progress-track')).toBeTruthy();
      expect(
        findNode(second.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null),
      ).toEqual(progressBefore);
    } finally {
      second.unmount();
    }
  });

  it('restarts at Welcome after a relaunch when exited midway', async () => {
    const storage = new MemoryStorage();
    const first = await renderApp(storage);

    try {
      await enterClassic(first);
      await startTutorial(first);
      await press(findByTestID(first.container, 'tutorial-exit-button'));
      await flush();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      first.unmount();
    }

    const second = await renderApp(storage);

    try {
      await enterClassic(second);
      expect(findByTestID(second.container, 'tutorial-welcome')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      second.unmount();
    }
  });

  it('keeps a Settings replay across a relaunch', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(
        settingsRecord({ classicTutorialCompleted: true }),
      ),
    });
    const first = await renderApp(storage);

    try {
      await press(findByTestID(first.container, 'mode-settings-button'));
      await flush();
      await press(findByTestID(first.container, 'settings-replay-tutorial-button'));
      await flush();
      await press(findByTestID(first.container, 'settings-back-button'));
      await flush();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      first.unmount();
    }

    const second = await renderApp(storage);

    try {
      await enterClassic(second);
      expect(findByTestID(second.container, 'tutorial-welcome')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      second.unmount();
    }
  });
});

describe('Endless tutorial navigation', () => {
  it('marks completion on Skip, starts Endless, and is not shown again in Classic', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterEndless(mounted);
      await press(findByTestID(mounted.container, 'tutorial-skip-button'));
      await flush();

      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(savedSettings(storage).seenModeIntros).toEqual({ classic: false, endless: true });
    } finally {
      mounted.unmount();
    }

    const relaunched = await renderApp(storage);
    try {
      await enterClassic(relaunched);
      expect(
        findNode(relaunched.container, (node) => node.props.testID === 'tutorial-welcome'),
      ).toBeNull();
      // Classic still explains itself on its first visit.
      expect(textsIn(findByTestID(relaunched.container, 'mode-intro-card')).join(' ')).toContain(
        'Classic Mode',
      );
      await press(findByTestID(relaunched.container, 'mode-intro-continue-button'));
      await flush();
      expect(findByTestID(relaunched.container, 'level-progress-track')).toBeTruthy();
      expect(savedSettings(storage).seenModeIntros).toEqual({ classic: true, endless: true });
    } finally {
      relaunched.unmount();
    }
  });

  it('shows the Endless Mode explanation after a Classic tutorial, only once', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      await startTutorial(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      for (const rect of TUTORIAL_PUZZLE.solution) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      const complete = textsIn(findByTestID(mounted.container, 'tutorial-complete')).join(' ');
      expect(complete).toContain('Classic Mode');
      expect(complete).toContain('lowers your stars');
      expect(complete).not.toContain('Warm-up');
      await press(findByTestID(mounted.container, 'tutorial-continue-button'));
      await flush();
      expect(findByTestID(mounted.container, 'level-progress-track')).toBeTruthy();

      await press(findByTestID(mounted.container, 'level-modes-button'));
      await flush();
      await enterEndless(mounted);
      const intro = textsIn(findByTestID(mounted.container, 'mode-intro-card')).join(' ');
      expect(intro).toContain('Endless Mode');
      expect(intro).toContain('-100');
      await press(findByTestID(mounted.container, 'mode-intro-continue-button'));
      await flush();
      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(savedSettings(storage).seenModeIntros).toEqual({ classic: true, endless: true });
    } finally {
      mounted.unmount();
    }

    const relaunched = await renderApp(storage);
    try {
      await enterEndless(relaunched);
      expect(findByTestID(relaunched.container, 'endless-game-screen')).toBeTruthy();
      expect(
        findNode(relaunched.container, (node) => node.props.testID === 'mode-intro-screen'),
      ).toBeNull();
    } finally {
      relaunched.unmount();
    }
  });

  it('starts Endless without marking completion when exited midway', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterEndless(mounted);
      await startTutorial(mounted);
      expect(textsIn(mounted.container)).toContain('Endless Series tutorial');

      await press(findByTestID(mounted.container, 'tutorial-exit-button'));
      await flush();

      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('explains the timer after five placements and continues to Endless', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderApp(storage);

    try {
      await enterEndless(mounted);
      await startTutorial(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      for (const rect of TUTORIAL_PUZZLE.solution) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();

      expect(findByTestID(mounted.container, 'tutorial-complete')).toBeTruthy();
      expect(savedSettings(storage).classicTutorialCompleted).toBe(true);
      expect(textsIn(mounted.container)).toContain('Start playing');

      await press(findByTestID(mounted.container, 'tutorial-continue-button'));
      await flush();

      expect(findByTestID(mounted.container, 'endless-game-screen')).toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });
});
