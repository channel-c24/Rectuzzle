import * as React from 'react';
import { act } from 'react';

import { PUZZLES } from '../../src/data';
import type { Puzzle } from '../../src/domain/types';
import {
  LEVEL_TILE_SIZE,
  LevelSelectScreen,
  levelGridInitialScrollOffset,
  levelGridMaxScrollOffset,
  levelGridRowCount,
  levelGridRowStep,
  levelGridStartRow,
  nextPlayableLevelNumber,
  scrollLevelGridToOffset,
} from '../../src/ui/LevelSelectScreen';
import {
  findByTestID,
  findNode,
  findNodes,
  renderTree,
  styleOf,
  type MountedTree,
  type RendererNode,
} from '../support/testRenderer';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const FULL_LEVEL_COUNT = PUZZLES.length;
const ROW_STEP = levelGridRowStep();
const MAX_OFFSET = levelGridMaxScrollOffset(levelGridRowCount(FULL_LEVEL_COUNT));

function completedPrefix(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

function completedSet(count: number): Set<number> {
  return new Set(completedPrefix(count));
}

interface RenderOptions {
  readonly levels?: readonly Puzzle[];
  readonly unlockedCount: number;
  readonly completedIndices?: readonly number[];
}

async function renderScreen({
  levels = PUZZLES,
  unlockedCount,
  completedIndices = [],
}: RenderOptions): Promise<MountedTree> {
  return renderTree(
    React.createElement(LevelSelectScreen, {
      levels,
      unlockedCount,
      completedIndices,
      bestStarsByPuzzleId: {},
      onSelectLevel: () => undefined,
      onBackToModes: () => undefined,
    }),
  );
}

function scroller(mounted: MountedTree): RendererNode {
  return findByTestID(mounted.container, 'level-grid-scroller');
}

function contentOffset(mounted: MountedTree): { x: number; y: number } {
  return scroller(mounted).props.contentOffset as { x: number; y: number };
}

function offsetY(mounted: MountedTree): number {
  return contentOffset(mounted).y;
}

function visibleWindow(offset: number): { start: number; end: number } {
  const topRow = Math.round(offset / ROW_STEP);
  const start = topRow * 3 + 1;
  return { start, end: Math.min(start + 8, FULL_LEVEL_COUNT) };
}

interface ProgressHarnessHandle {
  update: (unlockedCount: number, completedIndices: readonly number[]) => void;
}

/** Mirrors the App: a fresh mount receives the latest progress as props. */
function ProgressHarness({
  handle,
  initialUnlockedCount,
  initialCompletedIndices = [],
}: {
  readonly handle: ProgressHarnessHandle;
  readonly initialUnlockedCount: number;
  readonly initialCompletedIndices?: readonly number[];
}) {
  const [state, setState] = React.useState({
    unlockedCount: initialUnlockedCount,
    completedIndices: initialCompletedIndices,
  });

  handle.update = (unlockedCount, completedIndices) => {
    setState({ unlockedCount, completedIndices });
  };

  return React.createElement(LevelSelectScreen, {
    levels: PUZZLES,
    unlockedCount: state.unlockedCount,
    completedIndices: state.completedIndices,
    bestStarsByPuzzleId: {},
    onSelectLevel: () => undefined,
    onBackToModes: () => undefined,
  });
}

describe('nextPlayableLevelNumber', () => {
  it('returns the unlocked frontier for normal progression', () => {
    const cases: readonly (readonly [number, number])[] = [
      [1, 0],
      [5, 4],
      [12, 11],
      [13, 12],
      [17, 16],
      [25, 24],
      [28, 27],
      [30, 29],
    ];

    for (const [unlockedCount, completedCount] of cases) {
      expect(
        nextPlayableLevelNumber(unlockedCount, completedSet(completedCount), FULL_LEVEL_COUNT),
      ).toBe(unlockedCount);
    }
  });

  it('returns the final level when every level is completed', () => {
    expect(nextPlayableLevelNumber(30, completedSet(30), 30)).toBe(30);
  });

  it('falls back to the first incomplete unlocked level when the frontier is completed', () => {
    // Frontier index 14 is completed while earlier levels are not.
    expect(nextPlayableLevelNumber(15, new Set([14]), 30)).toBe(1);
    // Frontier index 15 is not completed, so the normal frontier rule applies.
    expect(nextPlayableLevelNumber(16, new Set([14]), 30)).toBe(16);
  });

  it('handles non-contiguous completed indices', () => {
    expect(nextPlayableLevelNumber(20, new Set([2, 9, 18]), 30)).toBe(20);
    expect(nextPlayableLevelNumber(19, new Set([0, 1, 2, 9, 18]), 30)).toBe(4);
  });

  it('falls back to level 1 for invalid unlocked counts and clamps oversized ones', () => {
    expect(nextPlayableLevelNumber(0, new Set(), 30)).toBe(1);
    expect(nextPlayableLevelNumber(-4, new Set(), 30)).toBe(1);
    expect(nextPlayableLevelNumber(Number.NaN, new Set(), 30)).toBe(1);
    expect(nextPlayableLevelNumber(Number.POSITIVE_INFINITY, new Set(), 30)).toBe(1);
    expect(nextPlayableLevelNumber(99, new Set(), 30)).toBe(30);
  });

  it('reports no playable level for an empty catalog', () => {
    expect(nextPlayableLevelNumber(1, new Set(), 0)).toBe(0);
    expect(nextPlayableLevelNumber(1, new Set(), Number.NaN)).toBe(0);
  });
});

describe('levelGridStartRow', () => {
  it('starts at the row containing the next playable level', () => {
    const cases: readonly (readonly [number, number])[] = [
      [1, 0],
      [5, 1],
      [12, 3],
      [13, 4],
      [17, 5],
    ];

    for (const [nextLevel, expectedRow] of cases) {
      expect(levelGridStartRow(nextLevel, FULL_LEVEL_COUNT)).toBe(expectedRow);
    }
  });

  it('clamps the final window to the last complete three-row window', () => {
    for (const nextLevel of [25, 28, 30]) {
      expect(levelGridStartRow(nextLevel, FULL_LEVEL_COUNT)).toBe(7);
    }
  });

  it('returns the first row for short and empty catalogs', () => {
    expect(levelGridStartRow(1, 9)).toBe(0);
    expect(levelGridStartRow(1, 6)).toBe(0);
    expect(levelGridStartRow(1, 0)).toBe(0);
  });

  it('normalizes invalid input safely', () => {
    expect(levelGridStartRow(Number.NaN, FULL_LEVEL_COUNT)).toBe(0);
    expect(levelGridStartRow(0, FULL_LEVEL_COUNT)).toBe(0);
    expect(levelGridStartRow(-3, FULL_LEVEL_COUNT)).toBe(0);
    expect(levelGridStartRow(999, FULL_LEVEL_COUNT)).toBe(7);
    expect(levelGridStartRow(1, Number.NaN)).toBe(0);
  });
});

describe('levelGridInitialScrollOffset', () => {
  it('maps the start row to a whole number of row steps', () => {
    expect(levelGridInitialScrollOffset(1, FULL_LEVEL_COUNT)).toBe(0);
    expect(levelGridInitialScrollOffset(5, FULL_LEVEL_COUNT)).toBe(83);
    expect(levelGridInitialScrollOffset(12, FULL_LEVEL_COUNT)).toBe(249);
    expect(levelGridInitialScrollOffset(13, FULL_LEVEL_COUNT)).toBe(332);
    expect(levelGridInitialScrollOffset(17, FULL_LEVEL_COUNT)).toBe(415);
    expect(levelGridInitialScrollOffset(25, FULL_LEVEL_COUNT)).toBe(581);
    expect(levelGridInitialScrollOffset(28, FULL_LEVEL_COUNT)).toBe(581);
    expect(levelGridInitialScrollOffset(30, FULL_LEVEL_COUNT)).toBe(581);
  });

  it('uses the provided tile size', () => {
    expect(levelGridInitialScrollOffset(13, FULL_LEVEL_COUNT, 64)).toBe(304);
  });

  it('never exceeds the reachable scroll range', () => {
    for (let nextLevel = 1; nextLevel <= FULL_LEVEL_COUNT; nextLevel += 1) {
      const offset = levelGridInitialScrollOffset(nextLevel, FULL_LEVEL_COUNT);

      expect(offset % ROW_STEP).toBe(0);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThanOrEqual(MAX_OFFSET);
    }
  });

  it('returns 0 for an empty catalog', () => {
    expect(levelGridInitialScrollOffset(1, 0)).toBe(0);
  });
});

describe('Level Select initial viewport', () => {
  function assertOffset(unlockedCount: number, completedCount: number, expected: number) {
    return async () => {
      const mounted = await renderScreen({
        unlockedCount,
        completedIndices: completedPrefix(completedCount),
      });

      try {
        expect(contentOffset(mounted)).toEqual({ x: 0, y: expected });
      } finally {
        mounted.unmount();
      }
    };
  }

  it('starts a first-time player at the first row', assertOffset(1, 0, 0));
  it('starts next level 5 at offset 83', assertOffset(5, 4, 83));
  it('starts next level 12 at offset 249', assertOffset(12, 11, 249));
  it('starts next level 13 at offset 332', assertOffset(13, 12, 332));
  it('starts next level 17 at offset 415', assertOffset(17, 16, 415));
  it('clamps next level 25 to offset 581', assertOffset(25, 24, 581));
  it('clamps next level 28 to offset 581', assertOffset(28, 27, 581));
  it('clamps next level 30 to offset 581', assertOffset(30, 29, 581));

  it('shows the expected consecutive window with the next level in view', async () => {
    const cases: readonly (readonly [number, number, number, number])[] = [
      [1, 0, 1, 9],
      [5, 4, 4, 12],
      [12, 11, 10, 18],
      [13, 12, 13, 21],
      [17, 16, 16, 24],
      [25, 24, 22, 30],
      [30, 29, 22, 30],
    ];

    for (const [unlockedCount, completedCount, start, end] of cases) {
      const mounted = await renderScreen({
        unlockedCount,
        completedIndices: completedPrefix(completedCount),
      });

      try {
        expect(visibleWindow(offsetY(mounted))).toEqual({ start, end });
        expect(unlockedCount).toBeGreaterThanOrEqual(start);
        expect(unlockedCount).toBeLessThanOrEqual(end);
      } finally {
        mounted.unmount();
      }
    }
  });

  it('puts the next level in the top row except when the final window is clamped', async () => {
    const cases: readonly (readonly [number, number])[] = [
      [1, 0],
      [5, 4],
      [12, 11],
      [13, 12],
      [17, 16],
    ];

    for (const [unlockedCount, completedCount] of cases) {
      const mounted = await renderScreen({
        unlockedCount,
        completedIndices: completedPrefix(completedCount),
      });

      try {
        const topRow = Math.round(offsetY(mounted) / ROW_STEP);
        expect(topRow).toBe(Math.floor((unlockedCount - 1) / 3));
      } finally {
        mounted.unmount();
      }
    }
  });

  it('shows the final window when every level is completed', async () => {
    const mounted = await renderScreen({
      unlockedCount: FULL_LEVEL_COUNT,
      completedIndices: completedPrefix(FULL_LEVEL_COUNT),
    });

    try {
      expect(contentOffset(mounted)).toEqual({ x: 0, y: 581 });
      expect(visibleWindow(offsetY(mounted))).toEqual({ start: 22, end: 30 });
    } finally {
      mounted.unmount();
    }
  });

  it('keeps every tile in catalog order and the existing grid metrics', async () => {
    const mounted = await renderScreen({
      unlockedCount: FULL_LEVEL_COUNT,
      completedIndices: completedPrefix(FULL_LEVEL_COUNT),
    });

    try {
      const tiles = findNodes(
        mounted.container,
        (node) =>
          typeof node.props.testID === 'string' && /^level-tile-\d+$/.test(node.props.testID),
      );

      expect(tiles.map((node) => node.props.testID)).toEqual(
        PUZZLES.map((_, index) => `level-tile-${index + 1}`),
      );

      const firstTile = styleOf(findByTestID(mounted.container, 'level-tile-1'));
      expect(firstTile.width).toBe(LEVEL_TILE_SIZE);
      expect(firstTile.height).toBe(LEVEL_TILE_SIZE);

      const grid = scroller(mounted);
      expect(grid.props.snapToInterval).toBe(ROW_STEP);
      expect(grid.props.snapToAlignment).toBe('start');
      expect(grid.props.scrollEnabled).toBe(true);
    } finally {
      mounted.unmount();
    }
  });

  it('stays at the top for empty and short catalogs', async () => {
    const empty = await renderScreen({ levels: [], unlockedCount: 1 });

    try {
      expect(contentOffset(empty)).toEqual({ x: 0, y: 0 });
      expect(scroller(empty).props.scrollEnabled).toBe(false);
    } finally {
      empty.unmount();
    }

    const short = await renderScreen({ levels: PUZZLES.slice(0, 6), unlockedCount: 1 });

    try {
      expect(contentOffset(short)).toEqual({ x: 0, y: 0 });
      expect(scroller(short).props.scrollEnabled).toBe(false);
    } finally {
      short.unmount();
    }
  });
});

describe('Level Select dynamic positioning', () => {
  it('repositions when hydrated progress arrives before interaction', async () => {
    const handle: ProgressHarnessHandle = { update: () => undefined };
    const mounted = await renderTree(
      React.createElement(ProgressHarness, {
        handle,
        initialUnlockedCount: 1,
        initialCompletedIndices: [],
      }),
    );

    try {
      expect(offsetY(mounted)).toBe(0);

      await act(async () => {
        handle.update(13, completedPrefix(12));
      });

      // The renderer has no native scroll responder, so the non-animated
      // `scrollTo` effect is covered by the scrollLevelGridToOffset tests below.
      expect(offsetY(mounted)).toBe(332);
    } finally {
      mounted.unmount();
    }
  });

  it('freezes the offset after a manual drag and ignores later progress changes', async () => {
    const handle: ProgressHarnessHandle = { update: () => undefined };
    const mounted = await renderTree(
      React.createElement(ProgressHarness, {
        handle,
        initialUnlockedCount: 13,
        initialCompletedIndices: completedPrefix(12),
      }),
    );

    try {
      expect(offsetY(mounted)).toBe(332);

      await act(async () => {
        const beginDrag = scroller(mounted).props.onScrollBeginDrag as (
          event: unknown,
        ) => void;
        beginDrag({ nativeEvent: {} });
      });

      await act(async () => {
        handle.update(25, completedPrefix(24));
      });

      expect(offsetY(mounted)).toBe(332);
    } finally {
      mounted.unmount();
    }
  });

  it('repositions when progress changes without a manual drag', async () => {
    const handle: ProgressHarnessHandle = { update: () => undefined };
    const mounted = await renderTree(
      React.createElement(ProgressHarness, {
        handle,
        initialUnlockedCount: 13,
        initialCompletedIndices: completedPrefix(12),
      }),
    );

    try {
      expect(offsetY(mounted)).toBe(332);

      await act(async () => {
        handle.update(25, completedPrefix(24));
      });

      expect(offsetY(mounted)).toBe(581);
    } finally {
      mounted.unmount();
    }
  });

  it('uses the latest progress when the screen is freshly mounted', async () => {
    const first = await renderScreen({
      unlockedCount: 13,
      completedIndices: completedPrefix(12),
    });

    try {
      expect(offsetY(first)).toBe(332);
    } finally {
      first.unmount();
    }

    const second = await renderScreen({
      unlockedCount: 25,
      completedIndices: completedPrefix(24),
    });

    try {
      expect(offsetY(second)).toBe(581);
      // Only one current tile exists, and it is the next playable level.
      expect(
        findNode(
          findByTestID(second.container, 'level-tile-25'),
          (node) => node.props.testID === 'level-current-accent',
        ),
      ).not.toBeNull();
    } finally {
      second.unmount();
    }
  });

  it('does not call scrollTo for the natural zero offset', async () => {
    const mounted = await renderScreen({ unlockedCount: 1, completedIndices: [] });

    try {
      expect(offsetY(mounted)).toBe(0);
    } finally {
      mounted.unmount();
    }
  });
});

describe('scrollLevelGridToOffset', () => {
  it('scrolls without animation to the requested row offset', () => {
    const handle = { scrollTo: jest.fn() };

    scrollLevelGridToOffset(handle, 332);

    expect(handle.scrollTo).toHaveBeenCalledTimes(1);
    expect(handle.scrollTo).toHaveBeenCalledWith({ x: 0, y: 332, animated: false });
  });

  it('skips the redundant scroll at the natural zero offset', () => {
    const handle = { scrollTo: jest.fn() };

    scrollLevelGridToOffset(handle, 0);
    scrollLevelGridToOffset(handle, -20);

    expect(handle.scrollTo).not.toHaveBeenCalled();
  });

  it('tolerates a missing scroll handle', () => {
    expect(() => scrollLevelGridToOffset(null, 332)).not.toThrow();
    expect(() => scrollLevelGridToOffset({}, 332)).not.toThrow();
  });
});
