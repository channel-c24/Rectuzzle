import * as ExpoAudio from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as React from 'react';
import { act } from 'react';
import { AccessibilityInfo } from 'react-native';

import { DEFAULT_PUZZLE } from '../../src/data';
import { SettingsProvider } from '../../src/settings/SettingsProvider';
import {
  SETTINGS_KEY,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { REMOVAL_FEEDBACK_MS } from '../../src/ui/endlessRemoval';
import { AUDIO_FEATURE } from '../../src/ui/audioFeature';
import { Board } from '../../src/ui/Board';
import { Button } from '../../src/ui/components/Button';
import { TutorialScreen } from '../../src/ui/TutorialScreen';
import {
  findByTestID,
  findNode,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
  textsIn,
  type MountedTree,
  finishBoardClear,
} from '../support/testRenderer';
import { TUTORIAL_PUZZLE } from '../../src/tutorial/tutorialPuzzle';

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

const impactAsync = Haptics.impactAsync as unknown as jest.Mock;
const audioMock = (
  ExpoAudio as unknown as {
    __audioMock: {
      players: { play: jest.Mock }[];
      reset: () => void;
    };
  }
).__audioMock;

const SOLUTION = TUTORIAL_PUZZLE.solution;
const RECT_0 = SOLUTION[0]!;
const RECT_1 = SOLUTION[1]!;
const RECT_2 = SOLUTION[2]!;
const RECT_3 = SOLUTION[3]!;
const RECT_4 = SOLUTION[4]!;

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

function settingsRecord(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
  return {
    version: 1,
    hapticsEnabled: true,
    soundEnabled: true,
    classicTutorialCompleted: false,
    language: null,
    theme: 'dark',
    seenModeIntros: { classic: true, endless: true },
    ...overrides,
  };
}

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

interface RenderedTutorial {
  readonly mounted: MountedTree;
  readonly onCompleted: jest.Mock;
  readonly onSkip: jest.Mock;
  readonly onExit: jest.Mock;
}

async function renderTutorial(): Promise<RenderedTutorial> {
  const storage = new MemoryStorage({
    [SETTINGS_KEY]: serializeSettings(settingsRecord()),
  });
  const onCompleted = jest.fn();
  const onSkip = jest.fn();
  const onExit = jest.fn();
  const mounted = await renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(TutorialScreen, {
        onCompleted,
        onSkip,
        onExit,
      }),
    }),
  );
  await flush();

  return { mounted, onCompleted, onSkip, onExit };
}

async function start(mounted: MountedTree): Promise<void> {
  await press(findByTestID(mounted.container, 'tutorial-start-button'));
  await flush();
}

function boardCellSize(mounted: MountedTree, columns: number): number {
  const root = findByTestID(mounted.container, 'board-root');
  const width = styleOf(root).width;
  if (typeof width !== 'number') {
    throw new Error('Expected a numeric board width.');
  }
  return (width - 4) / columns;
}

