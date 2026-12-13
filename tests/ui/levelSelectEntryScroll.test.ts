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
import { PUZZLES } from '../../src/data';
import type { Puzzle } from '../../src/domain/types';
import {
  SETTINGS_KEY,
  parseSettings,
  serializeSettings,
} from '../../src/settings/settings';
import {
  CLASSIC_PROGRESS_KEY,
  parseClassicProgress,
  serializeClassicProgress,
} from '../../src/storage/classicProgress';
import { PERSONAL_BEST_KEY } from '../../src/storage/personalBest';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  findByTestID,
  findNode,
  press,
  renderTree,
  styleOf,
  type MountedTree,
} from '../support/testRenderer';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly readKeys = new Set<string>();
  readonly writeKeys = new Set<string>();

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    this.readKeys.add(key);
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.writeKeys.add(key);
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.writeKeys.add(key);
    this.values.delete(key);
  }
}

function settingsRaw(classicTutorialCompleted = true): string {
  return serializeSettings({
    version: 1,
    hapticsEnabled: true,
    soundEnabled: true,
    classicTutorialCompleted,
    language: null,
    theme: 'dark',
    seenModeIntros: { classic: true, endless: true },
  });
}

function progressRaw(unlockedCount: number, completedCount: number): string {
  return serializeClassicProgress({
    version: 1,
    unlockedPuzzleIds: PUZZLES.slice(0, unlockedCount).map((puzzle) => puzzle.id),
    completedPuzzleIds: PUZZLES.slice(0, completedCount).map((puzzle) => puzzle.id),
    bestStarsByPuzzleId: {},
  });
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

async function enterClassic(mounted: MountedTree): Promise<void> {
  await press(findByTestID(mounted.container, 'mode-classic-card'));
  await flush();
}

function scrollerOffset(mounted: MountedTree): number {
  const contentOffset = findByTestID(mounted.container, 'level-grid-scroller').props
    .contentOffset as { x: number; y: number };
  return contentOffset.y;
}

function tile(mounted: MountedTree, levelNumber: number) {
  return findByTestID(mounted.container, `level-tile-${levelNumber}`);
}

function isCurrent(tileNode: ReturnType<typeof tile>): boolean {
  return (
    findNode(tileNode, (node) => node.props.testID === 'level-current-accent') !== null
  );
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
  rect: {
    readonly row: number;
    readonly col: number;
    readonly width: number;
    readonly height: number;
  },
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

async function solvePuzzle(mounted: MountedTree, puzzle: Puzzle): Promise<void> {
  const cellSize = boardCellSize(mounted, puzzle.width);
  for (const rect of puzzle.solution) {
    await placeRect(mounted, rect, cellSize);
  }
}

describe('Classic Level Select entry positioning', () => {
  it('shows the first window for a first-time player', async () => {
    const storage = new MemoryStorage({ [SETTINGS_KEY]: settingsRaw() });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);

      expect(scrollerOffset(mounted)).toBe(0);
      expect(tile(mounted, 1).props.accessibilityLabel).toBe('Level 1, unlocked');
      expect(tile(mounted, 2).props.accessibilityLabel).toBe('Level 2, locked');
      expect(isCurrent(tile(mounted, 1))).toBe(true);
    } finally {
      mounted.unmount();
    }
  });

  it('positions next level 13 in the top row from persisted progress', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: settingsRaw(),
      [CLASSIC_PROGRESS_KEY]: progressRaw(13, 12),
    });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);

      expect(scrollerOffset(mounted)).toBe(332);
      expect(isCurrent(tile(mounted, 13))).toBe(true);
      expect(tile(mounted, 12).props.accessibilityLabel).toBe('Level 12, completed');
      expect(tile(mounted, 14).props.accessibilityLabel).toBe('Level 14, locked');

      // Settings and progress semantics are unchanged by positioning.
      expect(parseSettings(storage.values.get(SETTINGS_KEY) ?? null)?.classicTutorialCompleted).toBe(
        true,
      );
      expect(
        parseClassicProgress(storage.values.get(CLASSIC_PROGRESS_KEY) ?? null)?.completedPuzzleIds,
      ).toEqual(PUZZLES.slice(0, 12).map((puzzle) => puzzle.id));
    } finally {
      mounted.unmount();
    }
  });

  it('recalculates the window when Classic is re-entered', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: settingsRaw(),
      [CLASSIC_PROGRESS_KEY]: progressRaw(13, 12),
    });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      expect(scrollerOffset(mounted)).toBe(332);

      await press(findByTestID(mounted.container, 'level-modes-button'));
      await flush();
      await enterClassic(mounted);

      expect(scrollerOffset(mounted)).toBe(332);
      expect(isCurrent(tile(mounted, 13))).toBe(true);
    } finally {
      mounted.unmount();
    }
  });

  it('shows the next level row after completing a level and returning', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: settingsRaw(),
      [CLASSIC_PROGRESS_KEY]: progressRaw(3, 2),
    });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);
      expect(scrollerOffset(mounted)).toBe(0);
      expect(tile(mounted, 3).props.accessibilityLabel).toBe('Level 3, unlocked');

      await press(tile(mounted, 3));
      await flush();

      await solvePuzzle(mounted, PUZZLES[2]!);
      await flush();

      await press(findByTestID(mounted.container, 'completion-levels-button'));
      await flush();

      expect(scrollerOffset(mounted)).toBe(83);
      expect(tile(mounted, 3).props.accessibilityLabel).toContain('Level 3, completed');
      expect(tile(mounted, 4).props.accessibilityLabel).toBe('Level 4, unlocked');
      expect(isCurrent(tile(mounted, 4))).toBe(true);
    } finally {
      mounted.unmount();
    }
  });

  it('reads and writes no Endless storage while positioning', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: settingsRaw(),
      [CLASSIC_PROGRESS_KEY]: progressRaw(13, 12),
    });
    const mounted = await renderApp(storage);

    try {
      await enterClassic(mounted);

      expect(storage.readKeys.has(PERSONAL_BEST_KEY)).toBe(false);
      expect(storage.writeKeys.has(PERSONAL_BEST_KEY)).toBe(false);
    } finally {
      mounted.unmount();
    }
  });
});
