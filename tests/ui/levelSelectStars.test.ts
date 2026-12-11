import * as React from 'react';
import { Dimensions } from 'react-native';

import { PUZZLES } from '../../src/data';
import type { StarRating } from '../../src/state/starRating';
import {
  LEVEL_STAR_ROW_MIN_TILE_SIZE,
  LEVEL_TILE_SIZE,
  LevelSelectScreen,
  normalizeBestStars,
  shouldShowBestStarRow,
} from '../../src/ui/LevelSelectScreen';
import { twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
} from '../support/testRenderer';

const SIX_LEVELS = PUZZLES.slice(0, 6);
const FIRST_ID = SIX_LEVELS[0]!.id;
const SECOND_ID = SIX_LEVELS[1]!.id;
const THIRD_ID = SIX_LEVELS[2]!.id;
const FOURTH_ID = SIX_LEVELS[3]!.id;

interface RenderOptions {
  readonly unlockedCount: number;
  readonly completedIndices?: readonly number[];
  readonly bestStarsByPuzzleId?: Readonly<Record<string, StarRating>>;
}

async function renderLevels({
  unlockedCount,
  completedIndices = [],
  bestStarsByPuzzleId = {},
}: RenderOptions) {
  const onSelectLevel = jest.fn();
  const onBackToModes = jest.fn();
  const mounted = await renderTree(
    React.createElement(LevelSelectScreen, {
      levels: SIX_LEVELS,
      unlockedCount,
      completedIndices,
      bestStarsByPuzzleId,
      onSelectLevel,
      onBackToModes,
    }),
  );

  return { mounted, onSelectLevel, onBackToModes };
}

/**
 * Builds a window whose computed grid tile is exactly `tileSize` px. The
 * 232 px covers the fixed screen chrome (208) plus the two 12 px row gaps.
 * Each test asserts the resulting tile width so a metric change cannot
 * silently skip the threshold under test.
 */
function windowForTileSize(tileSize: number) {
  return {
    width: 1000,
    height: 232 + tileSize * 3,
    scale: 1,
    fontScale: 1,
  };
}

function mockTileSize(tileSize: number) {
  return jest.spyOn(Dimensions, 'get').mockReturnValue(windowForTileSize(tileSize));
}

function tile(root: Parameters<typeof findByTestID>[0], levelNumber: number) {
  return findByTestID(root, `level-tile-${levelNumber}`);
}

function tileNumeral(node: Parameters<typeof findNode>[0]) {
  const text = findNode(node, (candidate) => candidate.type === 'Text');
  if (text === null) {
    throw new Error('Expected a tile numeral.');
  }
  return text;
}

function starRow(
  node: Parameters<typeof findNode>[0],
  levelNumber: number,
) {
  return findNode(
    node,
    (candidate) => candidate.props.testID === `level-stars-${levelNumber}`,
  );
}

function starTexts(node: Parameters<typeof findNodes>[0]) {
  return findNodes(node, (candidate) => candidate.type === 'Text');
}

function invalidStars(value: unknown): Readonly<Record<string, StarRating>> {
  return { [FIRST_ID]: value } as unknown as Readonly<Record<string, StarRating>>;
}

describe('normalizeBestStars', () => {
  it.each([1, 2, 3] as const)('accepts an earned %i-star rating', (value) => {
    expect(normalizeBestStars(value)).toBe(value);
  });

  it.each([
    0,
    4,
    -1,
    2.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    '2',
    '3',
    null,
    undefined,
    {},
    [],
    true,
  ])('hides the invalid value %p', (value) => {
    expect(normalizeBestStars(value)).toBeNull();
  });
});