interface Point {
  readonly row: number;
  readonly col: number;
}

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
  startPoint: Point,
  endPoint: Point,
  cellSize: number,
): Promise<void> {
  const { grant, move, release } = eventsAt(mounted);
  const startX = (startPoint.col + 0.5) * cellSize;
  const startY = (startPoint.row + 0.5) * cellSize;
  const sameCell =
    startPoint.row === endPoint.row && startPoint.col === endPoint.col;
  const dx = sameCell
    ? cellSize * 0.3
    : (endPoint.col - startPoint.col) * cellSize;
  const dy = sameCell ? 0 : (endPoint.row - startPoint.row) * cellSize;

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

async function placeRect(
  mounted: MountedTree,
  rect: { readonly row: number; readonly col: number; readonly width: number; readonly height: number },
  cellSize: number,
): Promise<void> {
  await gesture(
    mounted,
    { row: rect.row, col: rect.col },
    { row: rect.row + rect.height - 1, col: rect.col + rect.width - 1 },
    cellSize,
  );
}

async function tapCell(
  mounted: MountedTree,
  point: Point,
  cellSize: number,
): Promise<void> {
  const { grant, release } = eventsAt(mounted);
  const x = (point.col + 0.5) * cellSize;
  const y = (point.row + 0.5) * cellSize;
  const history = touchHistory(x, y, x, y, 1);

  await act(async () => {
    grant({ nativeEvent: { locationX: x, locationY: y }, touchHistory: history });
    release({ nativeEvent: {}, touchHistory: history });
  });
}

function stepText(mounted: MountedTree): string {
  return textOf(findByTestID(mounted.container, 'tutorial-step'));
}

beforeEach(() => {
  AUDIO_FEATURE.enabled = false;
  audioMock.reset();
  impactAsync.mockReset();
  impactAsync.mockImplementation(() => Promise.resolve());
  const reduceMotion = AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock;
  reduceMotion.mockResolvedValue(false);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Tutorial welcome', () => {
  it('shows the welcome card with Start and Skip but no board', async () => {
    const { mounted } = await renderTutorial();

    try {
      const texts = textsIn(mounted.container);
      expect(texts).toContain('Welcome to Classic');
      expect(texts).toContain('Start');
      expect(texts).toContain('Skip tutorial');
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'board-root'),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('starts the first stage from the Start button', async () => {
    const { mounted, onCompleted } = await renderTutorial();

    try {
      await start(mounted);

      expect(stepText(mounted)).toBe('Step 1 of 5');
      expect(findByTestID(mounted.container, 'tutorial-instruction')).toBeTruthy();
      expect(findByTestID(mounted.container, 'board-root')).toBeTruthy();
      expect(findByTestID(mounted.container, 'board-hint')).toBeTruthy();
      expect(onCompleted).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('skips permanently without completing the board', async () => {
    const { mounted, onSkip, onExit, onCompleted } = await renderTutorial();

    try {
      await press(findByTestID(mounted.container, 'tutorial-skip-button'));

      expect(onSkip).toHaveBeenCalledTimes(1);
      expect(onExit).not.toHaveBeenCalled();
      expect(onCompleted).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });
});

describe('Tutorial stages', () => {
  it('advances through all five accepted placements and completes exactly once', async () => {
    const { mounted, onCompleted, onExit } = await renderTutorial();

    try {
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      expect(findByTestID(mounted.container, 'board-hint')).toBeTruthy();

      await placeRect(mounted, RECT_0, cellSize);
      await flush();
      expect(stepText(mounted)).toBe('Step 2 of 5');
      expect(findByTestID(mounted.container, 'board-hint')).toBeTruthy();

      await placeRect(mounted, RECT_1, cellSize);
      await flush();
      expect(stepText(mounted)).toBe('Step 3 of 5');
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'board-hint'),
      ).toBeNull();

      await placeRect(mounted, RECT_2, cellSize);
      await flush();
      expect(stepText(mounted)).toBe('Step 4 of 5');
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'board-hint'),
      ).toBeNull();

      await placeRect(mounted, RECT_3, cellSize);
      await flush();
      expect(stepText(mounted)).toBe('Step 5 of 5');
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'board-hint'),
      ).toBeNull();
      expect(onCompleted).not.toHaveBeenCalled();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'tutorial-complete'),
      ).toBeNull();

      await placeRect(mounted, RECT_4, cellSize);
      await flush();

      expect(onCompleted).toHaveBeenCalledTimes(1);
      expect(findByTestID(mounted.container, 'tutorial-complete')).toBeTruthy();
      expect(
        findNode(mounted.container, (node) => node.props.testID === 'board-root'),
      ).toBeNull();

      await press(findByTestID(mounted.container, 'tutorial-continue-button'));
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(onCompleted).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('does not advance on an invalid placement', async () => {
    const { mounted, onCompleted } = await renderTutorial();

    try {
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);

      // This 2x1 contains both 4 clues and must be rejected.
      await placeRect(mounted, { row: 2, col: 0, width: 2, height: 1 }, cellSize);
      await flush();

      expect(stepText(mounted)).toBe('Step 1 of 5');
      expect(onCompleted).not.toHaveBeenCalled();
      expect(textsIn(mounted.container)).toContain(
        'Rectangle must contain exactly one clue (found 2).',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('regresses a stage when a placed rectangle is removed', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const { mounted, onCompleted } = await renderTutorial();

    try {
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);

      await placeRect(mounted, RECT_0, cellSize);
      await flush();
      expect(stepText(mounted)).toBe('Step 2 of 5');

      await tapCell(mounted, { row: RECT_0.row, col: RECT_0.col }, cellSize);
      await act(async () => {
        jest.advanceTimersByTime(REMOVAL_FEEDBACK_MS + 100);
      });
      await flush();

      expect(stepText(mounted)).toBe('Step 1 of 5');
      expect(findByTestID(mounted.container, 'board-hint')).toBeTruthy();
      expect(onCompleted).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('restarts to step 1 without completing', async () => {
    const { mounted, onCompleted } = await renderTutorial();

    try {
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);

      await placeRect(mounted, RECT_0, cellSize);
      await flush();
      expect(stepText(mounted)).toBe('Step 2 of 5');

      await press(findByTestID(mounted.container, 'tutorial-restart-button'));
      await flush();
      await finishBoardClear();

      expect(stepText(mounted)).toBe('Step 1 of 5');
      expect(onCompleted).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('exits midway without completing or skipping', async () => {
    const { mounted, onExit, onSkip, onCompleted } = await renderTutorial();

    try {
      await start(mounted);
      await press(findByTestID(mounted.container, 'tutorial-exit-button'));

      expect(onExit).toHaveBeenCalledTimes(1);
      expect(onSkip).not.toHaveBeenCalled();
      expect(onCompleted).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });
});

describe('Tutorial completion guard', () => {
  it('never calls completion twice when the parent re-renders after winning', async () => {
    const completed = jest.fn();

    function Harness(): React.ReactElement {
      const [, setTick] = React.useState(0);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(TutorialScreen, {
          onCompleted: () => {
            completed();
            setTick((value) => value + 1);
          },
          onSkip: () => undefined,
          onExit: () => undefined,
        }),
        React.createElement(Button, {
          label: 'rerender',
          onPress: () => setTick((value) => value + 1),
          testID: 'tutorial-rerender-button',
        }),
      );
    }

    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(settingsRecord()),
    });
    const mounted = await renderTree(
      React.createElement(SettingsProvider, {
        storage,
        children: React.createElement(Harness),
      }),
    );

    try {
      await flush();
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);

      for (const rect of SOLUTION) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      expect(completed).toHaveBeenCalledTimes(1);

      await press(findByTestID(mounted.container, 'tutorial-rerender-button'));
      await press(findByTestID(mounted.container, 'tutorial-rerender-button'));
      await flush();

      expect(completed).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('Tutorial accessibility and feedback', () => {
  it('keeps haptics active while audio remains globally disabled', async () => {
    const { mounted } = await renderTutorial();

    try {
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      await placeRect(mounted, RECT_0, cellSize);
      await flush();

      expect(impactAsync).toHaveBeenCalledWith('light');
      for (const player of audioMock.players) {
        expect(player.play).not.toHaveBeenCalled();
      }
      expect(AUDIO_FEATURE.enabled).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('stays usable with Reduced Motion enabled', async () => {
    const reduceMotion = AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock;
    reduceMotion.mockResolvedValue(true);
    const { mounted, onCompleted } = await renderTutorial();

    try {
      await flush();
      await start(mounted);
      const cellSize = boardCellSize(mounted, TUTORIAL_PUZZLE.width);
      await placeRect(mounted, RECT_0, cellSize);
      await flush();

      expect(stepText(mounted)).toBe('Step 2 of 5');
      expect(findByTestID(mounted.container, 'board-hint')).toBeTruthy();
      expect(onCompleted).not.toHaveBeenCalled();
    } finally {
      reduceMotion.mockResolvedValue(false);
      mounted.unmount();
    }
  });
});

describe('Board hint regression', () => {
  it('does not render a hint for normal boards that omit the optional prop', async () => {
    const mounted = await renderTree(
      React.createElement(Board, {
        puzzle: DEFAULT_PUZZLE,
        placed: [],
        boardSize: 320,
        onPlaceRect: jest.fn(),
        onTapCell: jest.fn(),
      }),
    );

    try {
      expect(
        findNodes(
          mounted.container,
          (node) => node.props.testID === 'board-hint',
        ),
      ).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });
});
