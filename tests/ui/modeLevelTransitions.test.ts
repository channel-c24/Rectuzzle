import * as React from 'react';
import { Animated } from 'react-native';

import { PUZZLES } from '../../src/data';
import {
  LEVEL_GRID_COLUMNS,
  LEVEL_GRID_WINDOW_ROWS,
  LEVEL_TILE_FADE_MS,
  LEVEL_TILE_MAX_DELAY_MS,
  LEVEL_TILE_STAGGER_MS,
  LevelSelectScreen,
} from '../../src/ui/LevelSelectScreen';
import {
  MODE_CARD_FADE_MS,
  MODE_CARD_MAX_DELAY_MS,
  MODE_CARD_STAGGER_MS,
  ModeSelectScreen,
} from '../../src/ui/ModeSelectScreen';
import { ScreenIntro } from '../../src/ui/ScreenIntro';
import { staggerDelayMs, shouldAnimateStagger, startStaggeredFades } from '../../src/ui/StaggerGroup';
import {
  LEVEL_INTRO_MS,
  MODE_FIRST_INTRO_MS,
  MODE_FIRST_START_SCALE,
  MODE_RETURN_INTRO_MS,
  modeIntroTiming,
} from '../../src/ui/screenTransitions';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function renderModes(): string {
  return renderToStaticMarkup(
    React.createElement(ModeSelectScreen, {
      onSelectClassic: () => undefined,
      onSelectEndless: () => undefined,
    }),
  );
}

function renderLevels(): string {
  return renderToStaticMarkup(
    React.createElement(LevelSelectScreen, {
      levels: PUZZLES,
      unlockedCount: PUZZLES.length,
      completedIndices: [],
      bestStarsByPuzzleId: {},
      onSelectLevel: () => undefined,
      onBackToModes: () => undefined,
    }),
  );
}

describe('screen entrance timings', () => {
  it('uses the full fade and subtle scale on first launch', () => {
    expect(modeIntroTiming(0)).toEqual({
      durationMs: MODE_FIRST_INTRO_MS,
      initialScale: MODE_FIRST_START_SCALE,
    });
    expect(MODE_FIRST_INTRO_MS).toBe(220);
    expect(MODE_FIRST_START_SCALE).toBe(0.98);
  });

  it('uses a short fade without scale when returning to Mode Select', () => {
    expect(modeIntroTiming(1)).toEqual({
      durationMs: MODE_RETURN_INTRO_MS,
      initialScale: 1,
    });
    expect(modeIntroTiming(7)).toEqual({
      durationMs: MODE_RETURN_INTRO_MS,
      initialScale: 1,
    });
    expect(MODE_RETURN_INTRO_MS).toBe(140);
  });

  it('enters Level Select in 200ms without an extra screen scale', () => {
    expect(LEVEL_INTRO_MS).toBe(200);
  });
});

describe('mode card stagger', () => {
  it('starts the first card immediately and delays the second by 40ms', () => {
    expect(staggerDelayMs(0, MODE_CARD_STAGGER_MS, MODE_CARD_MAX_DELAY_MS)).toBe(0);
    expect(staggerDelayMs(1, MODE_CARD_STAGGER_MS, MODE_CARD_MAX_DELAY_MS)).toBe(40);
  });

  it('keeps the card fade restrained', () => {
    expect(MODE_CARD_FADE_MS).toBe(160);
    expect(MODE_CARD_MAX_DELAY_MS).toBe(40);
  });
});