describe('Level Select best-star display', () => {
  it.each([
    [1, '★☆☆'],
    [2, '★★☆'],
    [3, '★★★'],
  ] as const)('renders %i saved stars as %s', async (stars, glyphs) => {
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { [FIRST_ID]: stars },
    });

    try {
      const first = tile(mounted.container, 1);
      const row = starRow(first, 1);
      expect(row).not.toBeNull();
      expect(textOf(row!)).toBe(glyphs);

      const texts = starTexts(row!);
      expect(texts).toHaveLength(3);
      expect(texts.map((text) => styleOf(text).color)).toEqual([
        stars >= 1 ? twilightColors.warning : twilightColors.textTertiary,
        stars >= 2 ? twilightColors.warning : twilightColors.textTertiary,
        stars >= 3 ? twilightColors.warning : twilightColors.textTertiary,
      ]);
      expect(texts.map((text) => styleOf(text).fontSize)).toEqual([10, 10, 10]);
      expect(styleOf(first).borderColor).toBe(twilightColors.success);
      expect(styleOf(tileNumeral(first)).color).toBe(twilightColors.success);
    } finally {
      mounted.unmount();
    }
  });

  it('renders no star row for a completed level without a saved rating', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: {},
    });

    try {
      const first = tile(mounted.container, 1);
      expect(starRow(first, 1)).toBeNull();
      expect(textOf(first)).toBe('1');
      expect(first.props.accessibilityLabel).toBe('Level 1, completed');
    } finally {
      mounted.unmount();
    }
  });

  it('never displays stars on the current tile', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
      bestStarsByPuzzleId: { [THIRD_ID]: 3 },
    });

    try {
      const current = tile(mounted.container, 3);
      expect(starRow(current, 3)).toBeNull();
      expect(current.props.accessibilityLabel).toBe('Level 3, unlocked');
      expect(styleOf(current).borderColor).toBe(twilightColors.primary);
      expect(findByTestID(current, 'level-current-accent')).not.toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('never displays stars on an available tile', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 5,
      completedIndices: [0],
      bestStarsByPuzzleId: { [SECOND_ID]: 3 },
    });

    try {
      const available = tile(mounted.container, 2);
      expect(starRow(available, 2)).toBeNull();
      expect(available.props.accessibilityLabel).toBe('Level 2, unlocked');
      expect(styleOf(available).borderColor).toBe(twilightColors.borderStrong);
    } finally {
      mounted.unmount();
    }
  });

  it('never displays stars on a locked tile and keeps it disabled', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
      bestStarsByPuzzleId: { [FOURTH_ID]: 3 },
    });

    try {
      const locked = tile(mounted.container, 4);
      expect(starRow(locked, 4)).toBeNull();
      expect(locked.props.accessibilityLabel).toBe('Level 4, locked');
      expect(locked.props.accessibilityState).toEqual({ disabled: true });
      expect(styleOf(locked).backgroundColor).toBe(twilightColors.surfaceSunken);
      expect(styleOf(locked).borderColor).toBe(twilightColors.borderSubtle);
    } finally {
      mounted.unmount();
    }
  });

  it('ignores unknown puzzle IDs', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { 'not-a-level': 3 },
    });

    try {
      expect(
        findNodes(
          mounted.container,
          (candidate) =>
            typeof candidate.props.testID === 'string' &&
            candidate.props.testID.startsWith('level-stars-'),
        ),
      ).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it.each([0, 4, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY, '2', null, undefined])(
    'ignores the invalid saved value %p',
    async (value) => {
      const { mounted } = await renderLevels({
        unlockedCount: 1,
        completedIndices: [0],
        bestStarsByPuzzleId: invalidStars(value),
      });

      try {
        const first = tile(mounted.container, 1);
        expect(starRow(first, 1)).toBeNull();
        expect(first.props.accessibilityLabel).toBe('Level 1, completed');
        expect(textOf(first)).toBe('1');
      } finally {
        mounted.unmount();
      }
    },
  );
});

describe('Level Select star accessibility', () => {
  it('appends the saved rating to the completed tile label', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { [FIRST_ID]: 2 },
    });

    try {
      const first = tile(mounted.container, 1);
      expect(first.props.accessibilityRole).toBe('button');
      expect(first.props.accessibilityState).toEqual({ disabled: false });
      expect(first.props.accessibilityLabel).toBe(
        'Level 1, completed, best rating 2 of 3 stars',
      );

      const row = starRow(first, 1);
      expect(row!.props.accessible).toBe(false);
      expect(row!.props.accessibilityElementsHidden).toBe(true);
      expect(row!.props.importantForAccessibility).toBe('no-hide-descendants');
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the base labels when no rating is displayed', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
    });

    try {
      expect(tile(mounted.container, 1).props.accessibilityLabel).toBe(
        'Level 1, completed',
      );
      expect(tile(mounted.container, 3).props.accessibilityLabel).toBe(
        'Level 3, unlocked',
      );
      expect(tile(mounted.container, 4).props.accessibilityLabel).toBe(
        'Level 4, locked',
      );
    } finally {
      mounted.unmount();
    }
  });
});

