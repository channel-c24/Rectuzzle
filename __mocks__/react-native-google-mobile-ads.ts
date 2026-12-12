/**
 * Manual Jest mock for `react-native-google-mobile-ads`.
 *
 * The real package needs its native module, which does not exist in Jest.
 * Tests that exercise ads inject their own fake controller into the Endless
 * screen; this mock only keeps imports and app start-up working.
 */
export const TestIds = { REWARDED: 'test-rewarded', INTERSTITIAL: 'test-interstitial' };
export const AdEventType = { LOADED: 'loaded', ERROR: 'error', CLOSED: 'closed' };
export const RewardedAdEventType = {
  LOADED: 'rewarded_loaded',
  EARNED_REWARD: 'rewarded_earned_reward',
};
export const MaxAdContentRating = { G: 'G' };
export const AdsConsent = {
  gatherConsent: jest.fn(async () => ({ canRequestAds: false })),
  getConsentInfo: jest.fn(async () => ({
    canRequestAds: false,
    privacyOptionsRequirementStatus: 'NOT_REQUIRED',
  })),
  showPrivacyOptionsForm: jest.fn(async () => ({ canRequestAds: false })),
};
export const RewardedAd = {
  createForAdRequest: jest.fn(() => ({
    load: jest.fn(),
    show: jest.fn(async () => {}),
    addAdEventListener: jest.fn(() => () => {}),
    destroy: jest.fn(),
  })),
};
export const InterstitialAd = {
  createForAdRequest: jest.fn(() => ({
    load: jest.fn(),
    show: jest.fn(async () => {}),
    addAdEventListener: jest.fn(() => () => {}),
    destroy: jest.fn(),
  })),
};
const instance = {
  initialize: jest.fn(async () => []),
  setRequestConfiguration: jest.fn(async () => {}),
};
export default function mobileAds() {
  return instance;
}
