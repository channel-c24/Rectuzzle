jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Rigid: 'rigid', Medium: 'medium' },
  impactAsync: jest.fn(() => Promise.resolve()),
}));

import * as React from 'react';
import { act } from 'react';

import { DEFAULT_PUZZLE } from '../../src/data';
import type { PlacedRect } from '../../src/state/gameReducer';
import { Board } from '../../src/ui/Board';
import { EndlessPuzzle } from '../../src/ui/EndlessPuzzle';
import { GameScreen } from '../../src/ui/GameScreen';
import {
  TRAY_PADDING,
  cellGap,
  insetRectFrame,
  tileFrameWidth,
  tileRadius,
} from '../../src/ui/boardCorners';
import { tileEdgeColor, tileInkColor } from '../../src/ui/colorShade';
import { rectPalette, twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNodes,
  renderTree,
  styleOf,
  textOf,
  type RendererNode,
} from '../support/testRenderer';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const BOARD_SIZE = 320;
// One-point tray border plus the tray padding on each side.
const CELL_SIZE = (BOARD_SIZE - (1 + TRAY_PADDING) * 2) / DEFAULT_PUZZLE.width;
const VERTICAL_RECT = { row: 0, col: 0, width: 1, height: 2 } as const;
const PLACED_VERTICAL: readonly PlacedRect[] = [{ rect: VERTICAL_RECT, colorIndex: 0 }];
const EMPTY_CELL = 'board-cell-0-1';

function renderBoard(overrides: Partial<React.ComponentProps<typeof Board>> = {}) {
  return renderTree(
    React.createElement(Board, {
      puzzle: DEFAULT_PUZZLE,
      placed: [],
      boardSize: BOARD_SIZE,
      onPlaceRect: jest.fn(),
      onTapCell: jest.fn(),
      ...overrides,
    }),
  );
}

function findText(node: RendererNode): RendererNode | null {
  return findNodes(node, (candidate) => candidate.type === 'Text')[0] ?? null;
}

function seamNodes(root: RendererNode): RendererNode[] {
  return findNodes(
    root,
    (node) =>
      typeof node.props.testID === 'string' && node.props.testID.startsWith('board-tile-'),
  );
}

function cellNodes(root: RendererNode): RendererNode[] {
  return findNodes(
    root,
    (node) =>
      typeof node.props.testID === 'string' && node.props.testID.startsWith('board-cell-'),
  );
}

