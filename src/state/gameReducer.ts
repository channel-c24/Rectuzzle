import type { Coord, Puzzle, Rect } from '../domain/types';
import { rectsEqual } from '../domain/geometry';
import { containsCell, validateMove, validatePartition } from '../domain/rules';

export type FeedbackKind = 'info' | 'error' | 'success';

export interface Feedback {
  readonly kind: FeedbackKind;
  readonly message: string;
}

export interface PlacedRect {
  readonly rect: Rect;
  readonly colorIndex: number;
}

export interface GameState {
  readonly puzzle: Puzzle;
  readonly placed: readonly PlacedRect[];
  readonly nextColorIndex: number;
  readonly feedback: Feedback | null;
  readonly won: boolean;
}

export type GameAction =
  | { readonly type: 'placeRect'; readonly rect: Rect }
  | { readonly type: 'tapCell'; readonly coord: Coord }
  | { readonly type: 'restart' };

export function createInitialState(puzzle: Puzzle): GameState {
  return {
    puzzle,
    placed: [],
    nextColorIndex: 0,
    feedback: { kind: 'info', message: 'Drag to draw a rectangle around a single clue.' },
    won: false,
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'restart':
      return createInitialState(state.puzzle);

    case 'placeRect': {
      if (state.won) {
        return state;
      }

      const existing = state.placed.map((entry) => entry.rect);
      const move = validateMove(state.puzzle, existing, action.rect);
      if (!move.valid) {
        return {
          ...state,
          feedback: { kind: 'error', message: move.errors[0]!.message },
        };
      }

      const placed = [...state.placed, { rect: action.rect, colorIndex: state.nextColorIndex }];
      const won = validatePartition(state.puzzle, [...existing, action.rect]).valid;
      return {
        ...state,
        placed,
        nextColorIndex: state.nextColorIndex + 1,
        won,
        feedback: won
          ? { kind: 'success', message: 'Solved! Every cell is covered.' }
          : { kind: 'success', message: 'Placed.' },
      };
    }

    case 'tapCell': {
      const target = state.placed.find((entry) => containsCell(entry.rect, action.coord));
      if (!target) {
        return state;
      }

      const placed = state.placed.filter((entry) => !rectsEqual(entry.rect, target.rect));
      const won = validatePartition(
        state.puzzle,
        placed.map((entry) => entry.rect),
      ).valid;
      return {
        ...state,
        placed,
        won,
        feedback: { kind: 'info', message: 'Rectangle removed.' },
      };
    }
  }
}
