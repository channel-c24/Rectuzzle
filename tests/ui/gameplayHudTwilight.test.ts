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
import { Dimensions } from 'react-native';

import { DEFAULT_PUZZLE } from '../../src/data';
import { createEndlessRun } from '../../src/state/endlessRun';
import { EndlessPuzzle } from '../../src/ui/EndlessPuzzle';
import { EndlessScreen, timerValueColor } from '../../src/ui/EndlessScreen';
import { GameScreen } from '../../src/ui/GameScreen';
import { ScreenIntro } from '../../src/ui/ScreenIntro';
import { twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
  textsIn,
  type RendererNode,
} from '../support/testRenderer';

const CLASSIC_CHROME_HEIGHT = 260;
const ENDLESS_CHROME_HEIGHT = 360;
const SCREEN_HORIZONTAL_PADDING = 32;
const MIN_BOARD_SIZE = 160;
const MAX_BOARD_SIZE = 460;

function textStartingWith(root: RendererNode, prefix: string): RendererNode {
  const found = findNode(
    root,
    (node) => node.type === 'Text' && textOf(node).startsWith(prefix),
  );
  if (found === null) {
    throw new Error(`Expected text starting with "${prefix}".`);
  }
  return found;
}

function exactText(root: RendererNode, text: string): RendererNode {
  const found = findNode(root, (node) => node.type === 'Text' && textOf(node) === text);
  if (found === null) {
    throw new Error(`Expected text "${text}".`);
  }
  return found;
}

function expectedBoardSize(chromeHeight: number): number {
  const { width, height } = Dimensions.get('window');
  return Math.max(
    MIN_BOARD_SIZE,
    Math.min(width - SCREEN_HORIZONTAL_PADDING, height - chromeHeight, MAX_BOARD_SIZE),
  );
}

describe('Classic gameplay HUD', () => {
  it('uses Twilight chrome while preserving Classic information and controls', async () => {
    const onExit = jest.fn();
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit,
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    expect(styleOf(findByTestID(mounted.container, 'classic-game-screen')).backgroundColor).toBe(
      twilightColors.background,
    );
    // The brand title is left to the menu; the level title leads the top bar.
    expect(
      findNode(mounted.container, (node) => node.type === 'Text' && textOf(node) === 'Rectuzzle'),
    ).toBeNull();
    expect(styleOf(exactText(mounted.container, DEFAULT_PUZZLE.id)).color).toBe(
      twilightColors.text,
    );
    expect(
      textOf(
        exactText(mounted.container, `${DEFAULT_PUZZLE.width} × ${DEFAULT_PUZZLE.height}`),
      ),
    ).toBe(`${DEFAULT_PUZZLE.width} × ${DEFAULT_PUZZLE.height}`);
    expect(textOf(exactText(mounted.container, DEFAULT_PUZZLE.id))).toBe(DEFAULT_PUZZLE.id);

    // Classic no longer shows the gameplay instruction sentences above the board.
    expect(
      findNode(
        mounted.container,
        (node) =>
          node.type === 'Text' && textOf(node).startsWith('Drag across the grid'),
      ),
    ).toBeNull();
    expect(
      textsIn(mounted.container).some((text) => text.includes('Tap a placed rectangle')),
    ).toBe(false);

    const status = findByTestID(mounted.container, 'classic-status');
    expect(styleOf(status).width).toBe('100%');
    const boardSize = expectedBoardSize(CLASSIC_CHROME_HEIGHT);
    expect(styleOf(status).maxWidth).toBe(boardSize - 24);
    expect(textOf(exactText(mounted.container, '0 placed'))).toBe('0 placed');
    // The top row carries only progress and stars: no instructional or
    // placement-status text (and no empty message container).
    const statusTexts = textsIn(status);
    expect(statusTexts).toEqual(['0 placed', '★', '★', '★']);
    expect(statusTexts).not.toContain('Placed.');
    expect(statusTexts).not.toContain('Drag to draw a rectangle around a single clue.');
    expect(
      styleOf(findByTestID(mounted.container, 'classic-status-backdrop')).backgroundColor,
    ).toBe(twilightColors.surface);

    const stars = findByTestID(mounted.container, 'classic-stars');
    expect(textOf(stars)).toBe('★★★');
    expect(stars.props.accessibilityLabel).toBe('3 / 3 stars');

    const levels = findByTestID(mounted.container, 'classic-levels-button');
    const restart = findByTestID(mounted.container, 'classic-restart-button');
    expect(levels.props.accessibilityRole).toBe('button');
    expect(levels.props.accessibilityLabel).toBe('Levels');
    expect(restart.props.accessibilityRole).toBe('button');
    expect(restart.props.accessibilityLabel).toBe('Restart');
    // Both are square icon buttons in the top bar, beside the level title.
    expect(styleOf(levels).width).toBe(46);
    expect(styleOf(restart).height).toBe(46);

    await press(levels);
    expect(onExit).toHaveBeenCalledTimes(1);

    expect(styleOf(findByTestID(mounted.container, 'board-root')).width).toBe(
      expectedBoardSize(CLASSIC_CHROME_HEIGHT),
    );

    mounted.unmount();
  });
});

