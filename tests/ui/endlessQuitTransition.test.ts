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

let mockReduceMotion = false;

jest.mock('../../src/ui/useReducedMotion', () => ({
  useReducedMotion: () => mockReduceMotion,
}));

// Keep this focused on the screen-level transition; the board has its own
// animation coverage elsewhere.
jest.mock('../../src/ui/EndlessPuzzle', () => ({
  EndlessPuzzle: () => null,
}));

jest.mock('../../src/state/endlessRun', () => {
  const actual = jest.requireActual('../../src/state/endlessRun');
  return {
    ...actual,
    createEndlessRun: jest.fn(),
  };
});

import * as React from 'react';
import { act } from 'react';
import { Animated } from 'react-native';
import { JSDOM } from 'jsdom';

const { createRoot } = require('react-dom/client') as {
  createRoot: (container: Element) => {
    render: (element: React.ReactElement) => void;
    unmount: () => void;
  };
};

import { createEndlessRun, endlessReducer } from '../../src/state/endlessRun';
import { EndlessResultScreen } from '../../src/ui/EndlessResultScreen';
import { EndlessScreen } from '../../src/ui/EndlessScreen';
import * as quitTransition from '../../src/ui/endlessQuitTransition';
import {
  QUIT_RESULT_CONTENT_FADE_MS,
  QUIT_RESULT_CONTENT_MAX_DELAY_MS,
  QUIT_RESULT_CONTENT_STAGGER_MS,
  QUIT_RESULT_INTRO_MS,
  QUIT_RESULT_TOTAL_MS,
  quitResultIntroTiming,
} from '../../src/ui/endlessQuitTransition';
import {
  MODE_CARD_FADE_MS,
  MODE_CARD_MAX_DELAY_MS,
  MODE_CARD_STAGGER_MS,
} from '../../src/ui/ModeSelectScreen';
import {
  MODE_RETURN_INTRO_MS,
  modeIntroTiming,
} from '../../src/ui/screenTransitions';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

const SEED = 123;
const actualEndlessRun = jest.requireActual('../../src/state/endlessRun') as typeof import('../../src/state/endlessRun');
const mockCreateRun = createEndlessRun as jest.MockedFunction<typeof createEndlessRun>;

function playingRun() {
  return actualEndlessRun.createEndlessRun(SEED, 0);
}

function quitRun() {
  return endlessReducer(playingRun(), { type: 'quit', nowMs: 1_000 });
}

function timeoutRun() {
  const run = playingRun();
  return endlessReducer(run, { type: 'tick', nowMs: run.deadlineMs + 1 });
}

function renderEndlessScreen(): string {
  return renderToStaticMarkup(
    React.createElement(EndlessScreen, {
      onExitToModes: () => undefined,
    }),
  );
}

interface MountedScreen {
  readonly container: HTMLElement;
  readonly root: {
    render: (element: React.ReactElement) => void;
    unmount: () => void;
  };
  cleanup: () => void;
}

function hasTransformStyle(html: string): boolean {
  return /(^|[;\s])transform:/.test(html);
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function countOpacityZero(container: HTMLElement): number {
  return Array.from(container.querySelectorAll<HTMLElement>('[style]')).filter((element) =>
    /opacity:\s*0(?:[;\s]|$)/.test(element.getAttribute('style') ?? ''),
  ).length;
}

function findPressableByText(container: HTMLElement, text: string): HTMLElement | null {
  return (
    Array.from(container.querySelectorAll<HTMLElement>('[accessibilityrole="button"]')).find(
      (element) => element.textContent === text,
    ) ?? null
  );
}

const mutableGlobals = globalThis as unknown as {
  document?: Document;
  navigator?: Navigator;
};

async function mountEndlessScreen(): Promise<MountedScreen> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>');
  const previousDocument = mutableGlobals.document;
  const previousNavigator = mutableGlobals.navigator;
  mutableGlobals.document = dom.window.document;
  mutableGlobals.navigator = dom.window.navigator;

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(EndlessScreen, {
        onExitToModes: () => undefined,
      }),
    );
  });

  return {
    container,
    root,
    cleanup: () => {
      act(() => root.unmount());
      mutableGlobals.document = previousDocument;
      mutableGlobals.navigator = previousNavigator;
      dom.window.close();
    },
  };
}

