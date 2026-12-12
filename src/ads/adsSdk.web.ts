import type { RewardedAdFactory } from './rewardedController';

/** The web build (used for store screenshots) has no ads. */
export const ADS_SUPPORTED = false;

export function initializeAds(): Promise<boolean> {
  return Promise.resolve(false);
}

export const createRewardedAd: RewardedAdFactory = () => null;

export const createInterstitialAd: RewardedAdFactory = () => null;

export function isAdPrivacyOptionsRequired(): Promise<boolean> {
  return Promise.resolve(false);
}

export function showAdPrivacyOptions(): Promise<void> {
  return Promise.resolve();
}
