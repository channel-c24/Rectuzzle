import * as React from 'react';

import { PUZZLES } from '../../src/data';
import {
  LEVEL_GRID_COLUMNS,
  LEVEL_GRID_VISIBLE_ROWS,
  LEVEL_TILE_GAP,
  LEVEL_TILE_SIZE,
  LevelSelectScreen,
  levelGridContentHeight,
  levelGridInitialScrollOffset,
  levelGridMaxScrollOffset,
  levelGridRowCount,
  levelGridRowStep,
  levelGridScrollProps,
  levelGridTileSize,
  levelGridViewportHeight,
  levelGridWidth,
} from '../../src/ui/LevelSelectScreen';
import { findByTestID, renderTree } from '../support/testRenderer';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function renderLevels(): string {
  return renderToStaticMarkup(
    React.createElement(LevelSelectScreen, {
      levels: PUZZLES,
      unlockedCount: PUZZLES.length,
      completedIndices: [],
      bestStarsByPuzzleId: {},
      onSelectLevel: () => undefined,
      onBackToModes: () => undefined,
    }),
  );
}

describe('level grid metrics', () => {
  it('lays out three columns and three visible rows from the tile metrics', () => {
    expect(LEVEL_GRID_COLUMNS).toBe(3);
    expect(LEVEL_GRID_VISIBLE_ROWS).toBe(3);
    expect(LEVEL_TILE_SIZE).toBe(71);
    expect(LEVEL_TILE_GAP).toBe(12);

    expect(levelGridRowStep()).toBe(83);
    expect(levelGridWidth()).toBe(237);
  });

  it('sizes the viewport to exactly three complete rows', () => {
    expect(levelGridViewportHeight(10)).toBe(237);
    expect(levelGridViewportHeight(3)).toBe(237);
    expect(levelGridViewportHeight(10)).toBe(levelGridContentHeight(3));
  });

  it('shrinks the viewport with short content so no blank space is reserved', () => {
    expect(levelGridViewportHeight(2)).toBe(154);
    expect(levelGridViewportHeight(1)).toBe(71);
    expect(levelGridViewportHeight(0)).toBe(0);
    expect(levelGridContentHeight(2)).toBe(154);
    expect(levelGridContentHeight(0)).toBe(0);
  });

  it('still derives the previous 64px layout when asked for it', () => {
    expect(levelGridRowStep(64)).toBe(76);
    expect(levelGridWidth(64)).toBe(216);
    expect(levelGridViewportHeight(10, 64)).toBe(216);
  });

  it('counts a partial final row', () => {
    expect(levelGridRowCount(0)).toBe(0);
    expect(levelGridRowCount(1)).toBe(1);
    expect(levelGridRowCount(3)).toBe(1);
    expect(levelGridRowCount(4)).toBe(2);
    expect(levelGridRowCount(PUZZLES.length)).toBe(Math.ceil(PUZZLES.length / 3));
  });
});

describe('responsive tile sizing', () => {
  it('uses the full enlarged size on typical and large screens', () => {
    // 320x568 phone: 288px usable width and 368px usable height.
    expect(levelGridTileSize(288, 368)).toBe(71);
    expect(levelGridTileSize(343, 467)).toBe(71);
    expect(levelGridTileSize(1024, 900)).toBe(71);
  });

  it('shrinks to the largest safe size on constrained windows', () => {
    // Height-limited and width-limited cases.
    expect(levelGridTileSize(240, 212)).toBe(62);
    expect(levelGridTileSize(180, 400)).toBe(52);
  });

  it('keeps three complete columns and rows inside the available space', () => {
    const samples: readonly (readonly [number, number])[] = [
      [288, 368],
      [343, 467],
      [240, 212],
      [180, 400],
      [1024, 900],
    ];

    for (const [availableWidth, availableHeight] of samples) {
      const tileSize = levelGridTileSize(availableWidth, availableHeight);

      expect(tileSize).toBeGreaterThan(0);
      expect(levelGridWidth(tileSize)).toBe(3 * tileSize + 2 * LEVEL_TILE_GAP);
      expect(levelGridViewportHeight(3, tileSize)).toBe(3 * tileSize + 2 * LEVEL_TILE_GAP);
      expect(levelGridWidth(tileSize)).toBeLessThanOrEqual(availableWidth);
      expect(levelGridViewportHeight(3, tileSize)).toBeLessThanOrEqual(availableHeight);
    }
  });
});

