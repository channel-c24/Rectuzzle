import { containsCell } from '../domain/rules';
import { rectsEqual } from '../domain/geometry';
import type { Coord, Rect } from '../domain/types';
import type { GameState, PlacedRect } from '../state/gameReducer';

export const REMOVAL_FEEDBACK_MS = 200;
export const REMOVAL_REDUCED_MOTION_MS = 120;
export const REMOVAL_NOTICE_MS = 700;
export const REMOVAL_FALLBACK_GRACE_MS = 100;

export interface PendingRemoval {
  readonly id: number;
  readonly rect: Rect;
  readonly coord: Coord;
}

export interface RemovalEffect {
  readonly id: number;
  readonly rect: Rect;
  /**
   * More rectangles that play the same removal effect at the same time (a
   * Classic hint clearing several wrong rectangles). `rect` stays the one
   * whose animation reports the finish.
   */
  readonly alsoRects?: readonly Rect[];
  /**
   * `remove` (default) is the red shake of a tapped or wrong rectangle.
   * `clear` is a Classic restart: every tile keeps its colour and pops away
   * in a quick sweep before the board resets.
   */
  readonly kind?: 'remove' | 'clear';
}

export interface RemovalSession {
  readonly removalCount: number;
  readonly pending: PendingRemoval | null;
  readonly nextId: number;
}

export interface RemovalStart {
  readonly session: RemovalSession;
  readonly pending: PendingRemoval | null;
}

export interface RemovalCompletion {
  readonly session: RemovalSession;
  readonly removed: boolean;
}

export function createRemovalSession(): RemovalSession {
  return { removalCount: 0, pending: null, nextId: 1 };
}

export function findPlacedRectAt(
  placed: readonly PlacedRect[],
  coord: Coord,
): PlacedRect | null {
  return placed.find((entry) => containsCell(entry.rect, coord)) ?? null;
}

export function startRemoval(
  session: RemovalSession,
  placed: readonly PlacedRect[],
  coord: Coord,
): RemovalStart {
  if (session.pending !== null) {
    return { session, pending: null };
  }

  const target = findPlacedRectAt(placed, coord);
  if (target === null) {
    return { session, pending: null };
  }

  const pending: PendingRemoval = {
    id: session.nextId,
    rect: target.rect,
    coord: { row: target.rect.row, col: target.rect.col },
  };

  return {
    session: { ...session, pending, nextId: session.nextId + 1 },
    pending,
  };
}

export function completeRemoval(
  session: RemovalSession,
  id: number,
  previous: GameState,
  next: GameState,
): RemovalCompletion {
  const pending = session.pending;
  if (pending === null || pending.id !== id) {
    return { session, removed: false };
  }

  const wasPlaced = previous.placed.some((entry) => rectsEqual(entry.rect, pending.rect));
  const stillPlaced = next.placed.some((entry) => rectsEqual(entry.rect, pending.rect));
  const removed =
    wasPlaced && !stillPlaced && next.placed.length < previous.placed.length;

  return {
    session: {
      ...session,
      pending: null,
      removalCount: session.removalCount + (removed ? 1 : 0),
    },
    removed,
  };
}

export function cancelRemoval(session: RemovalSession): RemovalSession {
  if (session.pending === null) {
    return session;
  }
  return { ...session, pending: null };
}

export function isRemovalPending(session: RemovalSession): boolean {
  return session.pending !== null;
}

export function removalFeedbackDurationMs(reduceMotion: boolean): number {
  return reduceMotion ? REMOVAL_REDUCED_MOTION_MS : REMOVAL_FEEDBACK_MS;
}

export function shouldShakeRemoval(reduceMotion: boolean): boolean {
  return !reduceMotion;
}
