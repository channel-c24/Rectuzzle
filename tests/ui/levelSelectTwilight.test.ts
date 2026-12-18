import * as React from 'react';

import { PUZZLES } from '../../src/data';
import type { Puzzle } from '../../src/domain/types';
import {
  LEVEL_TILE_SIZE,
  LevelSelectScreen,
  levelTileState,
} from '../../src/ui/LevelSelectScreen';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

const SIX_LEVELS = PUZZLES.slice(0, 6);

interface RenderOptions {
  readonly levels?: readonly Puzzle[];
  readonly unlockedCount: number;
  readonly completedIndices?: readonly number[];
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

async function renderLevels({
  levels = SIX_LEVELS,
  unlockedCount,
  completedIndices = [],
}: RenderOptions) {
  const onSelectLevel = jest.fn();
  const onBackToModes = jest.fn();
  const mounted = await renderTree(
    React.createElement(LevelSelectScreen, {
      levels,
      unlockedCount,
      completedIndices,
      bestStarsByPuzzleId: {},
      onSelectLevel,
      onBackToModes,
    }),
  );

  return { mounted, onSelectLevel, onBackToModes };
}

function tile(root: RendererNode, levelNumber: number): RendererNode {
  return findByTestID(root, `level-tile-${levelNumber}`);
}

function tileNumberText(node: RendererNode): RendererNode {
  const text = findNode(node, (candidate) => candidate.type === 'Text');
  if (text === null) {
    throw new Error('Expected a tile numeral.');
  }
  return text;
}

function staticMarkup(options: RenderOptions): string {
  return renderToStaticMarkup(
    React.createElement(LevelSelectScreen, {
      levels: options.levels ?? SIX_LEVELS,
      unlockedCount: options.unlockedCount,
      completedIndices: options.completedIndices ?? [],
      bestStarsByPuzzleId: {},
      onSelectLevel: () => undefined,
      onBackToModes: () => undefined,
    }),
  );
}

describe('levelTileState', () => {
  it('marks completed levels first', () => {
    const completed = new Set([0, 1]);

    expect(levelTileState(0, 3, completed)).toBe('completed');
    expect(levelTileState(1, 3, completed)).toBe('completed');
  });

  it('marks the first unlocked, incomplete level as current', () => {
    expect(levelTileState(2, 3, new Set([0, 1]))).toBe('current');
    expect(levelTileState(0, 1, new Set())).toBe('current');
  });

  it('keeps earlier unlocked levels available', () => {
    expect(levelTileState(1, 5, new Set([0]))).toBe('available');
    expect(levelTileState(3, 5, new Set([0]))).toBe('available');
  });

  it('locks levels at and beyond the unlocked count', () => {
    expect(levelTileState(3, 3, new Set([0, 1]))).toBe('locked');
    expect(levelTileState(5, 3, new Set([0, 1]))).toBe('locked');
    expect(levelTileState(0, 0, new Set())).toBe('locked');
  });

  it('never produces a current level once everything is completed', () => {
    const completed = new Set(SIX_LEVELS.map((_, index) => index));

    for (let index = 0; index < SIX_LEVELS.length; index += 1) {
      expect(levelTileState(index, SIX_LEVELS.length, completed)).toBe('completed');
    }
  });

  it('treats a completed frontier as completed rather than current', () => {
    expect(levelTileState(2, 3, new Set([2]))).toBe('completed');
  });

  it('handles invalid indices defensively', () => {
    expect(levelTileState(-1, 3, new Set())).toBe('locked');
    expect(levelTileState(Number.NaN, 3, new Set())).toBe('locked');
  });
});

describe('Level Select tile visuals', () => {
  it('distinguishes completed, current, and locked tiles', async () => {
    const { mounted } = await renderLevels({ unlockedCount: 3, completedIndices: [0, 1] });

    const completed = styleOf(tile(mounted.container, 1));
    expect(completed.backgroundColor).toBe('#192130');
    expect(completed.borderColor).toBe('#3B4C6A');
    expect(completed.borderBottomWidth).toBeUndefined();
    expect(styleOf(tileNumberText(tile(mounted.container, 1))).color).toBe('#F5F1FA');

    const current = styleOf(tile(mounted.container, 3));
    expect(current.backgroundColor).toBe('#FFB26B');
    expect(current.borderColor).toBe('#C9773A');

    const accent = findByTestID(tile(mounted.container, 3), 'level-current-accent');
    const accentStyle = styleOf(accent);
    expect(accentStyle.backgroundColor).toBe('#C9773A');
    expect(accentStyle.height).toBe(3);
    expect(accentStyle.borderRadius).toBe(999);

    const locked = styleOf(tile(mounted.container, 4));
    expect(locked.backgroundColor).toBe('#131A26');
    expect(locked.borderColor).toBe('#273245');
    expect(locked.borderTopColor).toBeUndefined();
    expect(styleOf(tileNumberText(tile(mounted.container, 4))).color).toBe('#8B96A9');

    mounted.unmount();
  });

  it('uses the strong border for available unlocked levels', async () => {
    const { mounted } = await renderLevels({ unlockedCount: 5, completedIndices: [0] });

    const available = styleOf(tile(mounted.container, 2));
    expect(available.backgroundColor).toBe('#222D40');
    expect(available.borderColor).toBe('#3B4C6A');
    expect(styleOf(tileNumberText(tile(mounted.container, 2))).color).toBe('#F5F1FA');

    mounted.unmount();
  });

  it('shows no current accent once every level is completed', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: SIX_LEVELS.length,
      completedIndices: SIX_LEVELS.map((_, index) => index),
    });

    expect(
      findNodes(mounted.container, (node) => node.props.testID === 'level-current-accent'),
    ).toHaveLength(0);

    for (let levelNumber = 1; levelNumber <= SIX_LEVELS.length; levelNumber += 1) {
      const style = styleOf(tile(mounted.container, levelNumber));
      expect(style.borderColor).toBe('#3B4C6A');
      expect(style.backgroundColor).toBe('#192130');
    }

    mounted.unmount();
  });

  it('locks every tile when nothing is unlocked', async () => {
    const { mounted } = await renderLevels({ unlockedCount: 0 });

    expect(
      findNodes(mounted.container, (node) => node.props.testID === 'level-current-accent'),
    ).toHaveLength(0);

    for (let levelNumber = 1; levelNumber <= SIX_LEVELS.length; levelNumber += 1) {
      const node = tile(mounted.container, levelNumber);
      expect(node.props.accessibilityLabel).toBe(`Level ${levelNumber}, locked`);
      expect(node.props.accessibilityState).toEqual({ disabled: true });
      expect(styleOf(node).backgroundColor).toBe('#131A26');
    }

    mounted.unmount();
  });

  it('keeps every tile square, inside the 71 px cap, and rounded to 12 px', async () => {
    const { mounted } = await renderLevels({ unlockedCount: 3, completedIndices: [0] });

    for (let levelNumber = 1; levelNumber <= SIX_LEVELS.length; levelNumber += 1) {
      const style = styleOf(tile(mounted.container, levelNumber));
      expect(style.width).toBe(style.height);
      expect(style.width).toBeGreaterThan(0);
      expect(style.width).toBeLessThanOrEqual(LEVEL_TILE_SIZE);
      expect(style.borderRadius).toBe(14);
      expect(style.borderWidth).toBe(1.5);
    }

    mounted.unmount();
  });
});