function mockTiming() {
  const animatedWithTiming = Animated as unknown as { timing: typeof Animated.timing };
  const originalTiming = animatedWithTiming.timing;
  const timing = jest.fn(() => ({
    start: jest.fn(),
    stop: jest.fn(),
    reset: jest.fn(),
  }));
  animatedWithTiming.timing = timing as unknown as typeof Animated.timing;
  return {
    timing,
    restore: () => {
      animatedWithTiming.timing = originalTiming;
    },
  };
}

beforeEach(() => {
  mockReduceMotion = false;
  mockCreateRun.mockImplementation(actualEndlessRun.createEndlessRun);
});

afterEach(() => {
  mockCreateRun.mockReset();
  mockReduceMotion = false;
});

describe('quit result entrance timing', () => {
  it('uses a scoped, slightly longer entrance than the Mode Select return', () => {
    expect(MODE_RETURN_INTRO_MS).toBe(140);
    expect(modeIntroTiming(1)).toEqual({ durationMs: 140, initialScale: 1 });
    expect(QUIT_RESULT_INTRO_MS).toBe(175);
    expect(quitResultIntroTiming('quit')).toEqual({
      durationMs: 175,
      initialScale: 1,
    });
    expect(quitResultIntroTiming('quit')).not.toEqual(modeIntroTiming(1));
  });

  it('extends the full entrance timeline by about 25 percent', () => {
    const previousTotal = Math.max(
      MODE_RETURN_INTRO_MS,
      MODE_CARD_MAX_DELAY_MS + MODE_CARD_FADE_MS,
    );
    expect(previousTotal).toBe(200);
    expect(QUIT_RESULT_TOTAL_MS).toBe(250);

    const increase = QUIT_RESULT_TOTAL_MS / previousTotal;
    expect(increase).toBeGreaterThanOrEqual(1.2);
    expect(increase).toBeLessThanOrEqual(1.25);
  });

  it('leaves timeout results without an entrance', () => {
    expect(quitResultIntroTiming('timeout')).toBeNull();
    expect(quitResultIntroTiming(null)).toBeNull();
  });

  it('exports only the quit result entrance API, not a gameplay exit fade', () => {
    expect(Object.keys(quitTransition).sort()).toEqual([
      'QUIT_RESULT_CONTENT_FADE_MS',
      'QUIT_RESULT_CONTENT_MAX_DELAY_MS',
      'QUIT_RESULT_CONTENT_STAGGER_MS',
      'QUIT_RESULT_INTRO_MS',
      'QUIT_RESULT_TOTAL_MS',
      'quitResultIntroTiming',
    ]);
  });
});

