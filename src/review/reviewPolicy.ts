import type { StarRating } from "../state/starRating";

/**
 * When the app asks for an App Store / Google Play rating.
 *
 * The system rating window (StoreKit on iOS, In-App Review on Android) is
 * only asked for in Classic, right after a level the player solved on their
 * own, so it comes at a happy moment:
 *   - not before the player has solved REVIEW_FIRST_ASK_AFTER_SOLVES levels,
 *   - only on a three-star solve,
 *   - never on a level where the between-levels interstitial was shown,
 *   - at most REVIEW_MAX_ASKS times, at least REVIEW_MIN_DAYS_BETWEEN_ASKS apart.
 * Apple and Google also cap how often the window really appears, and may
 * decide not to show it at all.
 */
export const REVIEW_FIRST_ASK_AFTER_SOLVES = 8;
export const REVIEW_MIN_DAYS_BETWEEN_ASKS = 120;
export const REVIEW_MAX_ASKS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReviewPromptRecord {
  /** Classic levels the player solved on their own (skips not counted). */
  readonly solves: number;
  /** How many times the rating window was asked for. */
  readonly asks: number;
  /** Time of the last ask in ms since epoch, or null if never asked. */
  readonly lastAskedAt: number | null;
}

export const EMPTY_REVIEW_RECORD: ReviewPromptRecord = {
  solves: 0,
  asks: 0,
  lastAskedAt: null,
};

export interface SolveContext {
  readonly stars: StarRating | null;
  /** True when the interstitial ad is shown for this solve. */
  readonly adShown: boolean;
  readonly now: number;
}

/** Whether to ask for a rating after a solve, given the record that already counts it. */
export function shouldAskForReview(
  record: ReviewPromptRecord,
  solve: SolveContext,
): boolean {
  if (solve.adShown || solve.stars !== 3) {
    return false;
  }
  if (
    record.solves < REVIEW_FIRST_ASK_AFTER_SOLVES ||
    record.asks >= REVIEW_MAX_ASKS
  ) {
    return false;
  }
  if (record.lastAskedAt === null) {
    return true;
  }
  return (
    solve.now - record.lastAskedAt >= REVIEW_MIN_DAYS_BETWEEN_ASKS * DAY_MS
  );
}
