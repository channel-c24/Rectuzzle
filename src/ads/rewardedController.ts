/**
 * Platform-neutral rewarded-ad flow used by every ▶ button.
 *
 * The controller keeps at most one ad loaded ahead of time and turns the
 * SDK's event stream into a single promise per show attempt. It never grants
 * a reward on its own: only an EARNED_REWARD event from the SDK resolves a
 * show with `'rewarded'`.
 *
 * Outcomes:
 * - `'rewarded'`: the player watched the ad to the end.
 * - `'dismissed'`: the player closed the ad early.
 * - `'unavailable'`: no ad because of the player's connection (offline, a
 *   network error, or a load slower than the timeout). No reward.
 * - `'unfilled'`: the connection worked but no ad could be shown, for a reason
 *   on the app's or Google's side (no ad to serve, an AdMob setup or account
 *   problem, an SDK error). Callers above this controller may grant the reward
 *   without an ad, so a ▶ button never fails because of us.
 */

export type RewardedOutcome = 'rewarded' | 'dismissed' | 'unavailable' | 'unfilled';

/** Why an ad load failed: the player's connection, or something on our side. */
export type AdLoadFailure = 'offline' | 'unfilled';

const OFFLINE_REASONS: ReadonlySet<string> = new Set(['network-error', 'timeout']);

/**
 * Sorts an SDK load error into the player's connection or our side. Only a
 * clear network or timeout reason, or a message that names the network, counts
 * as offline; everything else (no-fill, internal/server errors, setup errors,
 * unknown errors) is on our side.
 */
export function classifyLoadError(error: unknown): AdLoadFailure {
  if (typeof error === 'object' && error !== null) {
    const { reason, code, message } = error as {
      reason?: unknown;
      code?: unknown;
      message?: unknown;
    };
    for (const value of [reason, code]) {
      if (typeof value === 'string') {
        const last = value.split('/').pop() ?? value;
        if (OFFLINE_REASONS.has(last)) {
          return 'offline';
        }
      }
    }
    if (typeof message === 'string' && /network|offline|internet|timed out/i.test(message)) {
      return 'offline';
    }
  }
  return 'unfilled';
}

export type RewardedAdEvent = 'loaded' | 'earned' | 'closed' | 'error';

/** The small slice of a rewarded ad object the controller needs. */
export interface RewardedAdHandle {
  load(): void;
  show(): Promise<void>;
  /** `error` listeners receive the SDK's error payload, when there is one. */
  on(event: RewardedAdEvent, listener: (payload?: unknown) => void): () => void;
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
  failure: AdLoadFailure | null;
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

  const settle = (target: Slot, ready: boolean, failure: AdLoadFailure | null = null) => {
    target.state = ready ? 'ready' : 'failed';
    target.failure = ready ? null : failure;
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

    const next: Slot = { ad, state: 'loading', failure: null, waiters: [], unsubscribe: [] };
    slot = next;
    next.unsubscribe.push(
      ad.on('loaded', () => settle(next, true)),
      ad.on('error', (error) => {
        // Errors while showing are handled by the show listener below.
        if (next.state === 'loading') {
          settle(next, false, classifyLoadError(error));
        }
      }),
    );

    try {
      ad.load();
    } catch {
      settle(next, false, 'unfilled');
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
        // The ad had already loaded, so the connection worked: a failure to
        // present it is on our side.
        target.ad.on('error', () => finish(earned ? 'rewarded' : 'unfilled')),
      );

      let shown: Promise<void>;
      try {
        shown = target.ad.show();
      } catch {
        finish('unfilled');
        return;
      }
      shown.catch(() => finish('unfilled'));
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
          // The SDK could not even create an ad object: on our side.
          return 'unfilled';
        }
        const ready = await waitUntilReady(target);
        if (!ready || slot !== target) {
          // A load still running after the timeout means a slow connection:
          // leave it running so a retry can reuse it, and give no reward.
          if (target.state === 'failed') {
            const failure = target.failure;
            dispose(target);
            return failure === 'unfilled' ? 'unfilled' : 'unavailable';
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
