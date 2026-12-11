jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Rigid: 'rigid', Medium: 'medium' },
  impactAsync: jest.fn(() => Promise.resolve()),
}));

import * as React from 'react';
import { act } from 'react';
import { StyleSheet } from 'react-native';

import { DEFAULT_PUZZLE } from '../../src/data';
import type { PlacedRect } from '../../src/state/gameReducer';
import { Board } from '../../src/ui/Board';
import { EndlessPuzzle } from '../../src/ui/EndlessPuzzle';
import { GameScreen } from '../../src/ui/GameScreen';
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
const CELL_SIZE = (BOARD_SIZE - 4) / DEFAULT_PUZZLE.width;
const VERTICAL_RECT = { row: 0, col: 0, width: 1, height: 2 } as const;
const PLACED_VERTICAL: readonly PlacedRect[] = [{ rect: VERTICAL_RECT, colorIndex: 0 }];
const EMPTY_CELL = 'board-cell-0-1';
const CLUE_CELL = 'board-cell-1-1';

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
      typeof node.props.testID === 'string' && node.props.testID.startsWith('board-seam-'),
  );
}

function cellNodes(root: RendererNode): RendererNode[] {
  return findNodes(
    root,
    (node) =>
      typeof node.props.testID === 'string' && node.props.testID.startsWith('board-cell-'),
  );
}

