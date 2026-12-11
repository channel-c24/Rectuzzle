import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { Rect } from '../domain/types';
import type { GameState } from '../state/gameReducer';
import type { HapticFeedback } from './haptics';

export const SUCCESS_ANIMATION_MS = 170;
export const REJECTION_ANIMATION_MS = 180;

export type PlacementFeedbackKind = 'accepted' | 'rejected';

export interface PlacementAttempt {
  readonly id: number;
  readonly rect: Rect;
  readonly prevPlacedCount: number;
}

export interface FeedbackQueue {
  readonly pending: readonly PlacementAttempt[];
  readonly nextId: number;
}

export interface PlacementEvent {
  readonly attemptId: number;
  readonly kind: PlacementFeedbackKind;
  readonly rect: Rect;
}

export interface PlacementEffect {
  readonly id: number;
  readonly kind: PlacementFeedbackKind;
  readonly rect: Rect;
}

export interface FeedbackUpdate {
  readonly queue: FeedbackQueue;
  readonly event: PlacementEvent | null;
  readonly effect: PlacementEffect | null;
}

export function createFeedbackQueue(): FeedbackQueue {
  return { pending: [], nextId: 1 };
}

/**
 * Registers a placement attempt *before* the reducer sees it. Attempts are kept
 * in order so a burst of drags can be matched one-to-one against the committed
 * states, and each attempt carries a unique id that is reused for its visual
 * effect.
 */
export function enqueueAttempt(
  queue: FeedbackQueue,
  rect: Rect,
  prevPlacedCount: number,
): FeedbackQueue {
  const attempt: PlacementAttempt = { id: queue.nextId, rect, prevPlacedCount };
  return { pending: [...queue.pending, attempt], nextId: queue.nextId + 1 };
}

/**
 * Resolves the oldest pending attempt against the newly committed state.
 *
 * The reducer is the single source of truth: an attempt is only "accepted" when
 * the placed count grew, and only "rejected" when the count is unchanged and
 * the feedback kind is `error`. Anything else is either unrelated to placement
 * (removal, restart, ignored post-win drag) or can no longer be classified.
 */
export function resolveNextAttempt(
  queue: FeedbackQueue,
  next: GameState,
): { queue: FeedbackQueue; event: PlacementEvent | null } {
  const attempt = queue.pending[0];
  if (attempt === undefined) {
    return { queue, event: null };
  }

  const placedCount = next.placed.length;
  const remaining = queue.pending.slice(1);

  // The board shrank (removal or restart), so the attempt can never be
  // classified any more. Drop it without emitting feedback.
  if (placedCount < attempt.prevPlacedCount) {
    return { queue: { ...queue, pending: remaining }, event: null };
  }

  if (placedCount > attempt.prevPlacedCount) {
    const accepted = next.placed[placedCount - 1];
    return {
      queue: { ...queue, pending: remaining },
      event: { attemptId: attempt.id, kind: 'accepted', rect: accepted?.rect ?? attempt.rect },
    };
  }

  if (next.feedback?.kind === 'error') {
    return {
      queue: { ...queue, pending: remaining },
      event: { attemptId: attempt.id, kind: 'rejected', rect: attempt.rect },
    };
  }

  // Same placed count and no error: not a placement outcome. Keep the attempt
  // pending so an unrelated update cannot swallow it.
  return { queue, event: null };
}

export function shouldRenderPlacementEffect(reduceMotion: boolean): boolean {
  return !reduceMotion;
}

export function applyFeedbackUpdate(
  queue: FeedbackQueue,
  next: GameState,
  reduceMotion: boolean,
): FeedbackUpdate {
  const resolved = resolveNextAttempt(queue, next);
  const effect =
    resolved.event !== null && shouldRenderPlacementEffect(reduceMotion)
      ? {
          id: resolved.event.attemptId,
          kind: resolved.event.kind,
          rect: resolved.event.rect,
        }
      : null;

  return { queue: resolved.queue, event: resolved.event, effect };
}

