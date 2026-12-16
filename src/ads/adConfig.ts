/**
 * AdMob identifiers.
 *
 * The real ad units below are used ONLY in store builds. A store build is one
 * made with the EAS "production" profile, which sets
 * `EXPO_PUBLIC_ADS_MODE=production` (see eas.json). Every other build keeps
 * Google's public test ad units, which always serve a "Test Ad" and never pay
 * out, so the developer can tap ads on their own phones without breaking
 * AdMob's rule against clicking your own ads:
 *   - development builds (`__DEV__`),
 *   - Release builds made locally on the developer's Mac (no EAS env),
 *   - any build with the unlock-all switch (`EXPO_PUBLIC_UNLOCK_ALL_LEVELS=1`).
 * A platform whose real ID is still null (Android for now) also uses test ads.
 * The real AdMob app IDs live in app.json (`react-native-google-mobile-ads`).
 */
export const USE_PRODUCTION_ADS = process.env.EXPO_PUBLIC_ADS_MODE === 'production';

export const PRODUCTION_REWARDED_AD_UNIT_IDS: {
  readonly ios: string | null;
  readonly android: string | null;
} = {
  ios: 'ca-app-pub-7770965037882871/1046292541',
  android: null,
};

/**
 * Real interstitial ad unit IDs, used between Classic levels. Same rule as
 * above: test ads until these are filled in.
 */
export const PRODUCTION_INTERSTITIAL_AD_UNIT_IDS: {
  readonly ios: string | null;
  readonly android: string | null;
} = {
  ios: 'ca-app-pub-7770965037882871/7623822531',
  android: null,
};

export interface AdBuildFlags {
  readonly isDev: boolean;
  readonly useProductionAds: boolean;
  readonly unlockAllLevels: boolean;
}

/** Picks the real ad unit only for a store build that has one; else the test unit. */
export function resolveAdUnitId(
  production: string | null,
  testId: string,
  flags: AdBuildFlags,
): string {
  if (production === null || flags.isDev || !flags.useProductionAds || flags.unlockAllLevels) {
    return testId;
  }
  return production;
}

/** A Classic interstitial ad is shown after every this many solved levels. */
export const INTERSTITIAL_EVERY_SOLVED_LEVELS = 5;

/** Endless runs can be continued with a rewarded ad at most this many times. */
export const MAX_AD_CONTINUES_PER_RUN = 3;

/** Hints the player gets for each rewarded ad watched from the Hint button. */
export const HINTS_PER_AD = 3;