describe('Twilight board appearance', () => {
  it('uses the approved board frame and background without changing the board size', async () => {
    const { container, unmount } = await renderBoard();
    const board = styleOf(findByTestID(container, 'board-root'));

    expect(board.backgroundColor).toBe('#0E0A1C');
    expect(board.borderColor).toBe('#2B2347');
    expect(board.borderWidth).toBe(2);
    expect(board.borderRadius).toBe(10);
    expect(board.width).toBe(BOARD_SIZE);
    expect(board.height).toBe(BOARD_SIZE);

    unmount();
  });

  it('uses the approved empty-cell, clue-cell, and cell-border styling', async () => {
    const { container, unmount } = await renderBoard();

    const empty = styleOf(findByTestID(container, EMPTY_CELL));
    expect(empty.backgroundColor).toBe('#1E1836');
    expect(empty.borderColor).toBe('#3B3159');
    expect(empty.borderWidth).toBe(StyleSheet.hairlineWidth);
    expect(empty.width).toBe(CELL_SIZE);
    expect(empty.height).toBe(CELL_SIZE);

    const clue = findByTestID(container, CLUE_CELL);
    const clueStyle = styleOf(clue);
    expect(clueStyle.backgroundColor).toBe('#4A3D6E');
    expect(clueStyle.borderColor).toBe('#3B3159');

    const clueText = findText(clue);
    expect(clueText).not.toBeNull();
    expect(textOf(clueText!)).toBe('3');
    expect(styleOf(clueText!).color).toBe('#FFF7E8');

    unmount();
  });

  it('renders filled cells with the live Twilight palette and dark clue text', async () => {
    const { container, unmount } = await renderBoard({ placed: PLACED_VERTICAL });

    const top = findByTestID(container, 'board-cell-0-0');
    const bottom = findByTestID(container, 'board-cell-1-0');
    const topStyle = styleOf(top);
    const bottomStyle = styleOf(bottom);

    expect(topStyle.backgroundColor).toBe(rectPalette[0]);
    expect(bottomStyle.backgroundColor).toBe(rectPalette[0]);
    expect(topStyle.borderColor).toBe('#3B3159');

    const clueText = findText(top);
    expect(clueText).not.toBeNull();
    expect(textOf(clueText!)).toBe('2');
    expect(styleOf(clueText!).color).toBe('#1A1024');

    expect(topStyle.borderTopLeftRadius).toBe(6);
    expect(topStyle.borderTopRightRadius).toBe(6);
    expect(bottomStyle.borderBottomLeftRadius).toBe(6);
    expect(bottomStyle.borderBottomRightRadius).toBe(6);

    unmount();
  });

  it('keeps the palette index mapping stable, including modulo wraparound', async () => {
    const placed: readonly PlacedRect[] = [
      { rect: { row: 0, col: 0, width: 1, height: 1 }, colorIndex: 11 },
      { rect: { row: 0, col: 1, width: 1, height: 1 }, colorIndex: 12 },
    ];
    const { container, unmount } = await renderBoard({ placed });

    expect(styleOf(findByTestID(container, 'board-cell-0-0')).backgroundColor).toBe(
      '#D9C7AE',
    );
    expect(styleOf(findByTestID(container, 'board-cell-0-1')).backgroundColor).toBe(
      '#5BC0FF',
    );

    unmount();
  });

  it('keeps the full cell count and square cell geometry', async () => {
    const { container, unmount } = await renderBoard();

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

describe('Twilight board overlays', () => {
  it('uses the approved preview fill and border', async () => {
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

    const preview = findByTestID(container, 'board-preview');
    const previewStyle = styleOf(preview);
    expect(previewStyle.backgroundColor).toBe('rgba(255, 209, 102, 0.20)');
    expect(previewStyle.borderColor).toBe('#FFE3A3');
    expect(previewStyle.borderWidth).toBe(2);
    expect(previewStyle.borderRadius).toBe(6);

    unmount();
  });

  it('keeps accepted and rejected effects present with their semantic Twilight colors', async () => {
    const { container, unmount } = await renderBoard({
      placementEffects: [
        { id: 1, kind: 'accepted', rect: { row: 0, col: 0, width: 2, height: 2 } },
        { id: 2, kind: 'rejected', rect: { row: 0, col: 2, width: 1, height: 1 } },
      ],
    });

    const accepted = styleOf(findByTestID(container, 'board-effect-1'));
    expect(accepted.backgroundColor).toBe('rgba(88, 223, 166, 0.16)');
    expect(accepted.borderColor).toBe(twilightColors.success);
    expect(accepted.borderWidth).toBe(2);
    expect(accepted.left).toBe(0);
    expect(accepted.top).toBe(0);
    expect(accepted.width).toBe(CELL_SIZE * 2);
    expect(accepted.height).toBe(CELL_SIZE * 2);

    const rejected = styleOf(findByTestID(container, 'board-effect-2'));
    expect(rejected.backgroundColor).toBe('rgba(242, 112, 126, 0.16)');
    expect(rejected.borderColor).toBe(twilightColors.error);

    unmount();
  });

  it('uses the error fill for a removal target and boardBackground for its border', async () => {
    const { container, unmount } = await renderBoard({
      placed: PLACED_VERTICAL,
      removalEffect: { id: 9, rect: VERTICAL_RECT },
    });

    expect(styleOf(findByTestID(container, 'board-cell-0-0')).backgroundColor).toBe(
      twilightColors.error,
    );

    const removal = styleOf(findByTestID(container, 'board-removal-9'));
    expect(removal.backgroundColor).toBe('transparent');
    expect(removal.borderColor).toBe(twilightColors.boardBackground);
    expect(removal.borderWidth).toBe(2);

    unmount();
  });
});

describe('Twilight rectangle seams', () => {
  it('draws one restrained seam per placed rectangle without changing cell geometry', async () => {
    const placed: readonly PlacedRect[] = [
      { rect: { row: 0, col: 0, width: 1, height: 1 }, colorIndex: 0 },
      { rect: { row: 0, col: 1, width: 1, height: 1 }, colorIndex: 1 },
    ];
    const { container, unmount } = await renderBoard({ placed });

    const seams = seamNodes(container);
    expect(seams).toHaveLength(placed.length);

    const first = styleOf(seams[0]!);
    expect(first.left).toBe(0);
    expect(first.top).toBe(0);
    expect(first.width).toBe(CELL_SIZE);
    expect(first.height).toBe(CELL_SIZE);
    expect(first.borderColor).toBe(twilightColors.boardBackground);
    expect(first.borderWidth).toBe(StyleSheet.hairlineWidth);
    expect(first.borderRadius).toBe(6);
    expect(seams[0]!.props.pointerEvents).toBe('none');

    const second = styleOf(seams[1]!);
    expect(second.left).toBe(CELL_SIZE);
    expect(second.width).toBe(CELL_SIZE);

    // The seam is an absolute overlay: the underlying cell geometry, count,
    // and the gesture surface are unchanged.
    expect(cellNodes(container)).toHaveLength(16);
    expect(styleOf(findByTestID(container, 'board-cell-0-0')).width).toBe(CELL_SIZE);
    expect(typeof findByTestID(container, 'board-surface').props.onResponderGrant).toBe(
      'function',
    );

    unmount();
  });

  it('does not render seams for an empty board', async () => {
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
