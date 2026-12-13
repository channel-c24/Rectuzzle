import { INTERSTITIAL_EVERY_SOLVED_LEVELS, resolveAdUnitId } from '../../src/ads/adConfig';

const REAL = 'ca-app-pub-7770965037882871/1046292541';
const TEST = 'test-unit';
const store = { isDev: false, useProductionAds: true, unlockAllLevels: false };

describe('resolveAdUnitId', () => {
  it('uses the real unit only in a store build', () => {
    expect(resolveAdUnitId(REAL, TEST, store)).toBe(REAL);
  });

  it('keeps test ads in development builds', () => {
    expect(resolveAdUnitId(REAL, TEST, { ...store, isDev: true })).toBe(TEST);
  });

  it('keeps test ads in local Release builds without the store flag', () => {
    expect(resolveAdUnitId(REAL, TEST, { ...store, useProductionAds: false })).toBe(TEST);
  });

  it('keeps test ads in unlock-all builds', () => {
    expect(resolveAdUnitId(REAL, TEST, { ...store, unlockAllLevels: true })).toBe(TEST);
  });

  it('keeps test ads where no real unit exists yet (Android)', () => {
    expect(resolveAdUnitId(null, TEST, store)).toBe(TEST);
  });
});

describe('interstitial pacing', () => {
  it('shows a Classic interstitial after every five solved levels', () => {
    expect(INTERSTITIAL_EVERY_SOLVED_LEVELS).toBe(5);
  });
});