describe('Level Select star navigation and immutability', () => {
  it('keeps a completed tile replayable without mutating its best stars', async () => {
    const bestStars: Readonly<Record<string, StarRating>> = Object.freeze({
      [FIRST_ID]: 2,
    });
    const { mounted, onSelectLevel } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: bestStars,
    });

    try {
      expect(Object.isFrozen(bestStars)).toBe(true);

      await press(tile(mounted.container, 1));

      expect(onSelectLevel).toHaveBeenCalledTimes(1);
      expect(onSelectLevel).toHaveBeenCalledWith(0);
      expect(bestStars).toEqual({ [FIRST_ID]: 2 });
      expect(textOf(starRow(tile(mounted.container, 1), 1)!)).toBe('★★☆');
    } finally {
      mounted.unmount();
    }
  });

  it('keeps available and current navigation intact', async () => {
    const { mounted, onSelectLevel } = await renderLevels({
      unlockedCount: 5,
      completedIndices: [0],
      bestStarsByPuzzleId: { [SECOND_ID]: 3, [THIRD_ID]: 1 },
    });

    try {
      await press(tile(mounted.container, 2));
      expect(onSelectLevel).toHaveBeenCalledWith(1);

      await press(tile(mounted.container, 5));
      expect(onSelectLevel).toHaveBeenLastCalledWith(4);
      expect(onSelectLevel).toHaveBeenCalledTimes(2);
    } finally {
      mounted.unmount();
    }
  });

  it('does not select a locked tile even when it has a saved rating', async () => {
    const { mounted, onSelectLevel } = await renderLevels({
      unlockedCount: 3,
      completedIndices: [0, 1],
      bestStarsByPuzzleId: { [FOURTH_ID]: 3 },
    });

    try {
      await press(tile(mounted.container, 4));
      expect(onSelectLevel).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the Modes button, progress bar, and button count intact', async () => {
    const { mounted, onSelectLevel, onBackToModes } = await renderLevels({
      unlockedCount: 3,
    });

    try {
      expect(
        findNodes(
          mounted.container,
          (candidate) => candidate.props.accessibilityRole === 'button',
        ),
      ).toHaveLength(SIX_LEVELS.length + 1);

      const modes = findByTestID(mounted.container, 'level-modes-button');
      expect(modes.props.accessibilityRole).toBe('button');
      expect(modes.props.accessibilityLabel).toBe('Modes');
      expect(textOf(modes)).toBe('Modes');

      await press(modes);
      expect(onBackToModes).toHaveBeenCalledTimes(1);
      expect(onSelectLevel).not.toHaveBeenCalled();

      expect(styleOf(findByTestID(mounted.container, 'level-progress-fill')).width).toBe(
        '0%',
      );
    } finally {
      mounted.unmount();
    }
  });
});

describe('Level Select star layout', () => {
  it('keeps the approved tile geometry and avoids absolute star positioning', async () => {
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { [FIRST_ID]: 3 },
    });

    try {
      const first = tile(mounted.container, 1);
      const style = styleOf(first);
      expect(style.width).toBe(style.height);
      expect(style.width).toBeLessThanOrEqual(LEVEL_TILE_SIZE);
      expect(style.borderRadius).toBe(12);
      expect(style.borderWidth).toBe(2);
      expect(styleOf(starRow(first, 1)!).position).toBeUndefined();
      expect(styleOf(starRow(first, 1)!).alignItems).toBe('center');
    } finally {
      mounted.unmount();
    }
  });
});

