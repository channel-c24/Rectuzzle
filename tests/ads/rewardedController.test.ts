import {
  createRewardedAdController,
  type RewardedAdEvent,
  type RewardedAdHandle,
} from '../../src/ads/rewardedController';

class FakeAd implements RewardedAdHandle {
  readonly listeners = new Map<RewardedAdEvent, Set<() => void>>();
  loads = 0;
  shows = 0;
  destroyed = false;
  showResult: Promise<void> = Promise.resolve();

  load() {
    this.loads += 1;
  }
  show() {
    this.shows += 1;
    return this.showResult;
  }
  on(event: RewardedAdEvent, listener: () => void) {
    const set = this.listeners.get(event) ?? new Set();
    set.add(listener);
    this.listeners.set(event, set);
    return () => set.delete(listener);
  }
  destroy() {
    this.destroyed = true;
  }
  emit(event: RewardedAdEvent) {
    [...(this.listeners.get(event) ?? [])].forEach((listener) => listener());
  }
}

const flush = async () => {
  for (let i = 0; i < 10; i += 1) {
    await Promise.resolve();
  }
};

describe('createRewardedAdController', () => {
  it('resolves rewarded only after the reward event and the ad closing', async () => {
    const ads: FakeAd[] = [];
    const controller = createRewardedAdController(() => {
      const ad = new FakeAd();
      ads.push(ad);
      return ad;
    });

    controller.preload();
    expect(ads).toHaveLength(1);
    ads[0]!.emit('loaded');
    expect(controller.isReady()).toBe(true);

    const result = controller.show();
    await flush();
    expect(ads[0]!.shows).toBe(1);
    ads[0]!.emit('earned');
    ads[0]!.emit('closed');
    await expect(result).resolves.toBe('rewarded');
    expect(ads[0]!.destroyed).toBe(true);
  });

  it('reports dismissed when the ad closes without a reward', async () => {
    const ad = new FakeAd();
    const controller = createRewardedAdController(() => ad);
    const result = controller.show();
    ad.emit('loaded');
    await flush();
    ad.emit('closed');
    await expect(result).resolves.toBe('dismissed');
  });

  it('reports unavailable when loading fails, then retries with a new ad', async () => {
    const ads: FakeAd[] = [];
    const controller = createRewardedAdController(() => {
      const ad = new FakeAd();
      ads.push(ad);
      return ad;
    });
    const first = controller.show();
    ads[0]!.emit('error');
    await expect(first).resolves.toBe('unavailable');

    const second = controller.show();
    expect(ads).toHaveLength(2);
    ads[1]!.emit('loaded');
    await flush();
    ads[1]!.emit('earned');
    ads[1]!.emit('closed');
    await expect(second).resolves.toBe('rewarded');
  });

  it('reports unavailable when loading takes too long', async () => {
    jest.useFakeTimers();
    try {
      const controller = createRewardedAdController(() => new FakeAd(), { loadTimeoutMs: 100 });
      const result = controller.show();
      jest.advanceTimersByTime(150);
      await expect(result).resolves.toBe('unavailable');
    } finally {
      jest.useRealTimers();
    }
  });

  it('reports unavailable when show is rejected or no ad can be created', async () => {
    const ad = new FakeAd();
    ad.showResult = Promise.reject(new Error('not ready'));
    const controller = createRewardedAdController(() => ad);
    const result = controller.show();
    ad.emit('loaded');
    await expect(result).resolves.toBe('unavailable');

    await expect(createRewardedAdController(() => null).show()).resolves.toBe('unavailable');
  });
});
