import {
  ADS_SUPPORTED,
  createInterstitialAd,
  createRewardedAd,
  initializeAds,
  isAdPrivacyOptionsRequired,
  showAdPrivacyOptions,
} from './adsSdk';
import { INTERSTITIAL_EVERY_SOLVED_LEVELS } from './adConfig';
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
      return canRequestAds ? inner.show() : 'unavailable';
    },
  };
}

/**
 * The shared rewarded ad behind the Endless "Continue" button. Every request
 * first waits for the consent prompts and SDK start-up, so no ad is ever
 * requested before the player has answered them.
 */
export const continueRewardedAd: RewardedAdController = gatedBehindConsent(controller);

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
export const levelInterstitialAd: RewardedAdController = gatedBehindConsent(
  createRewardedAdController(createInterstitialAd),
);

/** Shared for the whole app session: the count survives level changes. */
export const levelInterstitialPacer = createInterstitialPacer(INTERSTITIAL_EVERY_SOLVED_LEVELS);
