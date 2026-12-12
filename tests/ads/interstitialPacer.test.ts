import { createInterstitialPacer } from '../../src/ads/interstitialPacer';

describe('interstitial pacing', () => {
  it('makes an ad due on every third solved level', () => {
    const pacer = createInterstitialPacer(3);
    expect(pacer.isNextSolveDue()).toBe(false);
    expect(pacer.recordSolve()).toBe(false);
    expect(pacer.recordSolve()).toBe(false);
    expect(pacer.isNextSolveDue()).toBe(true);
    expect(pacer.recordSolve()).toBe(true);
    pacer.markShown();
    expect(pacer.recordSolve()).toBe(false);
    expect(pacer.recordSolve()).toBe(false);
    expect(pacer.recordSolve()).toBe(true);
  });

  it('keeps a missed ad due until one is shown', () => {
    const pacer = createInterstitialPacer(3);
    pacer.recordSolve();
    pacer.recordSolve();
    expect(pacer.recordSolve()).toBe(true);
    // Not shown (ad was not loaded): the next level tries again.
    expect(pacer.recordSolve()).toBe(true);
    pacer.markShown();
    expect(pacer.recordSolve()).toBe(false);
  });
});
