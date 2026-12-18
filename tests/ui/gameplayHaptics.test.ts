import * as Haptics from 'expo-haptics';
import * as React from 'react';
import { act, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { DEFAULT_PUZZLE } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';
import {
  REMOVAL_FALLBACK_GRACE_MS,
  REMOVAL_FEEDBACK_MS,
  cancelRemoval,
  createRemovalSession,
  startRemoval,
} from '../../src/ui/endlessRemoval';
import * as endlessRemovalModule from '../../src/ui/endlessRemoval';
import { GameScreen } from '../../src/ui/GameScreen';
import {
  REJECTION_PULSE_GAP_MS,
  createHapticFeedback,
  useRemovalCountHaptic,
  type HapticFeedback,
} from '../../src/ui/haptics';
import {
  usePlacementFeedback,
  type PlacementFeedback,
} from '../../src/ui/placementFeedback';
import {
  findByTestID,
  findNodes,
  press,
  renderTree,
  styleOf,
  textsIn,
  type MountedTree,
  finishBoardClear,
} from '../support/testRenderer';

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

const impactAsync = Haptics.impactAsync as unknown as jest.Mock;
const notificationAsync = Haptics.notificationAsync as unknown as jest.Mock;

const SOLUTION = DEFAULT_PUZZLE.solution;
const FIRST = SOLUTION[0]!;
const LAST = SOLUTION[SOLUTION.length - 1]!;
const INVALID: Rect = { row: 0, col: 0, width: 1, height: 1 };

function place(state: GameState, rect: Rect): GameState {
  return gameReducer(state, { type: 'placeRect', rect });
}

function stateWithoutLastPlacement(): GameState {
  return SOLUTION.slice(0, -1).reduce<GameState>(
    (state, rect) => place(state, rect),
    createInitialState(DEFAULT_PUZZLE),
  );
}

function solvedState(): GameState {
  return SOLUTION.reduce<GameState>(
    (state, rect) => place(state, rect),
    createInitialState(DEFAULT_PUZZLE),
  );
}

/** Minimal external store so hook probes can re-render without `rerender`. */
class Store<T> {
  private current: T;
  private readonly listeners = new Set<() => void>();

  constructor(initial: T) {
    this.current = initial;
  }

  get = (): T => this.current;

  set = (next: T): void => {
    this.current = next;
    for (const listener of this.listeners) {
      listener();
    }
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

function useStoreValue<T>(store: Store<T>): T {
  const [value, setValue] = useState<T>(store.get());

  useEffect(() => {
    setValue(store.get());
    return store.subscribe(() => setValue(store.get()));
  }, [store]);

  return value;
}

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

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
 * can drive the real Board gesture path without a device.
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
  return findNodes(
    mounted.container,
    (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('board-tile-'),
  ).length;
}

function removalOverlayCount(mounted: MountedTree): number {
  return findNodes(
    mounted.container,
    (node) =>
      typeof node.props.testID === 'string' && node.props.testID.startsWith('board-removal-'),
  ).length;
}

interface PlacementProbeHandle {
  feedback: PlacementFeedback | null;
}

function PlacementProbe({
  store,
  haptics,
  handle,
  winning,
}: {
  readonly store: Store<GameState>;
  readonly haptics: HapticFeedback;
  readonly handle: PlacementProbeHandle;
  readonly winning?: 'placement' | 'completion';
}): null {
  const state = useStoreValue(store);
  const feedback = usePlacementFeedback(
    state,
    haptics,
    winning === undefined ? undefined : { winningPlacement: winning },
  );
  handle.feedback = feedback;
  return null;
}

interface RemovalProbeState {
  readonly count: number;
  readonly haptics: HapticFeedback;
}

function RemovalProbe({ store }: { readonly store: Store<RemovalProbeState> }): null {
  const value = useStoreValue(store);
  useRemovalCountHaptic(value.count, value.haptics);
  return null;
}

interface SpyHaptics {
  readonly api: HapticFeedback;
  readonly placementAccepted: jest.Mock;
  readonly placementRejected: jest.Mock;
  readonly removal: jest.Mock;
  readonly classicCompletion: jest.Mock;
  readonly cancel: jest.Mock;
}

function createSpyHaptics(): SpyHaptics {
  const cancel = jest.fn();
  const placementAccepted = jest.fn();
  const placementRejected = jest.fn(() => cancel);
  const removal = jest.fn();
  const classicCompletion = jest.fn();

  return {
    api: { placementAccepted, placementRejected, removal, classicCompletion },
    placementAccepted,
    placementRejected,
    removal,
    classicCompletion,
    cancel,
  };
}

function enabledHaptics(): HapticFeedback {
  return createHapticFeedback(() => true);
}

beforeEach(() => {
  impactAsync.mockReset();
  impactAsync.mockImplementation(() => Promise.resolve());
  notificationAsync.mockReset();
  notificationAsync.mockImplementation(() => Promise.resolve());
});

describe('placement feedback haptics', () => {
  it('emits one Light impact for an accepted placement', async () => {
    const store = new Store(createInitialState(DEFAULT_PUZZLE));
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(FIRST);
        store.set(place(store.get(), FIRST));
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenCalledWith('light');
      expect(notificationAsync).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('emits the Rigid double pulse for a rejected placement', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const store = new Store(createInitialState(DEFAULT_PUZZLE));
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(INVALID);
        store.set(place(store.get(), INVALID));
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenLastCalledWith('rigid');

      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS - 1);
      expect(impactAsync).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(1);
      expect(impactAsync).toHaveBeenCalledTimes(2);
      expect(impactAsync).toHaveBeenLastCalledWith('rigid');
    } finally {
      mounted.unmount();
      jest.useRealTimers();
    }
  });

  it('emits Success instead of Light for a Classic winning placement', async () => {
    const store = new Store(stateWithoutLastPlacement());
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
        winning: 'completion',
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(LAST);
        store.set(solvedState());
      });

      expect(notificationAsync).toHaveBeenCalledTimes(1);
      expect(notificationAsync).toHaveBeenCalledWith('success');
      expect(impactAsync).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('emits Success exactly once per completion, including a replay', async () => {
    const store = new Store(stateWithoutLastPlacement());
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
        winning: 'completion',
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(LAST);
        store.set(solvedState());
      });
      expect(notificationAsync).toHaveBeenCalledTimes(1);

      // Restarting clears the board without feedback, then the same puzzle is
      // solved again: a replay must produce exactly one more Success.
      await act(async () => {
        store.set(createInitialState(DEFAULT_PUZZLE));
      });
      await act(async () => {
        store.set(stateWithoutLastPlacement());
      });
      expect(notificationAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.feedback!.registerAttempt(LAST);
        store.set(solvedState());
      });

      expect(notificationAsync).toHaveBeenCalledTimes(2);
      expect(impactAsync).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('keeps Light for a winning placement under the default option (Endless)', async () => {
    const store = new Store(stateWithoutLastPlacement());
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(LAST);
        store.set(solvedState());
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenCalledWith('light');
      expect(notificationAsync).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('does not duplicate feedback when flushPending precedes the state effect', async () => {
    const store = new Store(stateWithoutLastPlacement());
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
        winning: 'completion',
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(LAST);
        const next = solvedState();
        handle.feedback!.flushPending(next);
        store.set(next);
      });

      expect(notificationAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('does not repeat feedback on repeated identical state updates', async () => {
    const store = new Store(createInitialState(DEFAULT_PUZZLE));
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(FIRST);
        store.set(place(store.get(), FIRST));
      });
      expect(impactAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        store.set({ ...store.get() });
      });
      await act(async () => {
        store.set({ ...store.get() });
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('emits nothing for an unrelated state update while an attempt is pending', async () => {
    const start = createInitialState(DEFAULT_PUZZLE);
    const store = new Store(start);
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
      }),
    );

    try {
      await act(async () => {
        handle.feedback!.registerAttempt(FIRST);
        store.set({ ...start, feedback: { kind: 'info', key: 'feedback.removed' } });
      });

      expect(impactAsync).not.toHaveBeenCalled();
      expect(notificationAsync).not.toHaveBeenCalled();

      await act(async () => {
        store.set(place(start, FIRST));
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenCalledWith('light');
    } finally {
      mounted.unmount();
    }
  });

  it('keeps haptics while Reduced Motion only hides the visual effect', async () => {
    const reduceMotion = AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock;
    reduceMotion.mockResolvedValue(true);

    const store = new Store(createInitialState(DEFAULT_PUZZLE));
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: enabledHaptics(),
        handle,
      }),
    );

    try {
      await flush();
      expect(handle.feedback!.effects).toHaveLength(0);

      await act(async () => {
        handle.feedback!.registerAttempt(FIRST);
        store.set(place(store.get(), FIRST));
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(handle.feedback!.effects).toHaveLength(0);
    } finally {
      reduceMotion.mockResolvedValue(false);
      mounted.unmount();
    }
  });

  it('cancels the pending rejection pulse on unmount', async () => {
    const spy = createSpyHaptics();
    const store = new Store(createInitialState(DEFAULT_PUZZLE));
    const handle: PlacementProbeHandle = { feedback: null };
    const mounted = await renderTree(
      React.createElement(PlacementProbe, {
        store,
        haptics: spy.api,
        handle,
      }),
    );

    await act(async () => {
      handle.feedback!.registerAttempt(INVALID);
      store.set(place(store.get(), INVALID));
    });
    expect(spy.placementRejected).toHaveBeenCalledTimes(1);
    expect(spy.cancel).not.toHaveBeenCalled();

    mounted.unmount();

    expect(spy.cancel).toHaveBeenCalledTimes(1);
  });
});

describe('removal count haptics', () => {
  it('does not fire for an initial non-zero count', async () => {
    const spy = createSpyHaptics();
    const store = new Store<RemovalProbeState>({ count: 2, haptics: spy.api });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await flush();
      expect(spy.removal).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('fires exactly once per committed increase', async () => {
    const spy = createSpyHaptics();
    const store = new Store<RemovalProbeState>({ count: 0, haptics: spy.api });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await act(async () => {
        store.set({ count: 1, haptics: spy.api });
      });
      expect(spy.removal).toHaveBeenCalledTimes(1);

      await act(async () => {
        store.set({ count: 2, haptics: spy.api });
      });
      expect(spy.removal).toHaveBeenCalledTimes(2);
    } finally {
      mounted.unmount();
    }
  });

  it('does not fire for unchanged counts, even on a forced re-render', async () => {
    const spy = createSpyHaptics();
    const store = new Store<RemovalProbeState>({ count: 1, haptics: spy.api });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await flush();
      await act(async () => {
        store.set({ count: 1, haptics: spy.api });
      });
      await act(async () => {
        store.set({ count: 1, haptics: createSpyHaptics().api });
      });

      expect(spy.removal).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('does not fire on a decrease or a reset to zero', async () => {
    const spy = createSpyHaptics();
    const store = new Store<RemovalProbeState>({ count: 3, haptics: spy.api });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await act(async () => {
        store.set({ count: 2, haptics: spy.api });
      });
      expect(spy.removal).not.toHaveBeenCalled();

      await act(async () => {
        store.set({ count: 0, haptics: spy.api });
      });
      expect(spy.removal).not.toHaveBeenCalled();

      await act(async () => {
        store.set({ count: 0, haptics: createSpyHaptics().api });
      });
      expect(spy.removal).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('does not replay an increase that happened before haptics was enabled', async () => {
    const spy = createSpyHaptics();
    const store = new Store<RemovalProbeState>({ count: 0, haptics: spy.api });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      // The hook always reports the committed increase; the haptics API itself
      // is what stays silent while the setting is off.
      await act(async () => {
        store.set({ count: 1, haptics: spy.api });
      });
      expect(spy.removal).toHaveBeenCalledTimes(1);

      const enabledSpy = createSpyHaptics();
      await act(async () => {
        store.set({ count: 1, haptics: enabledSpy.api });
      });
      expect(enabledSpy.removal).not.toHaveBeenCalled();

      await act(async () => {
        store.set({ count: 2, haptics: enabledSpy.api });
      });
      expect(enabledSpy.removal).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('maps a committed removal to one Medium impact', async () => {
    const haptics = enabledHaptics();
    const store = new Store<RemovalProbeState>({ count: 0, haptics });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await act(async () => {
        store.set({ count: 1, haptics });
      });

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenCalledWith('medium');
    } finally {
      mounted.unmount();
    }
  });

  it('stays silent for a started but cancelled removal', async () => {
    const haptics = enabledHaptics();
    const withFirst = place(createInitialState(DEFAULT_PUZZLE), FIRST);
    const coord = { row: FIRST.row, col: FIRST.col };
    const store = new Store<RemovalProbeState>({ count: 0, haptics });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      const started = startRemoval(createRemovalSession(), withFirst.placed, coord);
      expect(started.pending).not.toBeNull();

      // Starting and cancelling a removal never touches the committed count.
      cancelRemoval(started.session);
      await flush();

      expect(impactAsync).not.toHaveBeenCalled();

      await act(async () => {
        store.set({ count: 1, haptics });
      });
      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('no longer exposes a tap-start removal haptic', () => {
    const exports = endlessRemovalModule as unknown as Record<string, unknown>;
    expect(exports.scheduleRemovalHaptics).toBeUndefined();
    expect(exports.schedulePlacementHaptics).toBeUndefined();
  });
});

describe('non-gameplay surfaces', () => {
  it('emits nothing on mount or for ordinary Classic buttons', async () => {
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
      expect(impactAsync).not.toHaveBeenCalled();
      expect(notificationAsync).not.toHaveBeenCalled();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await press(findByTestID(mounted.container, 'classic-levels-button'));
      await flush();

      expect(impactAsync).not.toHaveBeenCalled();
      expect(notificationAsync).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });
});

describe('classic restart haptics', () => {
  function renderClassic() {
    return renderTree(
      React.createElement(GameScreen, {
        puzzle: DEFAULT_PUZZLE,
        onExit: jest.fn(),
        onSolved: jest.fn(),
        hasNextLevel: false,
        onNextLevel: jest.fn(),
      }),
    );
  }

  function mediumCalls(): unknown[][] {
    return impactAsync.mock.calls.filter(([style]) => style === 'medium');
  }

  it('emits exactly one removal haptic for one placed rectangle', async () => {
    const mounted = await renderClassic();

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, FIRST, cellSize);
      await flush();
      impactAsync.mockClear();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();

      expect(mediumCalls()).toHaveLength(1);
      expect(placedSeamCount(mounted)).toBe(0);
    } finally {
      mounted.unmount();
    }
  });

  it('emits one haptic, not one per rectangle, for three placed rectangles', async () => {
    const mounted = await renderClassic();

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION.slice(0, 3)) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      impactAsync.mockClear();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();

      expect(mediumCalls()).toHaveLength(1);
      expect(placedSeamCount(mounted)).toBe(0);
    } finally {
      mounted.unmount();
    }
  });

  it('emits one haptic for five placed rectangles', async () => {
    const mounted = await renderClassic();

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION.slice(0, 5)) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      impactAsync.mockClear();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();

      expect(mediumCalls()).toHaveLength(1);
    } finally {
      mounted.unmount();
    }
  });

  it('pops the placed tiles away before the board resets', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const mounted = await renderClassic();

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      for (const rect of SOLUTION.slice(0, 3)) {
        await placeRect(mounted, rect, cellSize);
      }
      await flush();
      impactAsync.mockClear();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();

      // The tiles leave through the clear overlay, not the red removal one,
      // and the reset (with its single haptic) waits for the animation.
      const clearing = findNodes(
        mounted.container,
        (node) =>
          typeof node.props.testID === 'string' && node.props.testID.startsWith('board-clear-'),
      );
      expect(clearing).toHaveLength(3);
      expect(removalOverlayCount(mounted)).toBe(0);
      expect(mediumCalls()).toHaveLength(0);

      // A second press while clearing changes nothing.
      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await finishBoardClear();
      await flush();

      expect(mediumCalls()).toHaveLength(1);
      expect(placedSeamCount(mounted)).toBe(0);
      expect(
        findNodes(
          mounted.container,
          (node) =>
            typeof node.props.testID === 'string' && node.props.testID.startsWith('board-clear-'),
        ),
      ).toHaveLength(0);
    } finally {
      mounted.unmount();
      jest.useRealTimers();
    }
  });

  it('emits no removal haptic for an empty-board restart', async () => {
    const mounted = await renderClassic();

    try {
      await flush();
      impactAsync.mockClear();

      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();

      expect(mediumCalls()).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });

  it('emits one haptic per separate restart press', async () => {
    const mounted = await renderClassic();

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);

      await placeRect(mounted, FIRST, cellSize);
      await flush();
      impactAsync.mockClear();
      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();
      expect(mediumCalls()).toHaveLength(1);

      await placeRect(mounted, FIRST, cellSize);
      await flush();
      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();
      expect(mediumCalls()).toHaveLength(2);
    } finally {
      mounted.unmount();
    }
  });

  it('ignores a stale removal callback after restart clears the board', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const mounted = await renderClassic();

    try {
      const cellSize = boardCellSize(mounted, DEFAULT_PUZZLE.width);
      await placeRect(mounted, FIRST, cellSize);
      await flush();

      // Start a removal animation for the placed rectangle.
      await tapCell(mounted, { row: FIRST.row, col: FIRST.col }, cellSize);
      await flush();
      expect(removalOverlayCount(mounted)).toBe(1);

      // Restart while the animation is still pending.
      impactAsync.mockClear();
      await press(findByTestID(mounted.container, 'classic-restart-button'));
      await flush();
      await finishBoardClear();
      expect(removalOverlayCount(mounted)).toBe(0);
      expect(mediumCalls()).toHaveLength(1);

      // Place a new rectangle at the exact coordinates of the old one.
      await placeRect(mounted, FIRST, cellSize);
      await flush();
      expect(placedSeamCount(mounted)).toBe(1);

      // Let the old animation window elapse. The stale callback must not touch
      // the new rectangle, add a removal, or change the feedback.
      await advanceTimers(REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
      await flush();

      expect(placedSeamCount(mounted)).toBe(1);
      expect(mediumCalls()).toHaveLength(1);
      expect(textsIn(findByTestID(mounted.container, 'classic-status'))).not.toContain(
        'Rectangle removed.',
      );
    } finally {
      mounted.unmount();
      jest.useRealTimers();
    }
  });
});
