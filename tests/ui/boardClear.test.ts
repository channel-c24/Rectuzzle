import * as React from 'react';
import { act, useState } from 'react';

import { DEFAULT_PUZZLE } from '../../src/data';
import type { PlacedRect } from '../../src/state/gameReducer';
import { Board } from '../../src/ui/Board';
import { findNodes, renderTree, type RendererNode } from '../support/testRenderer';

jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const PLACED: readonly PlacedRect[] = [
  { rect: { row: 0, col: 0, width: 1, height: 2 }, colorIndex: 0 },
  { rect: { row: 2, col: 1, width: 2, height: 1 }, colorIndex: 3 },
];

type Snapshot = { readonly placed: readonly PlacedRect[]; readonly clearKey: number };
let setSnapshot: ((next: Snapshot) => void) | null = null;

function Harness(): React.ReactElement {
  const [snapshot, set] = useState<Snapshot>({ placed: PLACED, clearKey: 0 });
  setSnapshot = set;
  return React.createElement(Board, {
    puzzle: DEFAULT_PUZZLE,
    placed: snapshot.placed,
    clearKey: snapshot.clearKey,
    boardSize: 320,
    onPlaceRect: jest.fn(),
    onTapCell: jest.fn(),
  });
}

function withPrefix(root: RendererNode, prefix: string): RendererNode[] {
  return findNodes(
    root,
    (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith(prefix),
  );
}

describe('Board restart clear effect', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    setSnapshot = null;
  });

  it('plays the removal effect on the tiles that were on the board when the clear key changes', async () => {
    const mounted = await renderTree(React.createElement(Harness));
    try {
      expect(withPrefix(mounted.container, 'board-tile-')).toHaveLength(2);
      expect(withPrefix(mounted.container, 'board-removal-')).toHaveLength(0);

      await act(async () => {
        setSnapshot?.({ placed: [], clearKey: 1 });
      });

      expect(withPrefix(mounted.container, 'board-tile-')).toHaveLength(0);
      const clearing = withPrefix(mounted.container, 'board-removal-');
      expect(clearing.map((node) => node.props.testID)).toEqual([
        'board-removal-1-clear-0-0-1x2',
        'board-removal-1-clear-2-1-2x1',
      ]);
      expect(clearing.every((node) => node.props.pointerEvents === 'none')).toBe(true);

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(withPrefix(mounted.container, 'board-removal-')).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('shows nothing when the board was already empty', async () => {
    const mounted = await renderTree(React.createElement(Harness));
    try {
      await act(async () => {
        setSnapshot?.({ placed: [], clearKey: 0 });
      });
      await act(async () => {
        setSnapshot?.({ placed: [], clearKey: 1 });
      });
      expect(withPrefix(mounted.container, 'board-removal-')).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });
});