function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mounted) {
        setReduceMotion(enabled);
      }
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

/**
 * Classic-only option: a winning placement emits the completion haptic instead
 * of the ordinary accepted-placement haptic. Endless keeps the default so its
 * winning placement still produces ordinary Light feedback.
 */
export interface PlacementFeedbackOptions {
  readonly winningPlacement?: 'placement' | 'completion';
  /**
   * Additive observer for the placement event that was just consumed. It fires
   * at most once per attempt and never influences classification or haptics.
   * `next` is the committed state the event was resolved against, so callers
   * can distinguish an ordinary accepted placement from a winning one.
   */
  readonly onEvent?: (event: PlacementEvent, next: GameState) => void;
}

export interface PlacementFeedback {
  readonly effects: readonly PlacementEffect[];
  readonly registerAttempt: (rect: Rect) => void;
  readonly removeEffect: (id: number) => void;
  /**
   * Resolves the pending attempt against a state that is about to be replaced
   * before React can run effects (Endless swaps the board on the winning
   * placement). Consuming the queue here prevents the later effect from firing
   * the same feedback twice.
   */
  readonly flushPending: (next: GameState) => void;
}

/**
 * Shared placement feedback for Classic and Endless. The caller must invoke
 * `registerAttempt` immediately before dispatching `placeRect`; the hook then
 * reacts only to committed reducer state and delegates every haptic to the
 * shared feedback API.
 */
export function usePlacementFeedback(
  state: GameState,
  haptics: HapticFeedback,
  options?: PlacementFeedbackOptions,
): PlacementFeedback {
  const queueRef = useRef<FeedbackQueue>(createFeedbackQueue());
  const stateRef = useRef(state);
  stateRef.current = state;

  const reduceMotion = useReduceMotion();
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  const hapticsRef = useRef(haptics);
  hapticsRef.current = haptics;

  const winningPlacementRef = useRef<'placement' | 'completion'>(
    options?.winningPlacement ?? 'placement',
  );
  winningPlacementRef.current = options?.winningPlacement ?? 'placement';

  const onEventRef = useRef(options?.onEvent);
  onEventRef.current = options?.onEvent;

  const [effects, setEffects] = useState<readonly PlacementEffect[]>([]);
  const cancelsRef = useRef<readonly (() => void)[]>([]);

  const registerAttempt = useCallback((rect: Rect) => {
    queueRef.current = enqueueAttempt(queueRef.current, rect, stateRef.current.placed.length);
  }, []);

  const consume = useCallback((next: GameState) => {
    const update = applyFeedbackUpdate(queueRef.current, next, reduceMotionRef.current);
    queueRef.current = update.queue;

    if (update.event === null) {
      return;
    }

    if (update.event.kind === 'accepted') {
      if (winningPlacementRef.current === 'completion' && next.won) {
        hapticsRef.current.classicCompletion();
      } else {
        hapticsRef.current.placementAccepted();
      }
    } else {
      cancelsRef.current = [
        ...cancelsRef.current,
        hapticsRef.current.placementRejected(),
      ];
    }

    const observer = onEventRef.current;
    if (observer !== undefined) {
      try {
        observer(update.event, next);
      } catch {
        // Observers are cosmetic: they must never break gameplay or haptics.
      }
    }

    if (update.effect !== null) {
      const effect = update.effect;
      setEffects((previous) => [...previous, effect]);
    }
  }, []);

  useEffect(() => {
    consume(state);
  }, [state, consume]);

  useEffect(
    () => () => {
      for (const cancel of cancelsRef.current) {
        cancel();
      }
      cancelsRef.current = [];
    },
    [],
  );

  const removeEffect = useCallback((id: number) => {
    setEffects((previous) => previous.filter((effect) => effect.id !== id));
  }, []);

  return { effects, registerAttempt, removeEffect, flushPending: consume };
}
