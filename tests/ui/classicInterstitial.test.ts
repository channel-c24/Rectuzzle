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

import {
  createInterstitialPacer,
  type InterstitialPacer,
  type RewardedAdController,
  type RewardedOutcome,
} from '../../src/ads';
import type { Puzzle } from '../../src/domain/types';
import { GameScreen } from '../../src/ui/GameScreen';
import {
  findByTestID,
  findNode,
  renderTree,
  styleOf,
  type MountedTree,
} from '../support/testRenderer';

/** A 2x2 board solved by one rectangle covering it. */
const TINY: Puzzle = {
  version: 1,
  id: 'tiny',
  width: 2,
  height: 2,
  clues: [{ row: 0, col: 0, value: 4 }],
  solution: [{ row: 0, col: 0, width: 2, height: 2 }],
};

class FakeInterstitial implements RewardedAdController {
  preloads = 0;
  shows = 0;
  ready = true;
  private resolveShow: ((outcome: RewardedOutcome) => void) | null = null;
  preload() {
    this.preloads += 1;
  }
  isReady() {
    return this.ready;
  }
  show() {
    this.shows += 1;
    return new Promise<RewardedOutcome>((resolve) => {
      this.resolveShow = resolve;
    });
  }
  close() {
    this.resolveShow?.('dismissed');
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

function touchHistory(x: number, y: number, startX: number, startY: number, t: number) {
  return {
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: t,
    touchBank: [
      {
        touchActive: true,
        startPageX: startX,
        startPageY: startY,
        startTimeStamp: 1,
        currentPageX: x,
        currentPageY: y,
        currentTimeStamp: t,
        previousPageX: startX,
        previousPageY: startY,
        previousTimeStamp: t - 1,
      },
    ],
  };
}

async function solveTiny(mounted: MountedTree) {
  const width = styleOf(findByTestID(mounted.container, 'board-root')).width as number;
  const cell = (width - 4) / TINY.width;
  const surface = findByTestID(mounted.container, 'board-surface');
  type Handler = (event: unknown) => void;
  const props = surface.props as Record<string, Handler>;
  const sx = cell * 0.5;
  const sy = cell * 0.5;
  const ex = cell * 1.5;
  const ey = cell * 1.5;
  await act(async () => {
    props.onResponderGrant({
      nativeEvent: { locationX: sx, locationY: sy },
      touchHistory: touchHistory(sx, sy, sx, sy, 1),
    });
    props.onResponderMove({
      nativeEvent: {},
      touchHistory: touchHistory(ex, ey, sx, sy, 2),
    });
    props.onResponderRelease({
      nativeEvent: {},
      touchHistory: touchHistory(ex, ey, sx, sy, 2),
    });
  });
  await flush();
}

function modalVisible(mounted: MountedTree): boolean {
  return (
    findNode(mounted.container, (node) => node.props.testID === 'completion-modal-card') !== null
  );
}

async function playLevel(ad: FakeInterstitial | null, pacer: InterstitialPacer, isEndless = false) {
  const onSolved = jest.fn();
  const mounted = await renderTree(
    React.createElement(GameScreen, {
      puzzle: TINY,
      onExit: jest.fn(),
      onSolved,
      hasNextLevel: true,
      onNextLevel: jest.fn(),
      isEndless,
      rewardedAd: null,
      interstitialAd: ad,
      interstitialPacer: pacer,
    }),
  );
  await solveTiny(mounted);
  return { mounted, onSolved };
}

describe('Classic interstitial every third solved level', () => {
  it('shows the ad before the third completion card, then the card', async () => {
    const ad = new FakeInterstitial();
    const pacer = createInterstitialPacer(3);

    for (let level = 1; level <= 2; level += 1) {
      const { mounted, onSolved } = await playLevel(ad, pacer);
      expect(onSolved).toHaveBeenCalledWith('tiny', 3);
      expect(modalVisible(mounted)).toBe(true);
      expect(ad.shows).toBe(0);
      mounted.unmount();
    }

    const third = await playLevel(ad, pacer);
    expect(ad.preloads).toBeGreaterThan(0);
    expect(ad.shows).toBe(1);
    expect(third.onSolved).toHaveBeenCalledWith('tiny', 3);
    expect(modalVisible(third.mounted)).toBe(false);

    ad.close();
    await flush();
    expect(modalVisible(third.mounted)).toBe(true);
    third.mounted.unmount();

    // The count starts again: the fourth level has no ad.
    const fourth = await playLevel(ad, pacer);
    expect(ad.shows).toBe(1);
    expect(modalVisible(fourth.mounted)).toBe(true);
    fourth.mounted.unmount();
  });

  it('opens the card at once when the ad is not loaded, and tries again next level', async () => {
    const ad = new FakeInterstitial();
    ad.ready = false;
    const pacer = createInterstitialPacer(3);
    for (let level = 1; level <= 3; level += 1) {
      const { mounted } = await playLevel(ad, pacer);
      expect(modalVisible(mounted)).toBe(true);
      mounted.unmount();
    }
    expect(ad.shows).toBe(0);

    ad.ready = true;
    const next = await playLevel(ad, pacer);
    expect(ad.shows).toBe(1);
    expect(modalVisible(next.mounted)).toBe(false);
    next.mounted.unmount();
  });

  it('is off in Endless and when ads are not available', async () => {
    const ad = new FakeInterstitial();
    const pacer = createInterstitialPacer(1);
    const endless = await playLevel(ad, pacer, true);
    expect(ad.shows).toBe(0);
    endless.mounted.unmount();

    const noAds = await playLevel(null, pacer);
    expect(modalVisible(noAds.mounted)).toBe(true);
    noAds.mounted.unmount();
  });
});

describe('Classic solve time for statistics', () => {
  it('reports the time once when the level is solved', async () => {
    const nowSpy = jest.spyOn(Date, 'now');
    let now = 10_000;
    nowSpy.mockImplementation(() => now);
    try {
      const onSolveTime = jest.fn();
      const mounted = await renderTree(
        React.createElement(GameScreen, {
          puzzle: TINY,
          onExit: jest.fn(),
          onSolved: jest.fn(),
          onSolveTime,
          hasNextLevel: true,
          onNextLevel: jest.fn(),
          rewardedAd: null,
          interstitialAd: null,
        }),
      );
      now = 17_500;
      await solveTiny(mounted);
      expect(onSolveTime).toHaveBeenCalledTimes(1);
      expect(onSolveTime).toHaveBeenCalledWith('tiny', 7_500);
      mounted.unmount();
    } finally {
      nowSpy.mockRestore();
    }
  });
});
