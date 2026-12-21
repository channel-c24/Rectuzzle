import {
  ADS_SUPPORTED,
  createInterstitialAd,
  createRewardedAd,
  initializeAds,
  isAdPrivacyOptionsRequired,
  showAdPrivacyOptions,
} from './adsSdk';
import { INTERSTITIAL_EVERY_SOLVED_LEVELS } from './adConfig';
import { hasInternetConnection } from './connectivity';
import { createInterstitialPacer } from './interstitialPacer';
import { createRewardedAdController, type RewardedAdController } from './rewardedController';

export { ADS_SUPPORTED, initializeAds, isAdPrivacyOptionsRequired, showAdPrivacyOptions };
export {
  HINTS_PER_AD,
  INTERSTITIAL_EVERY_SOLVED_LEVELS,
  MAX_AD_CONTINUES_PER_RUN,
} from './adConfig';
export { createInterstitialPacer, type InterstitialPacer } from './interstitialPacer';
export type { RewardedAdController, RewardedOutcome } from './rewardedController';

const controller = createRewardedAdController(createRewardedAd);

function gatedBehindConsent(inner: RewardedAdController): RewardedAdController {
  // Consent/SDK start-up that did not succeed is on our side: the caller
  // decides from the connection whether that may still earn the reward.
  return {
    preload() {
      void initializeAds().then(
        (canRequestAds) => {
          if (canRequestAds) {
            inner.preload();
          }
        },
        () => {},
      );
    },
    isReady: () => inner.isReady(),
    async show() {
      const canRequestAds = await initializeAds().catch(() => false);
      return canRequestAds ? inner.show() : 'unfilled';
    },
  };
}

/**
 * When no ad could be shown for a reason on our side (`'unfilled'`), the
 * player still gets the reward, so a ▶ button never fails because of the app,
 * AdMob or Google. Only if the internet is really there: a player who turns it
 * off gets `'unavailable'` and no reward.
 */
export function rewardWhenAdFailsOnOurSide(
  inner: RewardedAdController,
  isOnline: () => Promise<boolean> = () => hasInternetConnection(),
): RewardedAdController {
  return {
    preload: () => inner.preload(),
    isReady: () => inner.isReady(),
    async show() {
      const outcome = await inner.show();
      if (outcome !== 'unfilled') {
        return outcome;
      }
      const online = await isOnline().catch(() => false);
      return online ? 'rewarded' : 'unavailable';
    },
  };
}

/** Interstitials give no reward, so "no ad on our side" is simply no ad. */
function withoutFreeOutcome(inner: RewardedAdController): RewardedAdController {
  return {
    preload: () => inner.preload(),
    isReady: () => inner.isReady(),
    async show() {
      const outcome = await inner.show();
      return outcome === 'unfilled' ? 'unavailable' : outcome;
    },
  };
}

/**
 * The shared rewarded ad behind the Endless "Continue" button. Every request
 * first waits for the consent prompts and SDK start-up, so no ad is ever
 * requested before the player has answered them.
 */
export const continueRewardedAd: RewardedAdController = rewardWhenAdFailsOnOurSide(
  gatedBehindConsent(controller),
);

/**
 * The Classic "Skip Level" button uses the same rewarded ad slot as the
 * Endless Continue button; only one of them is ever on screen.
 */
export const skipLevelRewardedAd: RewardedAdController = continueRewardedAd;

/** The Classic Hint button earns hints from the same rewarded ad slot. */
export const hintRewardedAd: RewardedAdController = continueRewardedAd;

/** The mode menu "Save Streak" button uses the same rewarded ad slot. */
export const streakRescueRewardedAd: RewardedAdController = continueRewardedAd;

/**
 * The interstitial shown between Classic levels. It is only shown when it is
 * already loaded, so a slow or missing ad never delays the completion card.
 */
export const levelInterstitialAd: RewardedAdController = withoutFreeOutcome(
  gatedBehindConsent(createRewardedAdController(createInterstitialAd)),
);

/** Shared for the whole app session: the count survives level changes. */
export const levelInterstitialPacer = createInterstitialPacer(INTERSTITIAL_EVERY_SOLVED_LEVELS);