describe('Endless gameplay HUD', () => {
  const FIXED_NOW = 123_456;

  it('uses Twilight chrome while preserving the Endless run display and controls', async () => {
    const dateSpy = jest.spyOn(Date, 'now').mockReturnValue(FIXED_NOW);
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    const clearIntervalSpy = jest.spyOn(global, 'clearInterval');

    try {
      const expectedRun = createEndlessRun(FIXED_NOW >>> 0, FIXED_NOW);
      const onExitToModes = jest.fn();
      const mounted = await renderTree(
        React.createElement(EndlessScreen, { onExitToModes }),
      );
      await act(async () => {
        await Promise.resolve();
      });

      expect(styleOf(findByTestID(mounted.container, 'endless-game-screen')).backgroundColor).toBe(
        twilightColors.background,
      );
      expect(styleOf(exactText(mounted.container, 'Endless Series')).color).toBe(
        twilightColors.text,
      );

      const subtitle = exactText(
        mounted.container,
        `Puzzle 1 · ${expectedRun.puzzle.width}×${expectedRun.puzzle.height}`,
      );
      expect(styleOf(subtitle).color).toBe(twilightColors.textTertiary);

      const best = textStartingWith(mounted.container, 'Best:');
      expect(styleOf(best).color).toBe(twilightColors.textSecondary);
      const bestValue = findNodes(best, (node) => node.type === 'Text')[1];
      expect(bestValue).toBeDefined();
      expect(styleOf(bestValue!).color).toBe(twilightColors.primary);

      const stats = findByTestID(mounted.container, 'endless-stats');
      expect(styleOf(stats).flexDirection).toBe('row');
      expect(styleOf(findByTestID(mounted.container, 'endless-stats-backdrop')).backgroundColor).toBe(
        twilightColors.surface,
      );
      expect(textOf(exactText(mounted.container, 'Time'))).toBe('Time');
      expect(textOf(exactText(mounted.container, 'Score'))).toBe('Score');
      expect(textOf(exactText(mounted.container, 'Solved'))).toBe('Solved');

      const clock = findNode(
        mounted.container,
        (node) => node.type === 'Text' && /^\d+:\d{2}$/.test(textOf(node)),
      );
      expect(clock).not.toBeNull();

      expect(timerValueColor(10_000)).toBe(twilightColors.error);
      expect(timerValueColor(10_001)).toBe(twilightColors.text);

      const quit = findByTestID(mounted.container, 'endless-quit-button');
      expect(quit.props.accessibilityRole).toBe('button');
      expect(quit.props.accessibilityLabel).toBe('Quit Run');
      expect(typeof quit.props.onClick).toBe('function');
      expect(styleOf(quit).backgroundColor).toBe(twilightColors.surface);
      expect(styleOf(quit).borderColor).toBe(twilightColors.error);
      expect(styleOf(findNode(quit, (node) => node.type === 'Text')!).color).toBe(
        twilightColors.error,
      );
      expect(styleOf(quit).minHeight).toBe(44);

      // The Endless status row is gone, so the board sits directly in the HUD.
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'endless-status'),
      ).toBeNull();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'classic-stars'),
      ).toBeNull();
      expect(textsIn(mounted.container).some((text) => /[★☆]/.test(text))).toBe(false);
      expect(styleOf(findByTestID(mounted.container, 'board-root')).width).toBe(
        expectedBoardSize(ENDLESS_CHROME_HEIGHT),
      );

      const tickCallIndex = setIntervalSpy.mock.calls.findIndex((call) => call[1] === 250);
      expect(tickCallIndex).toBeGreaterThanOrEqual(0);
      const tickId = setIntervalSpy.mock.results[tickCallIndex]?.value;

      mounted.unmount();
      expect(clearIntervalSpy).toHaveBeenCalledWith(tickId);
      expect(onExitToModes).not.toHaveBeenCalled();
    } finally {
      clearIntervalSpy.mockRestore();
      setIntervalSpy.mockRestore();
      dateSpy.mockRestore();
    }
  });
});

describe('shared gameplay HUD chrome', () => {
  it('renders the shared board in EndlessPuzzle without a status row', async () => {
    const mounted = await renderTree(
      React.createElement(EndlessPuzzle, {
        puzzle: DEFAULT_PUZZLE,
        ordinal: 0,
        boardSize: 320,
        onSolved: jest.fn(() => true),
        boardEntranceKey: 'test:0:puzzle',
      }),
    );

    expect(findByTestID(mounted.container, 'board-root')).toBeDefined();
    expect(
      findNode(mounted.container, (node) => node.props.testID === 'endless-status'),
    ).toBeNull();
    expect(styleOf(findByTestID(mounted.container, 'board-root')).width).toBe(320);

    mounted.unmount();
  });

  it('uses the Twilight backdrop behind the shared entrance wrapper', async () => {
    const mounted = await renderTree(React.createElement(ScreenIntro, null, 'content'));

    const root = findNode(mounted.container, (node) => node.type === 'View');
    expect(root).not.toBeNull();
    expect(styleOf(root!).backgroundColor).toBe(twilightColors.background);

    mounted.unmount();
  });
});
