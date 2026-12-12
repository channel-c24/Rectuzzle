import {
  ADS_SUPPORTED,
  createRewardedAd,
  initializeAds,
  isAdPrivacyOptionsRequired,
  showAdPrivacyOptions,
} from './adsSdk';
import { createRewardedAdController, type RewardedAdController } from './rewardedController';

export { ADS_SUPPORTED, initializeAds, isAdPrivacyOptionsRequired, showAdPrivacyOptions };
export { MAX_AD_CONTINUES_PER_RUN } from './adConfig';
export type { RewardedAdController, RewardedOutcome } from './rewardedController';

const controller = createRewardedAdController(createRewardedAd);

/**
 * The shared rewarded ad behind the Endless "Continue" button. Every request
 * first waits for the consent prompts and SDK start-up, so no ad is ever
 * requested before the player has answered them.
 */
export const continueRewardedAd: RewardedAdController = {
  preload() {
    void initializeAds().then(
      (canRequestAds) => {
        if (canRequestAds) {
          controller.preload();
        }
      },
      () => {},
    );
  },
  isReady: () => controller.isReady(),
  async show() {
    const canRequestAds = await initializeAds().catch(() => false);
    return canRequestAds ? controller.show() : 'unavailable';
  },
};

/**
 * The Classic "Skip Level" button uses the same rewarded ad slot as the
 * Endless Continue button; only one of them is ever on screen.
 */
export const skipLevelRewardedAd: RewardedAdController = continueRewardedAd;