describe('quit result render', () => {
  it('renders all three result statistics for a quit result', () => {
    mockCreateRun.mockReturnValue({ ...quitRun(), score: 1_234, completedCount: 7 });

    const html = renderEndlessScreen();

    expect(html).toContain('Final score');
    expect(html).toContain('Puzzles solved');
    expect(html).toContain('Personal best');
    expect(html).toContain('>1234<');
    expect(html).toContain('>7<');
  });

  it('renders all three result statistics for a timeout result', () => {
    mockCreateRun.mockReturnValue({ ...timeoutRun(), score: 4_321, completedCount: 9 });

    const html = renderEndlessScreen();

    expect(html).toContain('Final score');
    expect(html).toContain('Puzzles solved');
    expect(html).toContain('Personal best');
    expect(html).toContain('>4321<');
    expect(html).toContain('>9<');
  });

  it('renders the corrected timeout score after committed removal penalties', () => {
    const solved = endlessReducer(playingRun(), {
      type: 'solve',
      ordinal: 0,
      nowMs: 0,
      rectCount: 6,
      removalCount: 0,
    });
    const advanced = endlessReducer(solved, { type: 'next', nowMs: 0 });
    const recorded = endlessReducer(advanced, { type: 'recordRemoval', count: 2 });
    const timedOut = endlessReducer(recorded, {
      type: 'tick',
      nowMs: advanced.deadlineMs,
    });

    mockCreateRun.mockReturnValue(timedOut);

    const html = renderEndlessScreen();

    expect(html).toContain('Final score');
    expect(html).toContain('>700<');
  });

  it('keeps all three statistics mounted after the quit transition', async () => {
    mockCreateRun.mockReturnValue({ ...playingRun(), score: 1_234, completedCount: 7 });
    let mounted: MountedScreen | null = null;

    try {
      mounted = await mountEndlessScreen();
      pressByText(mounted.container, 'Quit Run');

      expect(mounted.container.textContent).toContain('Final score');
      expect(mounted.container.textContent).toContain('Puzzles solved');
      expect(mounted.container.textContent).toContain('Personal best');
      expect(mounted.container.textContent).toContain('1234');
      expect(mounted.container.textContent).toContain('7');
    } finally {
      mounted?.cleanup();
    }
  });

  it('renders Run Ended inside the layered entrance with the scoped timing', () => {
    mockCreateRun.mockReturnValue(quitRun());

    const html = renderEndlessScreen();

    expect(html).toContain('Run Ended');
    expect(html).toContain('Play Again');
    expect(html).toContain('Modes');
    // Screen entrance plus the hero score block, the single statistics row, and
    // two staggered actions.
    expect(countOccurrences(html, 'opacity:0')).toBe(1 + 1 + 1 + 2);
    expect(hasTransformStyle(html)).toBe(false);
    expect(html).not.toContain('Quit Run');
  });

  it('uses scoped result reveal timings without changing Mode Select', () => {
    expect(MODE_CARD_STAGGER_MS).toBe(40);
    expect(MODE_CARD_FADE_MS).toBe(160);
    expect(MODE_CARD_MAX_DELAY_MS).toBe(40);
    expect(QUIT_RESULT_CONTENT_STAGGER_MS).toBe(50);
    expect(QUIT_RESULT_CONTENT_FADE_MS).toBe(200);
    expect(QUIT_RESULT_CONTENT_MAX_DELAY_MS).toBe(50);

    const html = renderToStaticMarkup(
      React.createElement(EndlessResultScreen, {
        endReason: 'quit',
        score: 120,
        completedCount: 4,
        personalBest: null,
        loadStatus: 'ready',
        saveStatus: 'idle',
        isNewBest: false,
        onPlayAgain: () => undefined,
        onExitToModes: () => undefined,
        revealContent: true,
      }),
    );

    // Without the screen wrapper, only the staggered body layers are transparent:
    // the hero, the single statistics row, and the two actions.
    expect(countOccurrences(html, 'opacity:0')).toBe(4);
  });

  it('keeps timeout results unchanged and unanimated', () => {
    mockCreateRun.mockReturnValue(timeoutRun());

    const html = renderEndlessScreen();

    expect(html).toContain('Up!');
    expect(html).toContain('Play Again');
    expect(html).not.toContain('opacity:0');
    expect(hasTransformStyle(html)).toBe(false);
  });

  it('keeps a direct timeout result flat without staggered body layers', () => {
    const html = renderToStaticMarkup(
      React.createElement(EndlessResultScreen, {
        endReason: 'timeout',
        score: 120,
        completedCount: 4,
        personalBest: null,
        loadStatus: 'ready',
        saveStatus: 'idle',
        isNewBest: false,
        onPlayAgain: () => undefined,
        onExitToModes: () => undefined,
      }),
    );

    expect(html).toContain('Up!');
    expect(html).not.toContain('opacity:0');
  });

  it('wraps active gameplay in the launch entrance only', () => {
    const html = renderEndlessScreen();

    expect(html).toContain('Endless Series');
    expect(html).toContain('Quit Run');
    // The launch entrance starts transparent with the subtle scale.
    expect(html).toContain('opacity:0');
    expect(hasTransformStyle(html)).toBe(true);
    // No exit-fade snapshot or disabled interaction layer.
    expect(html).not.toContain('pointer-events:none');
  });
});

interface TimingCall {
  readonly value: Animated.Value;
  readonly config: {
    toValue: number;
    duration: number;
    delay?: number;
    easing: unknown;
    useNativeDriver: boolean;
  };
}

function timingCall(timing: jest.Mock, index: number): TimingCall {
  const [value, config] = timing.mock.calls[index] as unknown as [
    Animated.Value,
    TimingCall['config'],
  ];
  return { value, config };
}

function pressByText(container: HTMLElement, text: string): void {
  const pressable = findPressableByText(container, text);
  expect(pressable).not.toBeNull();
  act(() => {
    pressable!.click();
  });
}

