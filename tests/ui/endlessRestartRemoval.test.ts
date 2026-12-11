jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Rigid: 'rigid', Medium: 'medium' },
  impactAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import * as React from 'react';

import { DEFAULT_PUZZLE } from '../../src/data';
import {
  createInitialState,
  gameReducer,
  type GameState,
} from '../../src/state/gameReducer';
import {
  completeRemoval,
  createRemovalSession,
  startRemoval,
} from '../../src/ui/endlessRemoval';
import { EndlessPuzzle } from '../../src/ui/EndlessPuzzle';
import { EndlessScreen } from '../../src/ui/EndlessScreen';
import { GameScreen } from '../../src/ui/GameScreen';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

function renderEndlessPuzzle(): string {
  return renderToStaticMarkup(
    React.createElement(EndlessPuzzle, {
      puzzle: DEFAULT_PUZZLE,
      ordinal: 0,
      boardSize: 320,
      onSolved: () => true,
    }),
  );
}

function renderEndlessScreen(): string {
  return renderToStaticMarkup(
    React.createElement(EndlessScreen, {
      onExitToModes: () => undefined,
    }),
  );
}

function renderClassicGame(): string {
  return renderToStaticMarkup(
    React.createElement(GameScreen, {
      puzzle: DEFAULT_PUZZLE,
      onExit: () => undefined,
      onSolved: () => undefined,
      hasNextLevel: true,
      onNextLevel: () => undefined,
    }),
  );
}

describe('Endless restart removal', () => {
  it('does not render a Restart action in the Endless puzzle UI', () => {
    const html = renderEndlessPuzzle();

    expect(html).not.toMatch(/restart/i);
  });

  it('does not render a Restart action on the Endless screen and keeps Quit Run available', () => {
    const html = renderEndlessScreen();

    expect(html).not.toMatch(/restart/i);
    expect(html).toContain('Quit Run');
  });

  it('keeps an accrued removal count even if the shared board state is reset', () => {
    const placed = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: DEFAULT_PUZZLE.solution[0]!,
    });
    const coord = {
      row: DEFAULT_PUZZLE.solution[0]!.row,
      col: DEFAULT_PUZZLE.solution[0]!.col,
    };

    const started = startRemoval(createRemovalSession(), placed.placed, coord);
    expect(started.pending).not.toBeNull();

    const removed = gameReducer(placed, { type: 'tapCell', coord });
    const completed = completeRemoval(started.session, started.pending!.id, placed, removed);
    expect(completed.removed).toBe(true);
    expect(completed.session.removalCount).toBe(1);

    const restarted = gameReducer(completed.removed ? removed : placed, { type: 'restart' });
    expect(restarted.placed).toEqual([]);
    expect(completed.session.removalCount).toBe(1);
  });
});

describe('Classic restart compatibility', () => {
  it('keeps the Classic Restart control', () => {
    const html = renderClassicGame();

    expect(html).toContain('Restart');
  });

  it('keeps the shared restart action functional for Classic', () => {
    const placed = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: DEFAULT_PUZZLE.solution[0]!,
    });

    const restarted: GameState = gameReducer(placed, { type: 'restart' });

    expect(restarted.placed).toEqual([]);
    expect(restarted.won).toBe(false);
    expect(restarted.feedback?.kind).toBe('info');
  });
});
