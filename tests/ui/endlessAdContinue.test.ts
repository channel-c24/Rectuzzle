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
import { act } from 'react';
import { AppState } from 'react-native';

import type { RewardedAdController, RewardedOutcome } from '../../src/ads';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { EndlessScreen } from '../../src/ui/EndlessScreen';
import { UiSoundContext } from '../../src/ui/uiSounds';
import {
  findByTestID,
  findNode,
  press,
  renderTree,
  textOf,
  textsIn,
  type MountedTree,
} from '../support/testRenderer';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  async getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  async removeItem(key: string) {
    this.values.delete(key);
  }
}

class FakeRewardedAd implements RewardedAdController {
  preloads = 0;
  shows = 0;
  private resolveShow: ((outcome: RewardedOutcome) => void) | null = null;
  preload() {
    this.preloads += 1;
  }
  isReady() {
    return true;
  }
  show() {
    this.shows += 1;
    return new Promise<RewardedOutcome>((resolve) => {
      this.resolveShow = resolve;
    });
  }
  finish(outcome: RewardedOutcome) {
    this.resolveShow?.(outcome);
    this.resolveShow = null;
  }
}

async function flush(turns = 12) {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await flush();
}

const has = (mounted: MountedTree, testID: string) =>
  findNode(mounted.container, (node) => node.props.testID === testID) !== null;

function puzzleMeta(mounted: MountedTree): string {
  return textsIn(findByTestID(mounted.container, 'endless-game-screen')).find((text) =>
    text.startsWith('Puzzle '),
  )!;
}

const appState = AppState as unknown as { currentState: unknown };
const originalCurrentState = appState.currentState;

beforeEach(() => {
  jest.useFakeTimers({ now: 5_000_000 });
  appState.currentState = 'active';
});

afterEach(() => {
  jest.useRealTimers();
  appState.currentState = originalCurrentState;
});

async function renderAndTimeOut(ad: FakeRewardedAd | null) {
  const mounted = await renderTree(
    React.createElement(EndlessScreen, {
      onExitToModes: jest.fn(),
      storage: new MemoryStorage(),
      rewardedAd: ad,
    }),
  );
  await flush();
  const firstMeta = puzzleMeta(mounted);
  // Longer than any Endless time limit.
  await advance(20 * 60 * 1000);
  return { mounted, firstMeta };
}

describe('Endless Time’s Up sound', () => {
  it('plays the time-up sound once when the timer runs out, not on quit', async () => {
    const sounds = { tap: jest.fn(), timeUp: jest.fn() };
    const mounted = await renderTree(
      React.createElement(
        UiSoundContext.Provider,
        { value: sounds },
        React.createElement(EndlessScreen, {
          onExitToModes: jest.fn(),
          storage: new MemoryStorage(),
          rewardedAd: null,
        }),
      ),
    );
    try {
      await flush();
      expect(sounds.timeUp).not.toHaveBeenCalled();

      await advance(20 * 60 * 1000);
      expect(has(mounted, 'endless-result-screen')).toBe(true);
      expect(sounds.timeUp).toHaveBeenCalledTimes(1);

      await advance(5_000);
      expect(sounds.timeUp).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('Endless Time’s Up continue button', () => {
  it('shows Continue with an ad badge, and a reward opens the next puzzle', async () => {
    const ad = new FakeRewardedAd();
    const { mounted, firstMeta } = await renderAndTimeOut(ad);
    try {
      expect(has(mounted, 'endless-result-screen')).toBe(true);
      expect(has(mounted, 'endless-result-ad-badge')).toBe(true);
      expect(textOf(findByTestID(mounted.container, 'endless-result-continues-left'))).toBe(
        'Continues left: 3',
      );
      expect(ad.preloads).toBeGreaterThan(0);

      await press(findByTestID(mounted.container, 'endless-result-continue'));
      expect(ad.shows).toBe(1);
      await act(async () => ad.finish('rewarded'));
      await flush();

      expect(has(mounted, 'endless-game-screen')).toBe(true);
      expect(firstMeta.startsWith('Puzzle 1 ')).toBe(true);
      expect(puzzleMeta(mounted).startsWith('Puzzle 2 ')).toBe(true);

      // The next timeout offers one fewer continue.
      await advance(20 * 60 * 1000);
      expect(textOf(findByTestID(mounted.container, 'endless-result-continues-left'))).toBe(
        'Continues left: 2',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the run over and explains when the ad is skipped or unavailable', async () => {
    const ad = new FakeRewardedAd();
    const { mounted } = await renderAndTimeOut(ad);
    try {
      await press(findByTestID(mounted.container, 'endless-result-continue'));
      await act(async () => ad.finish('dismissed'));
      await flush();
      expect(has(mounted, 'endless-result-screen')).toBe(true);
      expect(textOf(findByTestID(mounted.container, 'endless-result-ad-error'))).toBe(
        'Watch the whole ad to continue.',
      );

      await press(findByTestID(mounted.container, 'endless-result-continue'));
      await act(async () => ad.finish('unavailable'));
      await flush();
      expect(has(mounted, 'endless-result-screen')).toBe(true);
      expect(textOf(findByTestID(mounted.container, 'endless-result-ad-error'))).toContain(
        'Try again',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('hides Continue when ads are not available', async () => {
    const { mounted } = await renderAndTimeOut(null);
    try {
      expect(has(mounted, 'endless-result-screen')).toBe(true);
      expect(has(mounted, 'endless-result-continue')).toBe(false);
    } finally {
      mounted.unmount();
    }
  });
});
