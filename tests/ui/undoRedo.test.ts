jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Rigid: 'rigid', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

// The real board turns gestures into rectangles; these tests hand rectangles
// to its `onPlaceRect` directly, so a plain host element stands in for it.
jest.mock('../../src/ui/Board', () => {
  const ReactActual = jest.requireActual('react') as typeof import('react');
  return {
    Board: (props: Record<string, unknown>) =>
      ReactActual.createElement('MockBoard', { ...props, testID: 'mock-board' }),
  };
});

import * as React from 'react';
import { act } from 'react';

import { DEFAULT_PUZZLE } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import { EndlessPuzzle } from '../../src/ui/EndlessPuzzle';
import { GameScreen } from '../../src/ui/GameScreen';
import {
  findByTestID,
  findNode,
  press,
  renderTree,
  textsIn,
  type RendererNode,
} from '../support/testRenderer';

const SOLUTION: readonly Rect[] = DEFAULT_PUZZLE.solution;

function isDisabled(node: RendererNode): boolean {
  return (node.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
}

async function placeOnBoard(container: RendererNode, rect: Rect) {
  const board = findNode(container, (node) => typeof node.props.onPlaceRect === 'function');
  if (board === null) {
    throw new Error('board not found');
  }
  await act(async () => {
    (board.props.onPlaceRect as (rect: Rect) => void)(rect);
  });
}

function placedText(container: RendererNode): string | undefined {
  return textsIn(container).find((text) => text.endsWith('placed'));
}

describe('Undo / Redo buttons', () => {
  it('Classic: undo removes the last rectangle, costs a removal, and redo restores it', async () => {
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: true,
        onNextLevel: jest.fn(),
        rewardedAd: null,
        interstitialAd: null,
      }),
    );
    const { container } = mounted;
    expect(textsIn(findByTestID(container, 'classic-undo-button'))).toContain('Undo');
    expect(isDisabled(findByTestID(container, 'classic-undo-button'))).toBe(true);
    expect(isDisabled(findByTestID(container, 'classic-redo-button'))).toBe(true);

    await placeOnBoard(container, SOLUTION[0]!);
    expect(placedText(container)).toBe('1 placed');
    expect(isDisabled(findByTestID(container, 'classic-undo-button'))).toBe(false);

    await press(findByTestID(container, 'classic-undo-button'));
    expect(placedText(container)).toBe('0 placed');
    expect(isDisabled(findByTestID(container, 'classic-redo-button'))).toBe(false);

    await press(findByTestID(container, 'classic-redo-button'));
    expect(placedText(container)).toBe('1 placed');
    mounted.unmount();
  });

  it('Endless: undoing a placement reports a committed removal', async () => {
    const onRemovalCountChange = jest.fn();
    const mounted = await renderTree(
      React.createElement(EndlessPuzzle, {
        puzzle: DEFAULT_PUZZLE,
        ordinal: 0,
        boardSize: 320,
        onSolved: () => true,
        onRemovalCountChange,
      }),
    );
    const { container } = mounted;
    expect(isDisabled(findByTestID(container, 'endless-undo-button'))).toBe(true);

    await placeOnBoard(container, SOLUTION[0]!);
    await press(findByTestID(container, 'endless-undo-button'));
    expect(onRemovalCountChange).toHaveBeenLastCalledWith(1);
    expect(isDisabled(findByTestID(container, 'endless-undo-button'))).toBe(true);

    await press(findByTestID(container, 'endless-redo-button'));
    expect(isDisabled(findByTestID(container, 'endless-undo-button'))).toBe(false);
    expect(onRemovalCountChange).toHaveBeenCalledTimes(1);
    mounted.unmount();
  });
});
