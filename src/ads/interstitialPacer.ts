/**
 * Counts the Classic levels the player solves on their own and says when an
 * interstitial ad is due. Levels skipped with a rewarded ad do not count: the
 * player has just watched an ad for them.
 *
 * The count lives in memory only, so it starts again at zero each time the
 * app is opened. A due ad that could not be shown (not loaded yet, no
 * network) stays due, so the next solved level tries again.
 */
export interface InterstitialPacer {
  /** Records one solved level and returns true when an ad is due now. */
  recordSolve(): boolean;
  /** True when the next solved level will make an ad due. */
  isNextSolveDue(): boolean;
  /** Starts counting again after an ad was shown. */
  markShown(): void;
}

export function createInterstitialPacer(every: number): InterstitialPacer {
  const threshold = Math.max(1, Math.floor(every));
  let solved = 0;
  return {
    recordSolve() {
      solved += 1;
      return solved >= threshold;
    },
    isNextSolveDue() {
      return solved + 1 >= threshold;
    },
    markShown() {
      solved = 0;
    },
  };
}