describe('level tile stagger', () => {
  it('uses a 12ms step for the first tiles', () => {
    expect(staggerDelayMs(0, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(0);
    expect(staggerDelayMs(1, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(12);
    expect(staggerDelayMs(2, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(24);
    expect(staggerDelayMs(9, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(108);
  });

  it('caps the delay at 120ms so the last tile is not noticeably late', () => {
    expect(staggerDelayMs(10, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(120);
    expect(staggerDelayMs(29, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(120);

    const delays = Array.from({ length: PUZZLES.length }, (_, index) =>
      staggerDelayMs(index, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS),
    );
    expect(Math.max(...delays)).toBe(LEVEL_TILE_MAX_DELAY_MS);
    expect(LEVEL_TILE_MAX_DELAY_MS + LEVEL_TILE_FADE_MS).toBeLessThanOrEqual(300);
  });

  it('keeps the tile fade quick', () => {
    expect(LEVEL_TILE_FADE_MS).toBe(140);
  });

  it('treats invalid indices safely', () => {
    expect(staggerDelayMs(-3, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(0);
    expect(staggerDelayMs(Number.NaN, LEVEL_TILE_STAGGER_MS, LEVEL_TILE_MAX_DELAY_MS)).toBe(0);
  });
});

describe('reduced motion', () => {
  it('animates only when reduced motion is off', () => {
    expect(shouldAnimateStagger(false)).toBe(true);
    expect(shouldAnimateStagger(true)).toBe(false);
  });
});

describe('unmount cleanup', () => {
  it('stops every child animation when the group unmounts', () => {
    const start = jest.fn();
    const stop = jest.fn();
    const animatedWithTiming = Animated as unknown as { timing: typeof Animated.timing };
    const originalTiming = animatedWithTiming.timing;
    animatedWithTiming.timing = jest.fn(() => ({
      start,
      stop,
      reset: jest.fn(),
    })) as unknown as typeof Animated.timing;

    try {
      const values = [new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)];
      const cleanup = startStaggeredFades(values, {
        durationMs: LEVEL_TILE_FADE_MS,
        staggerMs: LEVEL_TILE_STAGGER_MS,
        maxDelayMs: LEVEL_TILE_MAX_DELAY_MS,
        useNativeDriver: false,
      });

      expect(start).toHaveBeenCalledTimes(3);
      expect(stop).not.toHaveBeenCalled();

      cleanup();
      expect(stop).toHaveBeenCalledTimes(3);
    } finally {
      animatedWithTiming.timing = originalTiming;
    }
  });
});

describe('Mode Select entrance render', () => {
  it('renders both mode cards immediately', () => {
    const html = renderModes();

    expect(html).toContain('Rectuzzle');
    expect(html).toContain('Rectangle Puzzle');
    expect(html).toContain('Classic');
    expect(html).toContain('Endless Series');
    expect(html).toContain('999 Levels');
  });

  it('starts the cards and the three logo pieces hidden so their entrance can play', () => {
    const html = renderModes();

    // 2 mode cards + REC · TUZ · ZLE logo pieces.
    expect(countOccurrences(html, 'opacity:0')).toBe(5);
  });

  it('keeps both cards touchable during the entrance', () => {
    const html = renderModes();

    expect(countOccurrences(html, 'accessibilityRole="button"')).toBe(2);
    expect(html).not.toContain('pointer-events:none');
  });
});

// Only a window of rows is mounted so 999 levels stay fast.
const MOUNTED_TILES = Math.min(PUZZLES.length, LEVEL_GRID_WINDOW_ROWS * LEVEL_GRID_COLUMNS);

describe('Level Select entrance render', () => {
  it('renders the window of rows around the next level immediately', () => {
    const html = renderLevels();

    expect(html).toContain('Select a Level');
    expect(html).toContain(`0 / ${PUZZLES.length} solved`);
    // Every level is unlocked here, so the window sits at the end of the grid.
    expect(html).toContain(`Level ${PUZZLES.length}, unlocked`);
    expect(html).toContain(`Level ${PUZZLES.length - MOUNTED_TILES + 1}, unlocked`);
    expect(html).not.toContain(`Level ${PUZZLES.length - MOUNTED_TILES}, unlocked`);
  });

  it('starts every tile hidden so the stagger can play', () => {
    const html = renderLevels();

    expect(countOccurrences(html, 'opacity:0')).toBe(MOUNTED_TILES);
  });

  it('keeps the tiles and back button touchable during the entrance', () => {
    const html = renderLevels();

    expect(countOccurrences(html, 'accessibilityRole="button"')).toBe(MOUNTED_TILES + 1);
    expect(html).not.toContain('pointer-events:none');
  });
});

describe('ScreenIntro props', () => {
  it('applies the default fade and subtle scale', () => {
    const html = renderToStaticMarkup(
      React.createElement(ScreenIntro, null, 'content'),
    );

    expect(html).toContain('opacity:0');
    expect(html).toContain('transform:');
    expect(html).toContain('content');
  });

  it('skips the transform when no scale is requested', () => {
    const html = renderToStaticMarkup(
      React.createElement(ScreenIntro, {
        initialScale: 1,
        durationMs: LEVEL_INTRO_MS,
        children: 'content',
      }),
    );

    expect(html).toContain('opacity:0');
    expect(html).not.toContain('transform:');
    expect(html).toContain('content');
  });
});