describe('premium board appearance', () => {
  it('draws a rounded tray without changing the board size', async () => {
    const { container, unmount } = await renderBoard();
    const board = styleOf(findByTestID(container, 'board-root'));

    expect(board.backgroundColor).toBe(twilightColors.boardBackground);
    expect(board.borderColor).toBe(twilightColors.boardFrame);
    expect(board.borderWidth).toBe(1);
    expect(board.borderRadius).toBe(18);
    expect(board.padding).toBe(TRAY_PADDING);
    expect(board.width).toBe(BOARD_SIZE);
    expect(board.height).toBe(BOARD_SIZE);

    unmount();
  });

  it('renders empty and clue cells as recessed wells', async () => {
    const { container, unmount } = await renderBoard();

    const emptyCell = styleOf(findByTestID(container, EMPTY_CELL));
    expect(emptyCell.width).toBe(CELL_SIZE);
    expect(emptyCell.height).toBe(CELL_SIZE);
    expect(emptyCell.padding).toBeCloseTo(cellGap(CELL_SIZE) / 2);

    const emptyWell = styleOf(findByTestID(container, 'board-well-0-1'));
    expect(emptyWell.backgroundColor).toBe(twilightColors.emptyCell);
    expect(emptyWell.borderColor).toBe(twilightColors.wellShade);
    expect(emptyWell.borderWidth).toBe(1);
    expect(emptyWell.borderTopWidth).toBeUndefined();

    const clueWell = findByTestID(container, 'board-well-1-1');
    const clueStyle = styleOf(clueWell);
    expect(clueStyle.backgroundColor).toBe(twilightColors.clueCell);
    expect(clueStyle.borderColor).toBe(twilightColors.clueRing);

    const clueText = findText(clueWell);
    expect(clueText).not.toBeNull();
    expect(textOf(clueText!)).toBe('3');
    expect(styleOf(clueText!).color).toBe(twilightColors.clueTextOnCell);
    expect(styleOf(clueText!).fontFamily).toBe('Fredoka-SemiBold');

    unmount();
  });

  it('draws a placed rectangle as one framed tile with a deep-shade clue', async () => {
    const { container, unmount } = await renderBoard({ placed: PLACED_VERTICAL });

    const tile = styleOf(findByTestID(container, 'board-tile-0-0-1x2'));
    const color = rectPalette[0]!;
    expect(tile.backgroundColor).toBe(color);
    // An even frame on all four sides, no one-sided edge.
    expect(tile.borderColor).toBe(tileEdgeColor(color));
    expect(tile.borderWidth).toBe(tileFrameWidth(CELL_SIZE));
    expect(tile.borderBottomWidth).toBeUndefined();
    expect(tile.borderTopColor).toBeUndefined();
    expect(tile.borderRadius).toBe(tileRadius(CELL_SIZE));
    expect(tile).toMatchObject(insetRectFrame(VERTICAL_RECT, CELL_SIZE));

    // Covered cells drop their wells; the clue stays on top of the tile.
    expect(
      findNodes(container, (node) => node.props.testID === 'board-well-0-0'),
    ).toHaveLength(0);
    const clueText = findText(findByTestID(container, 'board-cell-0-0'));
    expect(textOf(clueText!)).toBe('2');
    expect(styleOf(clueText!).color).toBe(tileInkColor(color));

    unmount();
  });

  it('keeps the palette index mapping stable, including modulo wraparound', async () => {
    const placed: readonly PlacedRect[] = [
      { rect: { row: 0, col: 0, width: 1, height: 1 }, colorIndex: 11 },
      { rect: { row: 0, col: 1, width: 1, height: 1 }, colorIndex: 12 },
    ];
    const { container, unmount } = await renderBoard({ placed });

    expect(styleOf(findByTestID(container, 'board-tile-0-0-1x1')).backgroundColor).toBe(
      '#CDB894',
    );
    expect(styleOf(findByTestID(container, 'board-tile-0-1-1x1')).backgroundColor).toBe(
      '#4AA8F0',
    );

    unmount();
  });

  it('keeps the full cell count and square cell geometry', async () => {
    const { container, unmount } = await renderBoard({ placed: PLACED_VERTICAL });

    const cells = cellNodes(container);
    expect(cells).toHaveLength(DEFAULT_PUZZLE.width * DEFAULT_PUZZLE.height);
    for (const cell of cells) {
      const style = styleOf(cell);
      expect(style.width).toBe(CELL_SIZE);
      expect(style.height).toBe(CELL_SIZE);
    }

    unmount();
  });
});

describe('premium board overlays', () => {
  it('uses the warm preview fill and border', async () => {
    const { container, unmount } = await renderBoard();
    const surface = findByTestID(container, 'board-surface');
    const grant = surface.props.onResponderGrant as
      | ((event: {
          nativeEvent: { locationX: number; locationY: number };
          touchHistory: {
            touchBank: unknown[];
            numberActiveTouches: number;
            indexOfSingleActiveTouch: number;
            mostRecentTimeStamp: number;
          };
        }) => void)
      | undefined;

    expect(typeof grant).toBe('function');
    await act(async () => {
      grant!({
        nativeEvent: { locationX: 10, locationY: 10 },
        touchHistory: {
          touchBank: [],
          numberActiveTouches: 0,
          indexOfSingleActiveTouch: 0,
          mostRecentTimeStamp: 0,
        },
      });
    });

    const previewStyle = styleOf(findByTestID(container, 'board-preview'));
    expect(previewStyle.backgroundColor).toBe(twilightColors.previewFill);
    expect(previewStyle.borderColor).toBe(twilightColors.previewBorder);
    expect(previewStyle.borderWidth).toBe(2.5);
    expect(previewStyle.borderRadius).toBe(tileRadius(CELL_SIZE) + 1);

    unmount();
  });

  it('keeps accepted and rejected effects present, traced on the tile frame', async () => {
    const rect = { row: 0, col: 0, width: 2, height: 2 };
    const { container, unmount } = await renderBoard({
      placementEffects: [
        { id: 1, kind: 'accepted', rect },
        { id: 2, kind: 'rejected', rect: { row: 0, col: 2, width: 1, height: 1 } },
      ],
    });

    const accepted = styleOf(findByTestID(container, 'board-effect-1'));
    expect(accepted.borderWidth).toBe(2);
    expect(accepted).toMatchObject(insetRectFrame(rect, CELL_SIZE));

    const rejected = styleOf(findByTestID(container, 'board-effect-2'));
    expect(rejected.backgroundColor).toBe(twilightColors.errorFill);
    expect(rejected.borderColor).toBe(twilightColors.error);

    unmount();
  });

  it('draws a removal target as a red tile in place of its resting tile', async () => {
    const { container, unmount } = await renderBoard({
      placed: PLACED_VERTICAL,
      removalEffect: { id: 9, rect: VERTICAL_RECT },
    });

    expect(seamNodes(container)).toHaveLength(0);

    const removal = styleOf(findByTestID(container, 'board-removal-9'));
    expect(removal.backgroundColor).toBe(twilightColors.error);
    expect(removal).toMatchObject(insetRectFrame(VERTICAL_RECT, CELL_SIZE));

    const clueText = findText(findByTestID(container, 'board-cell-0-0'));
    expect(styleOf(clueText!).color).toBe(twilightColors.clueTextOnFill);

    unmount();
  });
});

