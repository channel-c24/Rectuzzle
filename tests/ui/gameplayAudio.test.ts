import * as ExpoAudio from 'expo-audio';
import * as React from 'react';
import { act } from 'react';
import { AccessibilityInfo } from 'react-native';

import { DEFAULT_PUZZLE } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import { REMOVAL_FALLBACK_GRACE_MS, REMOVAL_FEEDBACK_MS } from '../../src/ui/endlessRemoval';
import { EndlessPuzzle } from '../../src/ui/EndlessPuzzle';
import { AUDIO_FEATURE } from '../../src/ui/audioFeature';
import { GameScreen } from '../../src/ui/GameScreen';
import {
  findByTestID,
  findNodes,
  press,
  renderTree,
  styleOf,
  type MountedTree,
} from '../support/testRenderer';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

interface MockPlayer {
  readonly play: jest.Mock;
  readonly pause: jest.Mock;
  readonly seekTo: jest.Mock;
  readonly remove: jest.Mock;
}

const audioMock = (
  ExpoAudio as unknown as {
    __audioMock: { players: MockPlayer[]; reset: () => void };
  }
).__audioMock;

const SOLUTION = DEFAULT_PUZZLE.solution;
const INVALID: Rect = { row: 0, col: 0, width: 1, height: 1 };

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

/**
 * Drives timers while keeping React updates inside `act`. Under the Jest
 * environment the native animated driver completes `Animated.timing` on a
 * 16 ms timer, which is the real removal commit callback.
 */
async function advanceTimers(ms: number): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

function boardCellSize(mounted: MountedTree, columns: number): number {
  const root = findByTestID(mounted.container, 'board-root');
  const width = styleOf(root).width;
  if (typeof width !== 'number') {
    throw new Error('Expected a numeric board width.');
  }
  // Board's 2px frame on each side is not part of the cell grid.
  return (width - 4) / columns;
}

interface Point {
  readonly row: number;
  readonly col: number;
}

/**
 * PanResponder derives its gesture state from the responder event's touch
 * history. These helpers build the minimum shape it reads so component tests
 * can exercise the real Board gesture path without a device.
 */
function touchHistory(
  currentX: number,
  currentY: number,
  previousX: number,
  previousY: number,
  timestamp: number,
) {
  return {
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: timestamp,
    touchBank: [
      {
        touchActive: true,
        startPageX: previousX,
        startPageY: previousY,
        startTimeStamp: 1,
        currentPageX: currentX,
        currentPageY: currentY,
        currentTimeStamp: timestamp,
        previousPageX: previousX,
        previousPageY: previousY,
        previousTimeStamp: timestamp - 1,
      },
    ],
  };
}

function eventsAt(mounted: MountedTree) {
  const surface = findByTestID(mounted.container, 'board-surface');
  return {
    grant: surface.props.onResponderGrant as (event: unknown) => void,
    move: surface.props.onResponderMove as (event: unknown) => void,
    release: surface.props.onResponderRelease as (event: unknown) => void,
  };
}

async function gesture(
  mounted: MountedTree,
  start: Point,
  end: Point,
  cellSize: number,
): Promise<void> {
  const { grant, move, release } = eventsAt(mounted);
  const startX = (start.col + 0.5) * cellSize;
  const startY = (start.row + 0.5) * cellSize;
  const sameCell = start.row === end.row && start.col === end.col;
  // A same-cell drag still has to clear the movement threshold to classify as
  // a 1x1 rectangle instead of a tap.
  const dx = sameCell ? cellSize * 0.3 : (end.col - start.col) * cellSize;
  const dy = sameCell ? 0 : (end.row - start.row) * cellSize;

  await act(async () => {
    grant({
      nativeEvent: { locationX: startX, locationY: startY },
      touchHistory: touchHistory(startX, startY, startX, startY, 1),
    });
    move({
      nativeEvent: {},
      touchHistory: touchHistory(startX + dx, startY + dy, startX, startY, 2),
    });
    release({
      nativeEvent: {},
      touchHistory: touchHistory(startX + dx, startY + dy, startX, startY, 2),
    });
  });
}