describe('shouldShowBestStarRow', () => {
  it('shows the row at exactly the minimum tile size', () => {
    expect(shouldShowBestStarRow('completed', 2, LEVEL_STAR_ROW_MIN_TILE_SIZE)).toBe(true);
  });

  it('hides the row below the minimum tile size', () => {
    expect(shouldShowBestStarRow('completed', 2, LEVEL_STAR_ROW_MIN_TILE_SIZE - 1)).toBe(
      false,
    );
  });

  it.each(['current', 'available', 'locked'] as const)(
    'never shows the row on a %s tile',
    (state) => {
      expect(shouldShowBestStarRow(state, 3, LEVEL_TILE_SIZE)).toBe(false);
    },
  );

  it('requires a valid rating and a finite tile size', () => {
    expect(shouldShowBestStarRow('completed', null, LEVEL_TILE_SIZE)).toBe(false);
    expect(shouldShowBestStarRow('completed', 3, Number.NaN)).toBe(false);
    expect(shouldShowBestStarRow('completed', 3, Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('Level Select best-star overflow guard', () => {
  it('shows the star row at exactly the minimum tile size', async () => {
    const spy = mockTileSize(LEVEL_STAR_ROW_MIN_TILE_SIZE);
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { [FIRST_ID]: 3 },
    });

    try {
      const first = tile(mounted.container, 1);
      expect(styleOf(first).width).toBe(LEVEL_STAR_ROW_MIN_TILE_SIZE);
      expect(textOf(starRow(first, 1)!)).toBe('★★★');
      expect(first.props.accessibilityLabel).toBe(
        'Level 1, completed, best rating 3 of 3 stars',
      );
    } finally {
      mounted.unmount();
      spy.mockRestore();
    }
  });

  it('hides only the visual row below the minimum tile size and keeps the label', async () => {
    const spy = mockTileSize(LEVEL_STAR_ROW_MIN_TILE_SIZE - 1);
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { [FIRST_ID]: 2 },
    });

    try {
      const first = tile(mounted.container, 1);
      expect(styleOf(first).width).toBe(LEVEL_STAR_ROW_MIN_TILE_SIZE - 1);
      expect(starRow(first, 1)).toBeNull();
      expect(textOf(first)).toBe('1');
      expect(first.props.accessibilityLabel).toBe(
        'Level 1, completed, best rating 2 of 3 stars',
      );
      expect(styleOf(first).borderColor).toBe(twilightColors.success);
      expect(styleOf(tileNumeral(first)).color).toBe(twilightColors.success);
    } finally {
      mounted.unmount();
      spy.mockRestore();
    }
  });

  it('still shows the rating on a normal-size tile', async () => {
    const spy = mockTileSize(LEVEL_TILE_SIZE);
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: { [FIRST_ID]: 1 },
    });

    try {
      const first = tile(mounted.container, 1);
      expect(styleOf(first).width).toBe(LEVEL_TILE_SIZE);
      expect(textOf(starRow(first, 1)!)).toBe('★☆☆');
      expect(first.props.accessibilityLabel).toBe(
        'Level 1, completed, best rating 1 of 3 stars',
      );
    } finally {
      mounted.unmount();
      spy.mockRestore();
    }
  });

  it('shows no row for a completed tile without a valid rating below the threshold', async () => {
    const spy = mockTileSize(LEVEL_STAR_ROW_MIN_TILE_SIZE - 1);
    const { mounted } = await renderLevels({
      unlockedCount: 1,
      completedIndices: [0],
      bestStarsByPuzzleId: {},
    });

    try {
      const first = tile(mounted.container, 1);
      expect(styleOf(first).width).toBe(LEVEL_STAR_ROW_MIN_TILE_SIZE - 1);
      expect(starRow(first, 1)).toBeNull();
      expect(textOf(first)).toBe('1');
      expect(first.props.accessibilityLabel).toBe('Level 1, completed');
    } finally {
      mounted.unmount();
      spy.mockRestore();
    }
  });

  it('keeps current, available, and locked tiles star-free below the threshold', async () => {
    const spy = mockTileSize(LEVEL_STAR_ROW_MIN_TILE_SIZE - 1);
    const { mounted } = await renderLevels({
      unlockedCount: 4,
      completedIndices: [0, 1],
      bestStarsByPuzzleId: {
        [FIRST_ID]: 3,
        [SECOND_ID]: 1,
        [THIRD_ID]: 3,
        [FOURTH_ID]: 2,
        [SIX_LEVELS[4]!.id]: 2,
        [SIX_LEVELS[5]!.id]: 1,
      },
    });

    try {
      expect(
        findNodes(
          mounted.container,
          (candidate) =>
            typeof candidate.props.testID === 'string' &&
            candidate.props.testID.startsWith('level-stars-'),
        ),
      ).toHaveLength(0);

      const available = tile(mounted.container, 3);
      const current = tile(mounted.container, 4);
      const locked = tile(mounted.container, 5);
      expect(tile(mounted.container, 1).props.accessibilityLabel).toBe(
        'Level 1, completed, best rating 3 of 3 stars',
      );
      expect(tile(mounted.container, 2).props.accessibilityLabel).toBe(
        'Level 2, completed, best rating 1 of 3 stars',
      );
      expect(available.props.accessibilityLabel).toBe('Level 3, unlocked');
      expect(current.props.accessibilityLabel).toBe('Level 4, unlocked');
      expect(locked.props.accessibilityLabel).toBe('Level 5, locked');
      expect(locked.props.accessibilityState).toEqual({ disabled: true });
    } finally {
      mounted.unmount();
      spy.mockRestore();
    }
  });
});
