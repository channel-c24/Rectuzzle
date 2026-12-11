/**
 * Platform-neutral rewarded-ad flow used by the Endless "Continue" button.
 *
 * The controller keeps at most one ad loaded ahead of time and turns the
 * SDK's event stream into a single promise per show attempt. It never grants
 * a reward on its own: only an EARNED_REWARD event from the SDK resolves a
 * show with `'rewarded'`.
 */

export type RewardedOutcome = 'rewarded' | 'dismissed' | 'unavailable';

export type RewardedAdEvent = 'loaded' | 'earned' | 'closed' | 'error';

/** The small slice of a rewarded ad object the controller needs. */
export interface RewardedAdHandle {
  load(): void;
  show(): Promise<void>;
  on(event: RewardedAdEvent, listener: () => void): () => void;
  destroy(): void;
}

export type RewardedAdFactory = () => RewardedAdHandle | null;

export interface RewardedAdController {
  /** Starts loading an ad in the background if none is loaded or loading. */
  preload(): void;
  /** Loads (if needed) and shows an ad, resolving once it is closed. */
  show(): Promise<RewardedOutcome>;
  /** True while an ad is fully loaded and ready to show at once. */
  isReady(): boolean;
}

type SlotState = 'loading' | 'ready' | 'failed';

interface Slot {
  readonly ad: RewardedAdHandle;
  state: SlotState;
  readonly waiters: ((ready: boolean) => void)[];
  readonly unsubscribe: (() => void)[];
}

export const DEFAULT_LOAD_TIMEOUT_MS = 12_000;

export function createRewardedAdController(
  factory: RewardedAdFactory,
  { loadTimeoutMs = DEFAULT_LOAD_TIMEOUT_MS }: { loadTimeoutMs?: number } = {},
): RewardedAdController {
  let slot: Slot | null = null;
  let showing = false;

  const dispose = (target: Slot) => {
    target.unsubscribe.forEach((unsubscribe) => unsubscribe());
    target.unsubscribe.length = 0;
    try {
      target.ad.destroy();
    } catch {
      // A destroyed or broken ad has nothing left to release.
    }
    if (slot === target) {
      slot = null;
    }
  };

  const settle = (target: Slot, ready: boolean) => {
    target.state = ready ? 'ready' : 'failed';
    const waiters = target.waiters.splice(0);
    waiters.forEach((resolve) => resolve(ready));
  };

  const startLoad = (): Slot | null => {
    if (slot !== null && slot.state !== 'failed') {
      return slot;
    }
    if (slot !== null) {
      dispose(slot);
    }

    let ad: RewardedAdHandle | null;
    try {
      ad = factory();
    } catch {
      ad = null;
    }
    if (ad === null) {
      return null;
    }

    const next: Slot = { ad, state: 'loading', waiters: [], unsubscribe: [] };
    slot = next;
    next.unsubscribe.push(
      ad.on('loaded', () => settle(next, true)),
      ad.on('error', () => {
        // Errors while showing are handled by the show listener below.
        if (next.state === 'loading') {
          settle(next, false);
        }
      }),
    );

    try {
      ad.load();
    } catch {
      settle(next, false);
    }
    return next;
  };

  const waitUntilReady = (target: Slot): Promise<boolean> => {
    if (target.state !== 'loading') {
      return Promise.resolve(target.state === 'ready');
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const index = target.waiters.indexOf(onSettled);
        if (index >= 0) {
          target.waiters.splice(index, 1);
        }
        resolve(false);
      }, loadTimeoutMs);
      const onSettled = (ready: boolean) => {
        clearTimeout(timer);
        resolve(ready);
      };
      target.waiters.push(onSettled);
    });
  };

  const presentLoaded = (target: Slot): Promise<RewardedOutcome> =>
    new Promise((resolve) => {
      let earned = false;
      let finished = false;
      const listeners: (() => void)[] = [];
      const finish = (outcome: RewardedOutcome) => {
        if (finished) {
          return;
        }
        finished = true;
        listeners.forEach((unsubscribe) => unsubscribe());
        dispose(target);
        resolve(outcome);
      };

      listeners.push(
        target.ad.on('earned', () => {
          earned = true;
        }),
        target.ad.on('closed', () => finish(earned ? 'rewarded' : 'dismissed')),
        target.ad.on('error', () => finish(earned ? 'rewarded' : 'unavailable')),
      );

      let shown: Promise<void>;
      try {
        shown = target.ad.show();
      } catch {
        finish('unavailable');
        return;
      }
      shown.catch(() => finish('unavailable'));
    });

  return {
    preload() {
      if (!showing) {
        startLoad();
      }
    },

    isReady() {
      return slot !== null && slot.state === 'ready';
    },

    async show() {
      if (showing) {
        return 'unavailable';
      }
      showing = true;
      try {
        const target = startLoad();
        if (target === null) {
          return 'unavailable';
        }
        const ready = await waitUntilReady(target);
        if (!ready || slot !== target) {
          // Leave a timed-out load running so a retry can reuse it.
          if (target.state === 'failed') {
            dispose(target);
          }
          return 'unavailable';
        }
        return await presentLoaded(target);
      } finally {
        showing = false;
      }
    },
  };
}
