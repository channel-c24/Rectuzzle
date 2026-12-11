export const MIN_TIME_LIMIT_MS = 15_000;
export const MAX_TIME_LIMIT_MS = 240_000;

// Provisional starting values, centralized for later gameplay tuning. These are
// not playtested yet.
const BASE_MS_BY_SIZE: Readonly<Record<number, number>> = {
  4: 15_000,
  5: 20_000,
  6: 28_000,
  7: 35_000,
  8: 45_000,
  9: 55_000,
  10: 65_000,
  11: 75_000,
  12: 85_000,
};

const PER_RECT_MS_BY_SIZE: Readonly<Record<number, number>> = {
  4: 2_000,
  5: 2_200,
  6: 2_400,
  7: 2_000,
  8: 2_000,
  9: 2_000,
  10: 2_000,
  11: 2_000,
  12: 2_000,
};

export function clampTimeLimitMs(value: number): number {
  if (!Number.isFinite(value)) {
    return MIN_TIME_LIMIT_MS;
  }
  return Math.min(MAX_TIME_LIMIT_MS, Math.max(MIN_TIME_LIMIT_MS, value));
}

export function isSupportedBoardSize(size: number): boolean {
  return Number.isInteger(size) && Object.prototype.hasOwnProperty.call(BASE_MS_BY_SIZE, size);
}

export function timeLimitForPuzzle(size: number, rectCount: number): number | null {
  if (!isSupportedBoardSize(size)) {
    return null;
  }
  if (!Number.isFinite(rectCount) || !Number.isInteger(rectCount) || rectCount <= 0) {
    return null;
  }

  const baseMs = BASE_MS_BY_SIZE[size]!;
  const perRectMs = PER_RECT_MS_BY_SIZE[size]!;
  return clampTimeLimitMs(baseMs + perRectMs * rectCount);
}
