import {
  CONNECTIVITY_CHECK_URL,
  hasInternetConnection,
  type FetchLike,
} from '../../src/ads/connectivity';
import { rewardWhenAdFailsOnOurSide } from '../../src/ads';
import type { RewardedAdController, RewardedOutcome } from '../../src/ads/rewardedController';

function fakeController(outcome: RewardedOutcome): RewardedAdController {
  return {
    preload: jest.fn(),
    isReady: () => false,
    show: jest.fn(async () => outcome),
  };
}

describe('rewardWhenAdFailsOnOurSide', () => {
  it('grants the reward when no ad came on our side and the internet works', async () => {
    const isOnline = jest.fn(async () => true);
    const ad = rewardWhenAdFailsOnOurSide(fakeController('unfilled'), isOnline);
    await expect(ad.show()).resolves.toBe('rewarded');
    expect(isOnline).toHaveBeenCalledTimes(1);
  });

  it('gives nothing when the internet is off, even if the SDK blamed itself', async () => {
    const ad = rewardWhenAdFailsOnOurSide(fakeController('unfilled'), async () => false);
    await expect(ad.show()).resolves.toBe('unavailable');
  });

  it('gives nothing when the connectivity check itself fails', async () => {
    const ad = rewardWhenAdFailsOnOurSide(fakeController('unfilled'), async () => {
      throw new Error('boom');
    });
    await expect(ad.show()).resolves.toBe('unavailable');
  });

  it('passes every other outcome through without checking the connection', async () => {
    for (const outcome of ['rewarded', 'dismissed', 'unavailable'] as const) {
      const isOnline = jest.fn(async () => true);
      const ad = rewardWhenAdFailsOnOurSide(fakeController(outcome), isOnline);
      await expect(ad.show()).resolves.toBe(outcome);
      expect(isOnline).not.toHaveBeenCalled();
    }
  });
});

describe('hasInternetConnection', () => {
  it('is true only for a successful answer from the check page', async () => {
    const ok: FetchLike = jest.fn(async () => ({ ok: true }));
    await expect(hasInternetConnection(ok)).resolves.toBe(true);
    expect((ok as jest.Mock).mock.calls[0]![0]).toBe(CONNECTIVITY_CHECK_URL);

    await expect(hasInternetConnection(async () => ({ ok: false }))).resolves.toBe(false);
    await expect(
      hasInternetConnection(async () => {
        throw new TypeError('Network request failed');
      }),
    ).resolves.toBe(false);
  });

  it('counts a slow answer as offline', async () => {
    jest.useFakeTimers();
    try {
      const never: FetchLike = () => new Promise(() => {});
      const result = hasInternetConnection(never, 100);
      jest.advanceTimersByTime(150);
      await expect(result).resolves.toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
