import {
  classifyLoadError,
  createRewardedAdController,
  type RewardedAdEvent,
  type RewardedAdHandle,
} from '../../src/ads/rewardedController';

class FakeAd implements RewardedAdHandle {
  readonly listeners = new Map<RewardedAdEvent, Set<(payload?: unknown) => void>>();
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
  on(event: RewardedAdEvent, listener: (payload?: unknown) => void) {
    const set = this.listeners.get(event) ?? new Set();
    set.add(listener);
    this.listeners.set(event, set);
    return () => set.delete(listener);
  }
  destroy() {
    this.destroyed = true;
  }
  emit(event: RewardedAdEvent, payload?: unknown) {
    [...(this.listeners.get(event) ?? [])].forEach((listener) => listener(payload));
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

  it('reports unavailable when loading fails offline, then retries with a new ad', async () => {
    const ads: FakeAd[] = [];
    const controller = createRewardedAdController(() => {
      const ad = new FakeAd();
      ads.push(ad);
      return ad;
    });
    const first = controller.show();
    ads[0]!.emit('error', { reason: 'network-error', phase: 'load' });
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

  it('reports unfilled when a loaded ad cannot be shown or no ad can be created', async () => {
    const ad = new FakeAd();
    ad.showResult = Promise.reject(new Error('not ready'));
    const controller = createRewardedAdController(() => ad);
    const result = controller.show();
    ad.emit('loaded');
    await expect(result).resolves.toBe('unfilled');

    await expect(createRewardedAdController(() => null).show()).resolves.toBe('unfilled');
  });

  it('reports unfilled when Google has no ad or the account is not set up', async () => {
    for (const error of [
      { reason: 'no-fill', phase: 'load' },
      { reason: 'mediation-no-fill', phase: 'load' },
      { reason: 'internal-error', phase: 'load' },
      { reason: 'invalid-request', phase: 'load' },
      { reason: 'app-id-missing', phase: 'load' },
      undefined,
    ]) {
      const ad = new FakeAd();
      const controller = createRewardedAdController(() => ad);
      const result = controller.show();
      ad.emit('error', error);
      await expect(result).resolves.toBe('unfilled');
    }
  });

  it('reports unavailable for every kind of connection failure', async () => {
    for (const error of [
      { reason: 'network-error', phase: 'load' },
      { reason: 'timeout', phase: 'load' },
      { code: 'googleMobileAds/network-error' },
      { reason: 'unknown', message: 'The Internet connection appears to be offline.' },
    ]) {
      const ad = new FakeAd();
      const controller = createRewardedAdController(() => ad);
      const result = controller.show();
      ad.emit('error', error);
      await expect(result).resolves.toBe('unavailable');
    }
  });
});

describe('classifyLoadError', () => {
  it('counts only network and timeout failures as offline', () => {
    expect(classifyLoadError({ reason: 'network-error' })).toBe('offline');
    expect(classifyLoadError({ reason: 'timeout' })).toBe('offline');
    expect(classifyLoadError({ reason: 'no-fill' })).toBe('unfilled');
    expect(classifyLoadError({ reason: 'server-error' })).toBe('unfilled');
    expect(classifyLoadError(null)).toBe('unfilled');
    expect(classifyLoadError('weird')).toBe('unfilled');
  });
});