describe('level grid scroll range', () => {
  it('stops at the last complete row for the full level list', () => {
    const rows = levelGridRowCount(PUZZLES.length);

    expect(rows).toBe(10);
    expect(levelGridContentHeight(10)).toBe(818);
    expect(levelGridMaxScrollOffset(rows)).toBe(581);
    expect(levelGridMaxScrollOffset(rows) % levelGridRowStep()).toBe(0);
  });

  it('always lands the final row on the viewport edge', () => {
    for (let rows = 3; rows <= 16; rows += 1) {
      const maxOffset = levelGridMaxScrollOffset(rows);

      expect(maxOffset).toBe((rows - LEVEL_GRID_VISIBLE_ROWS) * levelGridRowStep());
      expect(maxOffset % levelGridRowStep()).toBe(0);
    }
  });

  it('does not scroll when every row already fits', () => {
    expect(levelGridMaxScrollOffset(0)).toBe(0);
    expect(levelGridMaxScrollOffset(1)).toBe(0);
    expect(levelGridMaxScrollOffset(2)).toBe(0);
    expect(levelGridMaxScrollOffset(3)).toBe(0);
  });
});

describe('level grid row snapping', () => {
  const rows = levelGridRowCount(PUZZLES.length);

  it('uses a row interval, not the viewport height, so momentum can cross rows', () => {
    const props = levelGridScrollProps(PUZZLES.length);

    expect(props).toEqual({
      snapToInterval: 83,
      snapToAlignment: 'start',
      decelerationRate: 'fast',
      scrollEnabled: true,
    });
    expect(props.snapToInterval).not.toBe(levelGridViewportHeight(rows));
    expect('disableIntervalMomentum' in props).toBe(false);
  });

  it('disables scrolling only when the content fits in three rows', () => {
    expect(levelGridScrollProps(9).scrollEnabled).toBe(false);
    expect(levelGridScrollProps(8).scrollEnabled).toBe(false);
    expect(levelGridScrollProps(0).scrollEnabled).toBe(false);
    expect(levelGridScrollProps(10).scrollEnabled).toBe(true);
  });
});

describe('Level Select scrolling render', () => {
  it('keeps every tile, level number and the fixed Modes button', () => {
    const html = renderLevels();

    expect(html).toContain('Select a Level');
    expect(html).toContain(`0 / ${PUZZLES.length} solved`);
    expect(html).toContain('Level 1, unlocked');
    expect(html).toContain(`Level ${PUZZLES.length}, unlocked`);
    expect(countOccurrences(html, 'accessibilityRole="button"')).toBe(PUZZLES.length + 1);
  });

  it('preserves the tile stagger and touchability', () => {
    const html = renderLevels();

    expect(countOccurrences(html, 'opacity:0')).toBe(PUZZLES.length);
    expect(html).not.toContain('pointer-events:none');
  });

  it('positions the full catalog at the clamped final window', async () => {
    // unlockedCount 30 with no completed levels means the next playable level
    // is the last level, so the window clamps to rows 7-9 (levels 22-30).
    const mounted = await renderTree(
      React.createElement(LevelSelectScreen, {
        levels: PUZZLES,
        unlockedCount: PUZZLES.length,
        completedIndices: [],
        bestStarsByPuzzleId: {},
        onSelectLevel: () => undefined,
        onBackToModes: () => undefined,
      }),
    );

    try {
      expect(
        findByTestID(mounted.container, 'level-grid-scroller').props.contentOffset,
      ).toEqual({ x: 0, y: 581 });
      expect(levelGridInitialScrollOffset(PUZZLES.length, PUZZLES.length)).toBe(581);
    } finally {
      mounted.unmount();
    }
  });
});
