import type { Coord, Puzzle, Rect } from '../domain/types';
import { normalizeRect } from '../domain/geometry';
import { validateMove, validatePartition } from '../domain/rules';

export type FeedbackKind = 'info' | 'error' | 'success';

export interface Feedback {
  readonly kind: FeedbackKind;
  readonly message: string;
}

export interface GameState {
  readonly puzzle: Puzzle;
  readonly placed: readonly Rect[];
  readonly pending: Coord | null;
  readonly feedback: Feedback | null;
  readonly won: boolean;
}

export type GameAction =
  | { readonly type: 'selectCell'; readonly coord: Coord }
  | { readonly type: 'cancel' }
  | { readonly type: 'restart' };

export function createInitialState(puzzle: Puzzle): GameState {
  return {
    puzzle,
    placed: [],
    pending: null,
    feedback: { kind: 'info', message: 'Tap a corner cell to start.' },
    won: false,
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'restart':
      return createInitialState(state.puzzle);

    case 'cancel':
      return {
        ...state,
        pending: null,
        feedback: { kind: 'info', message: 'Selection cleared.' },
      };

    case 'selectCell': {
      if (state.won) {
        return state;
      }

      if (state.pending === null) {
        return {
          ...state,
          pending: action.coord,
          feedback: { kind: 'info', message: 'Tap the opposite corner.' },
        };
      }

      const rect = normalizeRect(state.pending, action.coord);
      const move = validateMove(state.puzzle, state.placed, rect);
      if (!move.valid) {
        return {
          ...state,
          pending: null,
          feedback: { kind: 'error', message: move.errors[0]!.message },
        };
      }

      const placed = [...state.placed, rect];
      const won = validatePartition(state.puzzle, placed).valid;
      return {
        ...state,
        placed,
        pending: null,
        won,
        feedback: won
          ? { kind: 'success', message: 'Solved! Every cell is covered.' }
          : { kind: 'success', message: 'Placed.' },
      };
    }
  }
}
