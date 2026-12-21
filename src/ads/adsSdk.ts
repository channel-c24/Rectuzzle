import { AppState, Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AdsConsent,
  InterstitialAd,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import {
  getTrackingPermissionsAsync,
  requestTrackingPermissionsAsync,
} from 'expo-tracking-transparency';

import {
  PRODUCTION_INTERSTITIAL_AD_UNIT_IDS,
  PRODUCTION_REWARDED_AD_UNIT_IDS,
  USE_PRODUCTION_ADS,
  resolveAdUnitId,
  type AdBuildFlags,
} from './adConfig';
import type { RewardedAdEvent, RewardedAdFactory, RewardedAdHandle } from './rewardedController';

export const ADS_SUPPORTED = true;

const BUILD_FLAGS: AdBuildFlags = {
  isDev: __DEV__,
  useProductionAds: USE_PRODUCTION_ADS,
};

function rewardedAdUnitId(): string {
  const production =
    Platform.OS === 'ios'
      ? PRODUCTION_REWARDED_AD_UNIT_IDS.ios
      : PRODUCTION_REWARDED_AD_UNIT_IDS.android;
  return resolveAdUnitId(production, TestIds.REWARDED, BUILD_FLAGS);
}

function interstitialAdUnitId(): string {
  const production =
    Platform.OS === 'ios'
      ? PRODUCTION_INTERSTITIAL_AD_UNIT_IDS.ios
      : PRODUCTION_INTERSTITIAL_AD_UNIT_IDS.android;
  return resolveAdUnitId(production, TestIds.INTERSTITIAL, BUILD_FLAGS);
}

let initialization: Promise<boolean> | null = null;

/** Extra pause after the app becomes active, so iOS reliably shows the prompt. */
export const TRACKING_PROMPT_DELAY_MS = 1_000;

/**
 * Resolves once the app is in the foreground and active. iOS silently skips
 * the App Tracking Transparency prompt when it is requested before that,
 * which App Review reports as "the tracking prompt could not be found".
 */
function whenAppIsActive(): Promise<void> {
  if (AppState.currentState === 'active') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        subscription.remove();
        resolve();
      }
    });
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Asks for consent and starts the Google Mobile Ads SDK once per app launch.
 *
 * Order matters: on iOS, Apple's App Tracking Transparency prompt runs first.
 * Once the player has answered it, Google's UMP skips its own "Our app wants
 * to stay free for you" explainer, which only shows while that answer is
 * still open. Then the UMP consent form runs (shown only where the law
 * requires it, e.g. EU/UK), and only then is the SDK initialized. Resolves
 * to whether ads may be requested. Any failure resolves `false`, so the game itself never breaks.
 * A `false` result is not kept: the next call tries again (for example after
 * the player was offline at launch). The tracking prompt itself is asked by
 * iOS only once, so a retry never shows it twice.
 */
export function initializeAds(): Promise<boolean> {
  initialization ??= (async () => {
    let canRequestAds = true;
    if (Platform.OS === 'ios') {
      try {
        const current = await getTrackingPermissionsAsync();
        if (current.status === 'undetermined') {
          await whenAppIsActive();
          await delay(TRACKING_PROMPT_DELAY_MS);
          await whenAppIsActive();
          await requestTrackingPermissionsAsync();
        }
      } catch {
        // A refused or unavailable prompt simply means no tracking.
      }
    }

    try {
      const consent = await AdsConsent.gatherConsent();
      canRequestAds = consent.canRequestAds;
    } catch {
      // Without a consent answer, fall back to the stored consent state.
      try {
        canRequestAds = (await AdsConsent.getConsentInfo()).canRequestAds;
      } catch {
        canRequestAds = false;
      }
    }

    if (!canRequestAds) {
      return false;
    }

    try {
      await mobileAds().setRequestConfiguration({
        // The game is rated for everyone, so only family-safe ads are allowed.
        maxAdContentRating: MaxAdContentRating.G,
      });
      await mobileAds().initialize();
      return true;
    } catch {
      return false;
    }
  })().then((ready) => {
    if (!ready) {
      initialization = null;
    }
    return ready;
  });
  return initialization;
}

/**
 * True where the law requires a way to change ad consent later (EU/UK etc.).
 * The Settings screen shows its "Ad privacy options" row only then.
 */
export async function isAdPrivacyOptionsRequired(): Promise<boolean> {
  try {
    await initializeAds();
    const info = await AdsConsent.getConsentInfo();
    return String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
  } catch {
    return false;
  }
}

/** Re-opens Google's consent form so the player can change their choice. */
export async function showAdPrivacyOptions(): Promise<void> {
  await AdsConsent.showPrivacyOptionsForm();
}

const EVENT_TYPES: Record<RewardedAdEvent, RewardedAdEventType | AdEventType> = {
  loaded: RewardedAdEventType.LOADED,
  earned: RewardedAdEventType.EARNED_REWARD,
  closed: AdEventType.CLOSED,
  error: AdEventType.ERROR,
};

export const createRewardedAd: RewardedAdFactory = () => {
  const ad = RewardedAd.createForAdRequest(rewardedAdUnitId());
  const handle: RewardedAdHandle = {
    load: () => ad.load(),
    show: () => ad.show(),
    on: (event, listener) =>
      // The listener ignores the payload, so the cast is only about typing.
      ad.addAdEventListener(EVENT_TYPES[event] as never, listener as never),
    destroy: () => ad.destroy(),
  };
  return handle;
};

const INTERSTITIAL_EVENT_TYPES: Partial<Record<RewardedAdEvent, AdEventType>> = {
  loaded: AdEventType.LOADED,
  closed: AdEventType.CLOSED,
  error: AdEventType.ERROR,
};

/**
 * Interstitial ads fit the same controller as rewarded ones: they simply
 * never send an `earned` event, so a shown ad always ends as `'dismissed'`.
 */
export const createInterstitialAd: RewardedAdFactory = () => {
  const ad = InterstitialAd.createForAdRequest(interstitialAdUnitId());
  const handle: RewardedAdHandle = {
    load: () => ad.load(),
    show: () => ad.show(),
    on: (event, listener) => {
      const type = INTERSTITIAL_EVENT_TYPES[event];
      if (type === undefined) {
        return () => {};
      }
      return ad.addAdEventListener(type as never, listener as never);
    },
    destroy: () => ad.destroy(),
  };
  return handle;
};
