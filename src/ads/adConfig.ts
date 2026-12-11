/**
 * AdMob identifiers.
 *
 * Until the AdMob account exists, every build uses Google's public test ad
 * units, which always serve a "Test Ad" and never pay out. When the account
 * is ready, put the real rewarded ad unit IDs here and the real AdMob app IDs
 * in app.json (`react-native-google-mobile-ads` plugin). Development builds
 * keep using test ads either way, as AdMob requires.
 */
export const PRODUCTION_REWARDED_AD_UNIT_IDS: {
  readonly ios: string | null;
  readonly android: string | null;
} = {
  ios: null,
  android: null,
};

/** Endless runs can be continued with a rewarded ad at most this many times. */
export const MAX_AD_CONTINUES_PER_RUN = 3;