describe('endless screen entrance animation', () => {
  it('fades initial gameplay in over 220ms with the launch scale', async () => {
    const { timing, restore } = mockTiming();
    let mounted: MountedScreen | null = null;

    try {
      mounted = await mountEndlessScreen();

      expect(mounted.container.textContent).toContain('Endless Series');
      expect(timing).toHaveBeenCalledTimes(1);
      const { config } = timingCall(timing, 0);
      expect(config.toValue).toBe(1);
      expect(config.duration).toBe(220);
      expect(typeof config.easing).toBe('function');
      expect(config.useNativeDriver).toBe(true);
      expect(hasTransformStyle(mounted.container.innerHTML)).toBe(true);
    } finally {
      mounted?.cleanup();
      restore();
    }
  });

  it('gives the quit result a fresh scoped screen entrance plus the scoped body reveal', async () => {
    const { timing, restore } = mockTiming();
    let mounted: MountedScreen | null = null;

    try {
      mounted = await mountEndlessScreen();
      const launch = timingCall(timing, 0);
      expect(launch.config.duration).toBe(220);

      pressByText(mounted.container, 'Quit Run');

      expect(mounted.container.textContent).toContain('Run Ended');
      expect(mounted.container.textContent).not.toContain('Quit Run');
      // The body layers start transparent and the content is already mounted.
      expect(countOpacityZero(mounted.container)).toBe(1 + 1 + 1 + 2);

      const calls = Array.from({ length: timing.mock.calls.length }, (_, index) =>
        timingCall(timing, index),
      );

      // Screen-level entrances: the launch one and a fresh result one.
      const screenEntrances = calls.filter((call) => call.config.delay === undefined);
      expect(screenEntrances).toHaveLength(2);
      const result = screenEntrances[1]!;
      expect(result.value).not.toBe(launch.value);
      expect(result.config.toValue).toBe(1);
      expect(result.config.duration).toBe(QUIT_RESULT_INTRO_MS);
      expect(result.config.duration).toBe(175);
      expect(typeof result.config.easing).toBe('function');
      expect(result.config.useNativeDriver).toBe(true);
      expect(hasTransformStyle(mounted.container.innerHTML)).toBe(false);

      // Body reveal: one hero score block, the single statistics row, and two
      // actions with the scoped result timings. The statistics row reveals as
      // one unit so its Stat cells stay direct flex children of the row.
      const reveal = calls.filter(
        (call) => call.config.duration === QUIT_RESULT_CONTENT_FADE_MS,
      );
      expect(reveal).toHaveLength(4);
      expect(reveal.map((call) => call.config.delay).sort()).toEqual([
        0,
        0,
        0,
        QUIT_RESULT_CONTENT_STAGGER_MS,
      ]);
      for (const call of reveal) {
        expect(call.config.toValue).toBe(1);
        expect(typeof call.config.easing).toBe('function');
        expect(call.config.useNativeDriver).toBe(true);
        expect(call.config.delay).toBeLessThanOrEqual(QUIT_RESULT_CONTENT_MAX_DELAY_MS);
      }

      // No separate gameplay exit fade to transparent.
      for (const call of calls) {
        expect(call.config.toValue).toBe(1);
      }
    } finally {
      mounted?.cleanup();
      restore();
    }
  });

  it('does not replay the launch entrance after Play Again', async () => {
    const { timing, restore } = mockTiming();
    let mounted: MountedScreen | null = null;

    try {
      mounted = await mountEndlessScreen();
      pressByText(mounted.container, 'Quit Run');
      const callsAfterQuit = timing.mock.calls.length;
      expect(callsAfterQuit).toBeGreaterThan(2);

      pressByText(mounted.container, 'Play Again');

      expect(mounted.container.textContent).toContain('Quit Run');
      expect(mounted.container.textContent).not.toContain('Run Ended');
      expect(timing.mock.calls.length).toBe(callsAfterQuit);
      expect(hasTransformStyle(mounted.container.innerHTML)).toBe(false);
    } finally {
      mounted?.cleanup();
      restore();
    }
  });

  it('skips the screen and body entrances under Reduced Motion', async () => {
    mockReduceMotion = true;
    const { timing, restore } = mockTiming();
    let mounted: MountedScreen | null = null;

    try {
      mounted = await mountEndlessScreen();
      expect(timing).not.toHaveBeenCalled();
      expect(mounted.container.innerHTML).toMatch(/opacity:\s*1/);

      pressByText(mounted.container, 'Quit Run');

      expect(timing).not.toHaveBeenCalled();
      expect(mounted.container.innerHTML).not.toContain('opacity:0');
      expect(mounted.container.innerHTML).toMatch(/opacity:\s*1/);
      expect(mounted.container.textContent).toContain('Run Ended');
    } finally {
      mounted?.cleanup();
      restore();
    }
  });
});
