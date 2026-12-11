export const POINTS_PER_RECT = 100;
export const SPEED_BONUS_RATIO = 0.5;
export const REMOVAL_PENALTY_POINTS = 100;

export interface ScoreInput {
  readonly rectCount: number;
  readonly remainingMs: number;
  readonly timeLimitMs: number;
  readonly removalCount: number;
}

export interface ScoreBreakdown {
  readonly basePoints: number;
  readonly speedBonus: number;
  readonly removalCount: number;
  readonly removalPenalty: number;
  readonly total: number;
}

const ZERO_BREAKDOWN: ScoreBreakdown = {
  basePoints: 0,
  speedBonus: 0,
  removalCount: 0,
  removalPenalty: 0,
  total: 0,
};

function isPositiveInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && value >= 0;
}

// Deadline enforcement belongs to the endless run reducer: a solve at or after
// the deadline is rejected there and never reaches this function. Invalid or
// non-positive core inputs score zero; the ratio is clamped to [0, 1]. An
// invalid removal count is normalized to zero so a malformed auxiliary value
// cannot erase an otherwise valid score; the run reducer rejects invalid solve
// payloads at its boundary.
export function computeScore(input: ScoreInput): ScoreBreakdown {
  const { rectCount, remainingMs, timeLimitMs, removalCount } = input;

  if (!isPositiveInteger(rectCount)) {
    return ZERO_BREAKDOWN;
  }
  if (!Number.isFinite(timeLimitMs) || timeLimitMs <= 0) {
    return ZERO_BREAKDOWN;
  }
  if (!Number.isFinite(remainingMs)) {
    return ZERO_BREAKDOWN;
  }

  const normalizedRemovalCount = isNonNegativeInteger(removalCount) ? removalCount : 0;
  const ratio = Math.min(1, Math.max(0, remainingMs / timeLimitMs));
  const basePoints = rectCount * POINTS_PER_RECT;
  const speedBonus = Math.floor(basePoints * SPEED_BONUS_RATIO * ratio);
  const earnedPoints = basePoints + speedBonus;
  const nominalRemovalPenalty = normalizedRemovalCount * REMOVAL_PENALTY_POINTS;
  const removalPenalty = Math.min(nominalRemovalPenalty, earnedPoints);

  return {
    basePoints,
    speedBonus,
    removalCount: normalizedRemovalCount,
    removalPenalty,
    total: earnedPoints - removalPenalty,
  };
}