describe('Level Select accessibility', () => {
  it('keeps the previous labels and disabled states', async () => {
    const { mounted } = await renderLevels({ unlockedCount: 3, completedIndices: [0, 1] });

    const completed = tile(mounted.container, 1);
    expect(completed.props.accessibilityRole).toBe('button');
    expect(completed.props.accessibilityLabel).toBe('Level 1, completed');
    expect(completed.props.accessibilityState).toEqual({ disabled: false });

    const current = tile(mounted.container, 3);
    expect(current.props.accessibilityLabel).toBe('Level 3, unlocked');
    expect(current.props.accessibilityState).toEqual({ disabled: false });

    const locked = tile(mounted.container, 4);
    expect(locked.props.accessibilityLabel).toBe('Level 4, locked');
    expect(locked.props.accessibilityState).toEqual({ disabled: true });

    mounted.unmount();
  });

  it('renders one selectable button per level plus the Modes action', async () => {
    const { mounted } = await renderLevels({ unlockedCount: 3 });

    const buttons = findNodes(
      mounted.container,
      (node) => node.props.accessibilityRole === 'button',
    );
    expect(buttons).toHaveLength(SIX_LEVELS.length + 1);

    mounted.unmount();
  });
});

describe('Level Select selection', () => {
  it('selects the current level', async () => {
    const { mounted, onSelectLevel, onBackToModes } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
    });

    await press(tile(mounted.container, 3));

    expect(onSelectLevel).toHaveBeenCalledTimes(1);
    expect(onSelectLevel).toHaveBeenCalledWith(2);
    expect(onBackToModes).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('keeps completed levels replayable', async () => {
    const { mounted, onSelectLevel } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
    });

    await press(tile(mounted.container, 1));

    expect(onSelectLevel).toHaveBeenCalledWith(0);

    mounted.unmount();
  });

  it('selects an available unlocked level', async () => {
    const { mounted, onSelectLevel } = await renderLevels({
      unlockedCount: 5,
      completedIndices: [0],
    });

    await press(tile(mounted.container, 2));

    expect(onSelectLevel).toHaveBeenCalledTimes(1);
    expect(onSelectLevel).toHaveBeenCalledWith(1);

    mounted.unmount();
  });

  it('does not select locked levels', async () => {
    const { mounted, onSelectLevel, onBackToModes } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
    });

    await press(tile(mounted.container, 4));

    expect(onSelectLevel).not.toHaveBeenCalled();
    expect(onBackToModes).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it('returns to the mode selector through the shared Button', async () => {
    const { mounted, onSelectLevel, onBackToModes } = await renderLevels({ unlockedCount: 3 });

    const modes = findByTestID(mounted.container, 'level-modes-button');
    expect(modes.props.accessibilityRole).toBe('button');
    expect(modes.props.accessibilityLabel).toBe('Modes');
    expect(textOf(modes)).toBe('Modes');

    const style = styleOf(modes);
    expect(style.minHeight).toBe(52);
    expect(style.backgroundColor).toBe('#192130');
    expect(style.borderColor).toBe('#3B4C6A');

    await press(modes);

    expect(onBackToModes).toHaveBeenCalledTimes(1);
    expect(onSelectLevel).not.toHaveBeenCalled();

    mounted.unmount();
  });
});