async function placeRect(mounted: MountedTree, rect: Rect, cellSize: number): Promise<void> {
  await gesture(
    mounted,
    { row: rect.row, col: rect.col },
    { row: rect.row + rect.height - 1, col: rect.col + rect.width - 1 },
    cellSize,
  );
}

async function tapCell(mounted: MountedTree, point: Point, cellSize: number): Promise<void> {
  const { grant, release } = eventsAt(mounted);
  const x = (point.col + 0.5) * cellSize;
  const y = (point.row + 0.5) * cellSize;
  const history = touchHistory(x, y, x, y, 1);

  await act(async () => {
    grant({ nativeEvent: { locationX: x, locationY: y }, touchHistory: history });
    release({ nativeEvent: {}, touchHistory: history });
  });
}

function placedSeamCount(mounted: MountedTree): number {
  return findNodes(mounted.container, (node) =>
    typeof node.props.testID === 'string' && node.props.testID.startsWith('board-seam-'),
  ).length;
}

beforeEach(() => {
  // These suites cover the preserved BUILD-14 audio behavior.
  AUDIO_FEATURE.enabled = true;
  audioMock.reset();
});

describe('Classic placement and completion', () => {
  it('plays one placement sound for an accepted non-winning placement', async () => {
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, SOLUTION[0]!, cellSize);
      await flush();

      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);
      expect(audioMock.players[2]!.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('plays only the rejection sound for a rejected placement', async () => {
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, INVALID, cellSize);
      await flush();

      // Players are created in order: placement, removal, classic, endless, rejected.
      audioMock.players.forEach((player, index) => {
        expect(player.play).toHaveBeenCalledTimes(index === 4 ? 1 : 0);
      });
    } finally {
      mounted.unmount();
    }
  });

  it('plays only the Classic completion sound on the winning placement, exactly once', async () => {
    const onSolved = jest.fn();
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved,
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();

      expect(onSolved).toHaveBeenCalledTimes(1);
      expect(placedSeamCount(mounted)).toBe(SOLUTION.length);
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(SOLUTION.length - 1);
      expect(audioMock.players[2]!.play).toHaveBeenCalledTimes(1);
      expect(audioMock.players[3]!.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('sounds the completion again for a valid replay, still once per completion', async () => {
    const onSolved = jest.fn();
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved,
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      expect(audioMock.players[2]!.play).toHaveBeenCalledTimes(1);

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      expect(placedSeamCount(mounted)).toBe(0);

      for (const rect of SOLUTION) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();

      expect(onSolved).toHaveBeenCalledTimes(2);
      expect(audioMock.players[2]!.play).toHaveBeenCalledTimes(2);
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes((SOLUTION.length - 1) * 2);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps ordinary buttons silent', async () => {
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await press(findByTestID(mounted.container, 'classic-levels-button'));
      await flush();

      for (const player of audioMock.players) {
        expect(player.play).not.toHaveBeenCalled();
      }
    } finally {
      mounted.unmount();
    }
  });

  it('stays silent when Restart commits placed rectangles, then sounds ordinary removals', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      const removalPlayer = audioMock.players[1]!;

      for (const rect of SOLUTION.slice(0, 3)) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // Restart commits the three placed rectangles as removals, but the
      // restart penalty must never play the removal sound.
      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // Ordinary committed removals keep their single removal sound.
      const target = SOLUTION[0]!;
      await placeRect(mounted, target, cellSize);
      await flush();
      await tapCell(mounted, { row: target.row, col: target.col }, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      await advanceTimers(16);
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
      jest.useRealTimers();
    }
  });

  it('keeps playing placement sounds while Reduced Motion is enabled', async () => {
    const reduceMotion = AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock;
    reduceMotion.mockResolvedValue(true);

    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      await flush();
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, SOLUTION[0]!, cellSize);
      await flush();

      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);
    } finally {
      reduceMotion.mockResolvedValue(false);
      mounted.unmount();
    }
  });

  it('plays exactly one removal sound only after a Classic removal commits', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const mounted = await renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      const target = SOLUTION[0]!;
      const removalPlayer = audioMock.players[1]!;

      await placeRect(mounted, target, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // A tap with no placed rectangle starts no removal and stays silent.
      await tapCell(mounted, { row: 2, col: 1 }, cellSize);
      await flush();
      await advanceTimers(REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // Start a real removal, then restart while its animation is pending so
      // the late callback cannot commit a removal.
      await tapCell(mounted, { row: target.row, col: target.col }, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await advanceTimers(REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // A committed removal plays exactly once, and no stale callback repeats it.
      await placeRect(mounted, target, cellSize);
      await flush();
      await tapCell(mounted, { row: target.row, col: target.col }, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      await advanceTimers(16);
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);

      await advanceTimers(REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
      jest.useRealTimers();
    }
  });
});

describe('Endless placement and completion', () => {
  function renderEndless(onSolved: jest.Mock) {
    return renderTree(
      React.createElement(EndlessPuzzle, {
        puzzle: DEFAULT_PUZZLE,
        ordinal: 1,
        boardSize: 324,
        onSolved,
      }),
    );
  }

  it('plays only the distinct Endless completion sound for an accepted solve', async () => {
    const onSolved = jest.fn(() => true);
    const mounted = await renderEndless(onSolved);

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();

      expect(onSolved).toHaveBeenCalledTimes(1);
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(SOLUTION.length - 1);
      expect(audioMock.players[3]!.play).toHaveBeenCalledTimes(1);
      expect(audioMock.players[2]!.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('rolls back a rejected solve and plays no completion sound', async () => {
    const onSolved = jest.fn(() => false);
    const mounted = await renderEndless(onSolved);

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();

      expect(onSolved).toHaveBeenCalledTimes(1);
      expect(placedSeamCount(mounted)).toBe(SOLUTION.length - 1);
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(SOLUTION.length - 1);
      expect(audioMock.players[3]!.play).not.toHaveBeenCalled();
      expect(audioMock.players[2]!.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('keeps a non-winning accepted placement on the shared placement sound', async () => {
    const onSolved = jest.fn(() => true);
    const mounted = await renderEndless(onSolved);

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, SOLUTION[0]!, cellSize);
      await flush();

      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);
      expect(audioMock.players[3]!.play).not.toHaveBeenCalled();
      expect(onSolved).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('stays silent when tapping a committed removal is not yet complete', async () => {
    const mounted = await renderEndless(jest.fn(() => true));

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, SOLUTION[0]!, cellSize);
      await flush();
      const removalPlayer = audioMock.players[1]!;
      expect(removalPlayer.play).not.toHaveBeenCalled();

      await tapCell(mounted, { row: SOLUTION[0]!.row, col: SOLUTION[0]!.col }, cellSize);
      await flush();

      // The removal is still animating; no sound until the committed count
      // actually increases, which is covered by the removal-count suite.
      expect(removalPlayer.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('plays exactly one removal sound only after an Endless removal commits', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const mounted = await renderEndless(jest.fn(() => true));

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      const target = SOLUTION[0]!;
      const removalPlayer = audioMock.players[1]!;

      await placeRect(mounted, target, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // A tap with no placed rectangle starts no removal and stays silent.
      await tapCell(mounted, { row: 2, col: 1 }, cellSize);
      await flush();
      await advanceTimers(REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // Start the real removal: silent at tap-start, silent while pending.
      await tapCell(mounted, { row: target.row, col: target.col }, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // A duplicate tap during the pending removal is ignored.
      await tapCell(mounted, { row: 2, col: 1 }, cellSize);
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // The animation callback commits the removal exactly once.
      await advanceTimers(16);
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);

      // The fallback timer was cleared, so a stale commit cannot duplicate it.
      await advanceTimers(REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
      jest.useRealTimers();
    }
  });
});
