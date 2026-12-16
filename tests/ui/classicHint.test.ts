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

async function renderGame(hintAd: RewardedAdController | null, wallet: HintWallet) {
  const onSolved = jest.fn();
  const mounted = await renderTree(
    React.createElement(GameScreen, {
      puzzle: DEFAULT_PUZZLE,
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

  it('gives three hints for a watched ad and uses one at once', async () => {
    const ad = new FakeRewardedAd();
    const wallet = createHintWallet(emptyStorage);
    const { mounted } = await renderGame(ad, wallet);

    await press(findByTestID(mounted.container, 'classic-hint-button'));
    expect(ad.shows).toBe(1);
    ad.finish('rewarded');
    await flush();

    expect(wallet.get()).toBe(2);
    expect(placedCount(mounted.container)).toContain('1 placed');
    const button = findByTestID(mounted.container, 'classic-hint-button');
    expect(textsIn(button)).toContain('Hint (2)');
    expect(findNode(mounted.container, (n) => n.props.testID === 'classic-hint-ad-badge')).toBeNull();

    // Saved hints are used without another ad.
    await press(button);
    await flush();
    expect(ad.shows).toBe(1);
    expect(wallet.get()).toBe(1);
    expect(placedCount(mounted.container)).toContain('2 placed');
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
          : 'Ad isn’t ready right now. Try again.',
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
});