describe('Level Select progress', () => {
  it('keeps the solved counter and scales the fill to the completion ratio', async () => {
    const empty = await renderLevels({ unlockedCount: 3 });
    expect(styleOf(findByTestID(empty.mounted.container, 'level-progress-fill')).width).toBe('0%');
    expect(
      findNode(
        empty.mounted.container,
        (node) => node.type === 'Text' && textOf(node) === '0 / 6 solved',
      ),
    ).not.toBeNull();
    empty.mounted.unmount();

    const half = await renderLevels({ unlockedCount: 6, completedIndices: [0, 2, 4] });
    expect(styleOf(findByTestID(half.mounted.container, 'level-progress-fill')).width).toBe('50%');
    expect(
      findNode(
        half.mounted.container,
        (node) => node.type === 'Text' && textOf(node) === '3 / 6 solved',
      ),
    ).not.toBeNull();
    half.mounted.unmount();
  });

  it('fills the track completely when every level is solved', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: SIX_LEVELS.length,
      completedIndices: SIX_LEVELS.map((_, index) => index),
    });

    expect(styleOf(findByTestID(mounted.container, 'level-progress-fill')).width).toBe('100%');
    expect(
      findNode(
        mounted.container,
        (node) => node.type === 'Text' && textOf(node) === '6 / 6 solved',
      ),
    ).not.toBeNull();

    mounted.unmount();
  });

  it('handles an empty level list without dividing by zero', async () => {
    const { mounted, onSelectLevel } = await renderLevels({
      levels: [],
      unlockedCount: 0,
      completedIndices: [],
    });

    expect(styleOf(findByTestID(mounted.container, 'level-progress-fill')).width).toBe('0%');
    expect(
      findNode(
        mounted.container,
        (node) => node.type === 'Text' && textOf(node) === '0 / 0 solved',
      ),
    ).not.toBeNull();
    expect(
      findNodes(mounted.container, (node) => node.props.accessibilityRole === 'button'),
    ).toHaveLength(1);

    await press(findByTestID(mounted.container, 'level-modes-button'));
    expect(onSelectLevel).not.toHaveBeenCalled();

    mounted.unmount();
  });
});

describe('Level Select static markup', () => {
  it('keeps one stagger wrapper per level and one button per tile plus Modes', () => {
    const html = staticMarkup({ unlockedCount: SIX_LEVELS.length });

    expect(countOccurrences(html, 'accessibilityRole="button"')).toBe(SIX_LEVELS.length + 1);
    expect(countOccurrences(html, 'opacity:0')).toBe(SIX_LEVELS.length);
    expect(countOccurrences(html, 'testID="level-tile-')).toBe(SIX_LEVELS.length);
    expect(html).not.toContain('pointer-events:none');
  });

  it('keeps the existing visible strings', () => {
    const html = staticMarkup({ unlockedCount: 3 });

    expect(html).toContain('Select a Level');
    expect(html).toContain('0 / 6 solved');
    expect(html).toContain('>Modes<');
    for (let levelNumber = 1; levelNumber <= SIX_LEVELS.length; levelNumber += 1) {
      expect(html).toContain(`Level ${levelNumber}, ${levelNumber <= 3 ? 'unlocked' : 'locked'}`);
    }
  });

  it('keeps a short catalog at the top with no initial offset', async () => {
    const { mounted } = await renderLevels({ unlockedCount: SIX_LEVELS.length });

    try {
      expect(
        findByTestID(mounted.container, 'level-grid-scroller').props.contentOffset,
      ).toEqual({ x: 0, y: 0 });
    } finally {
      mounted.unmount();
    }
  });
});