describe('placed tiles', () => {
  it('draws one tile per placed rectangle without changing cell geometry', async () => {
    const placed: readonly PlacedRect[] = [
      { rect: { row: 0, col: 0, width: 1, height: 1 }, colorIndex: 0 },
      { rect: { row: 0, col: 1, width: 1, height: 1 }, colorIndex: 1 },
    ];
    const { container, unmount } = await renderBoard({ placed });

    const tiles = seamNodes(container);
    expect(tiles).toHaveLength(placed.length);
    expect(tiles[0]!.props.pointerEvents).toBe('none');

    const first = styleOf(tiles[0]!);
    const second = styleOf(tiles[1]!);
    expect((second.left as number) - (first.left as number)).toBeCloseTo(CELL_SIZE);

    expect(cellNodes(container)).toHaveLength(16);
    expect(typeof findByTestID(container, 'board-surface').props.onResponderGrant).toBe(
      'function',
    );

    unmount();
  });

  it('does not render tiles for an empty board', async () => {
    const { container, unmount } = await renderBoard();

    expect(seamNodes(container)).toHaveLength(0);

    unmount();
  });
});

describe('Twilight board accessibility and interaction', () => {
  it('keeps the shared board renderer wired into Classic and Endless hosts', async () => {
    const classic = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    expect(findByTestID(classic.container, 'board-root')).toBeDefined();
    classic.unmount();

    const endless = await renderTree(
      React.createElement(EndlessPuzzle, {
        puzzle: DEFAULT_PUZZLE,
        ordinal: 0,
        boardSize: BOARD_SIZE,
        onSolved: jest.fn(() => true),
        boardEntranceKey: 'test:0:puzzle',
      }),
    );

    expect(findByTestID(endless.container, 'board-root')).toBeDefined();
    endless.unmount();
  });

  it('does not add accessibility roles or labels to the board or cells', async () => {
    const { container, unmount } = await renderBoard({ placed: PLACED_VERTICAL });

    expect(findByTestID(container, 'board-root').props.accessibilityRole).toBeUndefined();
    expect(findByTestID(container, 'board-root').props.accessibilityLabel).toBeUndefined();
    expect(
      findByTestID(container, 'board-cell-0-0').props.accessibilityRole,
    ).toBeUndefined();
    expect(
      findByTestID(container, 'board-cell-0-0').props.accessibilityLabel,
    ).toBeUndefined();

    unmount();
  });

  it('keeps the gesture surface wired to the pan responder', async () => {
    const { container, unmount } = await renderBoard();
    const surface = findByTestID(container, 'board-surface');

    expect(typeof surface.props.onResponderGrant).toBe('function');
    expect(typeof surface.props.onResponderMove).toBe('function');
    expect(typeof surface.props.onResponderRelease).toBe('function');

    unmount();
  });
});
