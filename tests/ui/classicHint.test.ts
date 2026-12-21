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

import type { RewardedAdController, RewardedOutcome } from '../../src/ads';
import { DEFAULT_PUZZLE } from '../../src/data';
import type { Puzzle } from '../../src/domain/types';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { createHintWallet, type HintWallet } from '../../src/storage/hintBalance';
import { GameScreen } from '../../src/ui/GameScreen';
import { findByTestID, findNode, press, renderTree, textOf, textsIn } from '../support/testRenderer';

class FakeRewardedAd implements RewardedAdController {
  shows = 0;
  private resolveShow: ((outcome: RewardedOutcome) => void) | null = null;
  preload() {}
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

const emptyStorage: KeyValueStorage = {
  getItem: async () => null,
  setItem: async () => undefined,
  removeItem: async () => undefined,
};

async function flush(turns = 12) {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

async function renderGame(
  hintAd: RewardedAdController | null,
  wallet: HintWallet,
  puzzle: Puzzle = DEFAULT_PUZZLE,
) {
  const onSolved = jest.fn();
  const mounted = await renderTree(
    React.createElement(GameScreen, {
      puzzle,
      onExit: jest.fn(),
      onSolved,
      hasNextLevel: true,
      onNextLevel: jest.fn(),
      rewardedAd: null,
      interstitialAd: null,
      hintAd,
      hintWallet: wallet,
    }),
  );
  await flush();
  return { mounted, onSolved };
}

function placedCount(container: Parameters<typeof findNode>[0]): string {
  return textsIn(findByTestID(container, 'classic-status')).join(' ');
}

describe('Classic Hint button', () => {
  it('offers three hints for an ad when none are left', async () => {
    const ad = new FakeRewardedAd();
    const wallet = createHintWallet(emptyStorage);
    const { mounted } = await renderGame(ad, wallet);

    const button = findByTestID(mounted.container, 'classic-hint-button');
    expect(textsIn(button)).toContain('+3 Hints');
    expect(findByTestID(mounted.container, 'classic-hint-ad-badge')).toBeTruthy();
    expect(textsIn(button).join(' ')).not.toMatch(/ad/i);
  });

  it('gives three hints for a watched ad without using one', async () => {
    const ad = new FakeRewardedAd();
    const wallet = createHintWallet(emptyStorage);
    const { mounted } = await renderGame(ad, wallet);

    await press(findByTestID(mounted.container, 'classic-hint-button'));
    expect(ad.shows).toBe(1);
    ad.finish('rewarded');
    await flush();

    expect(wallet.get()).toBe(3);
    expect(placedCount(mounted.container)).toContain('0 placed');
    const button = findByTestID(mounted.container, 'classic-hint-button');
    // The saved count sits in a small pill beside the word.
    expect(textsIn(button)).toEqual(expect.arrayContaining(['Hint', '3']));
    expect(findNode(mounted.container, (n) => n.props.testID === 'classic-hint-ad-badge')).toBeNull();

    // Saved hints are used without another ad.
    await press(button);
    await flush();
    expect(ad.shows).toBe(1);
    expect(wallet.get()).toBe(2);
    expect(placedCount(mounted.container)).toContain('1 placed');
    expect(textsIn(findByTestID(mounted.container, 'classic-hint-button'))).toEqual(
      expect.arrayContaining(['Hint', '2']),
    );
  });

  it.each<RewardedOutcome>(['dismissed', 'unavailable'])(
    'gives no hints when the ad is %s',
    async (outcome) => {
      const ad = new FakeRewardedAd();
      const wallet = createHintWallet(emptyStorage);
      const { mounted } = await renderGame(ad, wallet);

      await press(findByTestID(mounted.container, 'classic-hint-button'));
      ad.finish(outcome);
      await flush();

      expect(wallet.get()).toBe(0);
      expect(textOf(findByTestID(mounted.container, 'classic-hint-ad-error'))).toBe(
        outcome === 'dismissed'
          ? 'Watch the whole ad to get hints.'
          : 'Couldn’t load the video. Check your internet connection and try again.',
      );
    },
  );

  it('solves the level with hints and keeps all stars', async () => {
    const wallet = createHintWallet(emptyStorage);
    await wallet.load();
    wallet.add(DEFAULT_PUZZLE.solution.length);
    const { mounted, onSolved } = await renderGame(new FakeRewardedAd(), wallet);

    for (let i = 0; i < DEFAULT_PUZZLE.solution.length; i += 1) {
      await press(findByTestID(mounted.container, 'classic-hint-button'));
      await flush();
    }

    expect(onSolved).toHaveBeenCalledWith(DEFAULT_PUZZLE.id, 3);
    expect(wallet.get()).toBe(0);
  });

  it('hides the button when ads are not available', async () => {
    const { mounted } = await renderGame(null, createHintWallet(emptyStorage));
    expect(findNode(mounted.container, (n) => n.props.testID === 'classic-hint-button')).toBeNull();
  });

  it('plays the removal effect on wrong rectangles before placing the hint', async () => {
    // 4x2 board, two 2x2 answers. A full-width top row is a legal but wrong
    // move that blocks both answers.
    const puzzle: Puzzle = {
      version: 1,
      id: 'hint-conflict',
      width: 4,
      height: 2,
      clues: [
        { row: 0, col: 0, value: 4 },
        { row: 1, col: 3, value: 4 },
      ],
      solution: [
        { row: 0, col: 0, width: 2, height: 2 },
        { row: 0, col: 2, width: 2, height: 2 },
      ],
    };
    const wallet = createHintWallet(emptyStorage);
    await wallet.load();
    wallet.add(1);
    const { mounted } = await renderGame(new FakeRewardedAd(), wallet, puzzle);

    const surface = findByTestID(mounted.container, 'board-surface');
    const cell = (surface.props.style as { width: number }).width / puzzle.width;
    const history = (x: number, y: number, sx: number, sy: number, t: number) => ({
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: t,
      touchBank: [
        {
          touchActive: true,
          startPageX: sx,
          startPageY: sy,
          startTimeStamp: 1,
          currentPageX: x,
          currentPageY: y,
          currentTimeStamp: t,
          previousPageX: sx,
          previousPageY: sy,
          previousTimeStamp: t - 1,
        },
      ],
    });
    const sx = cell / 2;
    const ex = 3.5 * cell;
    await act(async () => {
      (surface.props.onResponderGrant as (e: unknown) => void)({
        nativeEvent: { locationX: sx, locationY: sx },
        touchHistory: history(sx, sx, sx, sx, 1),
      });
      (surface.props.onResponderMove as (e: unknown) => void)({
        nativeEvent: {},
        touchHistory: history(ex, sx, sx, sx, 2),
      });
      (surface.props.onResponderRelease as (e: unknown) => void)({
        nativeEvent: {},
        touchHistory: history(ex, sx, sx, sx, 2),
      });
    });
    expect(placedCount(mounted.container)).toContain('1 placed');

    await press(findByTestID(mounted.container, 'classic-hint-button'));
    await flush();

    // The wrong rectangle is still placed, drawn by the removal effect while
    // it shakes (its resting tile is hidden meanwhile).
    expect(findByTestID(mounted.container, 'board-removal-1')).toBeTruthy();
    expect(
      findNode(mounted.container, (n) => n.props.testID === 'board-tile-0-0-4x1'),
    ).toBeNull();
    expect(placedCount(mounted.container)).toContain('1 placed');
    expect(wallet.get()).toBe(0);

    // Once the effect ends the wrong rectangle is gone and the hint is placed,
    // with no star lost.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    await flush();
    expect(
      findNode(mounted.container, (n) => n.props.testID === 'board-removal-1'),
    ).toBeNull();
    expect(placedCount(mounted.container)).toContain('1 placed');
    expect(findByTestID(mounted.container, 'board-tile-0-0-2x2')).toBeTruthy();
    expect(
      findNode(mounted.container, (n) => n.props.testID === 'board-tile-0-0-4x1'),
    ).toBeNull();
    expect(findByTestID(mounted.container, 'classic-stars').props.accessibilityLabel).toContain(
      '3',
    );
  });
});
