import { DEFAULT_PUZZLE } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';
import {
  applyFeedbackUpdate,
  createFeedbackQueue,
  enqueueAttempt,
  resolveNextAttempt,
  shouldRenderPlacementEffect,
} from '../../src/ui/placementFeedback';

const SOLUTION = DEFAULT_PUZZLE.solution;
const FIRST = SOLUTION[0]!;
const SECOND = SOLUTION[1]!;
const INVALID: Rect = { row: 0, col: 0, width: 1, height: 1 };

function place(state: GameState, rect: Rect): GameState {
  return gameReducer(state, { type: 'placeRect', rect });
}

function solvedState(): GameState {
  return SOLUTION.reduce<GameState>((state, rect) => place(state, rect), createInitialState(DEFAULT_PUZZLE));
}

describe('placement classification', () => {
  it('classifies an accepted placement from the committed state', () => {
    const start = createInitialState(DEFAULT_PUZZLE);
    const queue = enqueueAttempt(createFeedbackQueue(), FIRST, start.placed.length);

    const update = applyFeedbackUpdate(queue, place(start, FIRST), false);

    expect(update.event).toEqual({ attemptId: 1, kind: 'accepted', rect: FIRST });
    expect(update.effect).toEqual({ id: 1, kind: 'accepted', rect: FIRST });
    expect(update.queue.pending).toHaveLength(0);
  });

  it('classifies a rejected placement without adding it to the board', () => {
    const start = createInitialState(DEFAULT_PUZZLE);
    const queue = enqueueAttempt(createFeedbackQueue(), INVALID, start.placed.length);
    const next = place(start, INVALID);

    expect(next.placed).toHaveLength(0);
    const update = applyFeedbackUpdate(queue, next, false);

    expect(update.event).toEqual({ attemptId: 1, kind: 'rejected', rect: INVALID });
    expect(update.effect).toEqual({ id: 1, kind: 'rejected', rect: INVALID });
    expect(update.queue.pending).toHaveLength(0);
  });

  it('does not emit feedback for removal or restart', () => {
    const placedState = place(createInitialState(DEFAULT_PUZZLE), FIRST);

    const removed = gameReducer(placedState, {
      type: 'tapCell',
      coord: { row: FIRST.row, col: FIRST.col },
    });
    expect(applyFeedbackUpdate(createFeedbackQueue(), removed, false).event).toBeNull();

    const restarted = gameReducer(placedState, { type: 'restart' });
    expect(applyFeedbackUpdate(createFeedbackQueue(), restarted, false).event).toBeNull();
  });

  it('drops a pending attempt when the board shrinks instead of misclassifying it', () => {
    const placedState = place(createInitialState(DEFAULT_PUZZLE), FIRST);
    const queue = enqueueAttempt(createFeedbackQueue(), SECOND, placedState.placed.length);

    const removed = gameReducer(placedState, {
      type: 'tapCell',
      coord: { row: FIRST.row, col: FIRST.col },
    });
    const update = applyFeedbackUpdate(queue, removed, false);

    expect(update.event).toBeNull();
    expect(update.effect).toBeNull();
    expect(update.queue.pending).toHaveLength(0);
  });

  it('does not emit feedback for a placement the reducer ignores after victory', () => {
    const won = solvedState();
    expect(won.won).toBe(true);

    const queue = enqueueAttempt(createFeedbackQueue(), FIRST, won.placed.length);
    const ignored = place(won, FIRST);

    expect(ignored).toBe(won);
    const update = applyFeedbackUpdate(queue, ignored, false);

    expect(update.event).toBeNull();
    expect(update.effect).toBeNull();
  });

  it('keeps a pending attempt when an unrelated state update arrives', () => {
    const start = createInitialState(DEFAULT_PUZZLE);
    const queue = enqueueAttempt(createFeedbackQueue(), FIRST, start.placed.length);
    const unrelated: GameState = {
      ...start,
      feedback: { kind: 'info', key: 'feedback.removed' },
    };

    const update = applyFeedbackUpdate(queue, unrelated, false);

    expect(update.event).toBeNull();
    expect(update.queue.pending).toHaveLength(1);
  });
});

describe('reduced motion', () => {
  it('skips the visual effect but keeps the haptic event', () => {
    const start = createInitialState(DEFAULT_PUZZLE);
    const queue = enqueueAttempt(createFeedbackQueue(), FIRST, start.placed.length);

    const update = applyFeedbackUpdate(queue, place(start, FIRST), true);

    expect(update.event).not.toBeNull();
    expect(update.effect).toBeNull();
    expect(shouldRenderPlacementEffect(true)).toBe(false);
    expect(shouldRenderPlacementEffect(false)).toBe(true);
  });
});

describe('rapid consecutive attempts', () => {
  it('resolves consecutive accepted attempts in order without loss or duplication', () => {
    let state = createInitialState(DEFAULT_PUZZLE);
    let queue = createFeedbackQueue();

    queue = enqueueAttempt(queue, FIRST, state.placed.length);
    state = place(state, FIRST);
    const first = applyFeedbackUpdate(queue, state, false);
    queue = first.queue;

    queue = enqueueAttempt(queue, SECOND, state.placed.length);
    state = place(state, SECOND);
    const second = applyFeedbackUpdate(queue, state, false);

    expect(first.event?.attemptId).toBe(1);
    expect(first.event?.kind).toBe('accepted');
    expect(second.event?.attemptId).toBe(2);
    expect(second.event?.kind).toBe('accepted');
    expect(second.queue.pending).toHaveLength(0);
  });

  it('keeps a rejection and a following acceptance distinct', () => {
    let state = createInitialState(DEFAULT_PUZZLE);
    let queue = createFeedbackQueue();

    queue = enqueueAttempt(queue, INVALID, state.placed.length);
    state = place(state, INVALID);
    const rejected = applyFeedbackUpdate(queue, state, false);
    queue = rejected.queue;

    queue = enqueueAttempt(queue, FIRST, state.placed.length);
    state = place(state, FIRST);
    const accepted = applyFeedbackUpdate(queue, state, false);

    expect(rejected.event?.kind).toBe('rejected');
    expect(accepted.event?.kind).toBe('accepted');
    expect(accepted.event?.attemptId).toBe(2);
    expect(accepted.queue.pending).toHaveLength(0);
  });

  it('assigns a unique id to every attempt', () => {
    const first = enqueueAttempt(createFeedbackQueue(), FIRST, 0);
    const second = enqueueAttempt(first, SECOND, 1);

    expect(second.pending.map((attempt) => attempt.id)).toEqual([1, 2]);
  });

  it('does nothing when no attempt is pending', () => {
    const resolved = resolveNextAttempt(
      createFeedbackQueue(),
      createInitialState(DEFAULT_PUZZLE),
    );

    expect(resolved.event).toBeNull();
    expect(resolved.queue.pending).toHaveLength(0);
  });
});
