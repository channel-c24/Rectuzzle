import * as React from 'react';
import { act } from 'react';

import { PUZZLES } from '../../src/data';
import {
  LEVEL_GRID_COLUMNS,
  LEVEL_GRID_WINDOW_ROWS,
  LevelSelectScreen,
  levelGridContentHeight,
  levelGridRowCount,
  levelGridRowStep,
  levelGridTopRowAt,
  levelGridWindowStartRow,
} from '../../src/ui/LevelSelectScreen';
import { findByTestID, findNodes, renderTree, type MountedTree } from '../support/testRenderer';

const ROWS = levelGridRowCount(PUZZLES.length);

function mountedLevelNumbers(mounted: MountedTree): number[] {
  return findNodes(mounted.container, (node) =>
    typeof node.props.testID === 'string' && /^level-tile-\d+$/.test(node.props.testID),
  )
    .map((node) => Number((node.props.testID as string).slice('level-tile-'.length)))
    .filter((value, index, all) => all.indexOf(value) === index)
    .sort((a, b) => a - b);
}

describe('level grid window helpers', () => {
  it('keeps the visible rows inside the mounted window for every top row', () => {
    for (let top = 0; top <= ROWS - 3; top += 1) {
      const start = levelGridWindowStartRow(top, ROWS);
      expect(start).toBeLessThanOrEqual(top);
      expect(top + 3).toBeLessThanOrEqual(start + LEVEL_GRID_WINDOW_ROWS);
      expect(start).toBeGreaterThanOrEqual(0);
    }
  });

  it('mounts everything for short catalogs', () => {
    expect(levelGridWindowStartRow(5, 10)).toBe(0);
  });

  it('maps scroll offsets to rows defensively', () => {
    expect(levelGridTopRowAt(-5)).toBe(0);
    expect(levelGridTopRowAt(NaN)).toBe(0);
    expect(levelGridTopRowAt(levelGridRowStep() * 7 + 1)).toBe(7);
  });
});

describe('Level Select with the full catalog', () => {
  it('ships 999 levels', () => {
    expect(PUZZLES).toHaveLength(999);
  });

  it('mounts only a window of tiles near the next level and follows scrolling', async () => {
    const mounted = await renderTree(
      React.createElement(LevelSelectScreen, {
        levels: PUZZLES,
        unlockedCount: PUZZLES.length,
        completedIndices: Array.from({ length: 990 }, (_, index) => index),
        bestStarsByPuzzleId: {},
        onSelectLevel: () => undefined,
        onBackToModes: () => undefined,
      }),
    );

    try {
      const scroller = () =>
        findByTestID(mounted.container, 'level-grid-scroller') as unknown as {
          props: { onScroll: (event: unknown) => void };
        };
      const space = (id: string) =>
        (findByTestID(mounted.container, id).props.style as { height: number }).height;
      const mountedRows = () => levelGridRowCount(mountedLevelNumbers(mounted).length);
      const totalHeight = () =>
        space('level-grid-top-space') +
        levelGridContentHeight(mountedRows()) +
        space('level-grid-bottom-space');
      expect(totalHeight()).toBe(levelGridContentHeight(ROWS));
      expect(space('level-grid-bottom-space')).toBe(0);

      let numbers = mountedLevelNumbers(mounted);
      expect(numbers.length).toBeLessThanOrEqual(LEVEL_GRID_WINDOW_ROWS * LEVEL_GRID_COLUMNS);
      expect(numbers).toContain(991);
      expect(numbers).toContain(999);
      expect(numbers).not.toContain(1);

      await act(async () => {
        scroller().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 0 } } });
      });

      numbers = mountedLevelNumbers(mounted);
      expect(numbers[0]).toBe(1);
      expect(numbers).not.toContain(999);
      expect(space('level-grid-top-space')).toBe(0);
      expect(totalHeight()).toBe(levelGridContentHeight(ROWS));
    } finally {
      mounted.unmount();
    }
  });
});
