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
import { createInitialProgress, progressReducer } from '../../src/state/progress';
import { GameScreen } from '../../src/ui/GameScreen';
import { findByTestID, findNode, press, renderTree, textOf, textsIn } from '../support/testRenderer';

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

async function renderGame(rewardedAd: RewardedAdController | null) {
  const onSolved = jest.fn();
  const mounted = await renderTree(
    React.createElement(GameScreen, {
      puzzle: DEFAULT_PUZZLE,
      onExit: jest.fn(),
      onSolved,
      hasNextLevel: true,
      onNextLevel: jest.fn(),
      rewardedAd,
    }),
  );
  return { mounted, onSolved };
}

function modalVisible(container: Parameters<typeof findNode>[0]): boolean {
  return findNode(container, (node) => node.props.testID === 'completion-modal-card') !== null;
}

function skipButton(container: Parameters<typeof findNode>[0]) {
  return findNode(container, (node) => node.props.testID === 'classic-skip-button');
}

describe('Classic Skip Level with a rewarded ad', () => {
  it('shows a Skip Level button with the ad emblem and preloads an ad', async () => {
    const ad = new FakeRewardedAd();
    const { mounted } = await renderGame(ad);

    const button = findByTestID(mounted.container, 'classic-skip-button');
    expect(textsIn(button)).toContain('Skip Level');
    expect(findByTestID(mounted.container, 'classic-skip-ad-badge')).toBeTruthy();
    // The ▶ emblem is explained in plain words under the buttons.
    expect(textOf(findByTestID(mounted.container, 'classic-ad-note'))).toBe(
      '\u25B6 plays a short sponsored video',
    );
    expect(ad.preloads).toBeGreaterThan(0);
    expect(modalVisible(mounted.container)).toBe(false);
  });

  it('completes the level with one star after the ad is watched', async () => {
    const ad = new FakeRewardedAd();
    const { mounted, onSolved } = await renderGame(ad);

    await press(findByTestID(mounted.container, 'classic-skip-button'));
    expect(ad.shows).toBe(1);
    // The label stays the same while loading; only the emblem turns into a spinner.
    expect(textsIn(findByTestID(mounted.container, 'classic-skip-button'))).toContain(
      'Skip Level',
    );
    expect(findByTestID(mounted.container, 'classic-skip-ad-badge-loading')).toBeTruthy();

    ad.finish('rewarded');
    await flush();

    expect(onSolved).toHaveBeenCalledWith(DEFAULT_PUZZLE.id, 1);
    expect(modalVisible(mounted.container)).toBe(true);
    expect(textsIn(mounted.container)).toContain('Level Complete!');
    expect(findByTestID(mounted.container, 'classic-skip-button').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it.each<RewardedOutcome>(['dismissed', 'unavailable'])(
    'does not skip when the ad is %s',
    async (outcome) => {
      const ad = new FakeRewardedAd();
      const { mounted, onSolved } = await renderGame(ad);

      await press(findByTestID(mounted.container, 'classic-skip-button'));
      ad.finish(outcome);
      await flush();

      expect(onSolved).not.toHaveBeenCalled();
      expect(modalVisible(mounted.container)).toBe(false);
      const error = textOf(findByTestID(mounted.container, 'classic-skip-ad-error'));
      expect(error).toBe(
        outcome === 'dismissed'
          ? 'Watch the whole ad to skip this level.'
          : 'Couldn’t load the video. Check your internet connection and try again.',
      );
      // The player can try again.
      expect(skipButton(mounted.container)).not.toBeNull();
    },
  );

  it('hides the button when ads are not available', async () => {
    const { mounted } = await renderGame(null);
    expect(skipButton(mounted.container)).toBeNull();
  });

  it('never lowers a better rating saved earlier', () => {
    const base = { type: 'completeLevel' as const, index: 0, totalLevels: 5, puzzleId: 'p1' };
    const threeStars = progressReducer(createInitialProgress(), { ...base, stars: 3 });
    const afterSkip = progressReducer(threeStars, { ...base, stars: 1 });
    expect(afterSkip.bestStarsByPuzzleId.p1).toBe(3);
    expect(afterSkip.unlockedCount).toBe(2);
  });
});
