import { endlessPuzzleAt, squareTier } from '../data/endlessLadder';
import { parsePuzzle } from '../data/schema';
import type { Puzzle } from '../domain/types';
import { timeLimitForPuzzle } from '../state/endlessDifficulty';
import { isAwaitingNext, type EndlessRunState } from '../state/endlessRun';
import type { ScoreBreakdown } from '../state/endlessScore';
import type { KeyValueStorage } from './keyValue';

export const SUSPENDED_ENDLESS_RUN_KEY = 'rectpuzzle.endless.suspendedRun.v1';
export const SUSPENDED_ENDLESS_RUN_VERSION = 1;

export type SuspendedEndlessRunLoad =
  | { readonly status: 'missing' }
  | { readonly status: 'loaded'; readonly run: EndlessRunState }
  | { readonly status: 'invalid'; readonly raw: string }
  | { readonly status: 'error' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return isNonNegativeInteger(value) && value > 0;
}

function isSeed(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffffff
  );
}

function parseScoreBreakdown(value: unknown): ScoreBreakdown | null {
  if (!isRecord(value)) {
    return null;
  }

  const { basePoints, speedBonus, removalCount, removalPenalty, total } = value;
  if (
    !isNonNegativeInteger(basePoints) ||
    !isNonNegativeInteger(speedBonus) ||
    !isNonNegativeInteger(removalCount) ||
    !isNonNegativeInteger(removalPenalty) ||
    !isNonNegativeInteger(total)
  ) {
    return null;
  }

  return { basePoints, speedBonus, removalCount, removalPenalty, total };
}

/**
 * Only a scored puzzle paused behind the completion popup may be persisted.
 * Active, unpaused, and finished runs are never suspendable.
 */
export function isSuspendedRunCandidate(run: EndlessRunState): boolean {
  return (
    isAwaitingNext(run) &&
    run.phase === 'playing' &&
    run.pausedAtMs !== null &&
    run.lastScore !== null
  );
}

/**
 * Parses a persisted suspended run, returning `null` for anything that is not a
 * safe, awaiting-next snapshot. Validation is intentionally strict so a stale
 * or tampered record can never replace a real run.
 */
export function parseSuspendedEndlessRun(raw: string | null): EndlessRunState | null {
  if (raw === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(parsed) || parsed.version !== SUSPENDED_ENDLESS_RUN_VERSION) {
    return null;
  }

  const run = parsed.run;
  if (!isRecord(run)) {
    return null;
  }

  const { seed, ordinal, score, currentRemovalCount, completedCount } = run;
  const { timeLimitMs, deadlineMs, pausedAtMs, awardedOrdinal } = run;

  if (
    !isSeed(seed) ||
    !isNonNegativeInteger(ordinal) ||
    !isNonNegativeInteger(score) ||
    !isNonNegativeInteger(currentRemovalCount) ||
    !isPositiveInteger(completedCount) ||
    !isPositiveInteger(timeLimitMs) ||
    !isNonNegativeInteger(deadlineMs) ||
    !isNonNegativeInteger(pausedAtMs) ||
    !isNonNegativeInteger(awardedOrdinal)
  ) {
    return null;
  }

  if (awardedOrdinal !== ordinal || deadlineMs <= pausedAtMs) {
    return null;
  }

  // Records written before rewarded continues existed have no counter.
  const adContinuesUsed = run.adContinuesUsed ?? 0;
  if (!isNonNegativeInteger(adContinuesUsed)) {
    return null;
  }

  const lastScore = parseScoreBreakdown(run.lastScore);
  if (lastScore === null) {
    return null;
  }

  let puzzle: Puzzle;
  try {
    puzzle = parsePuzzle(run.puzzle);
  } catch {
    return null;
  }

  let expectedPuzzleId: string | null = null;
  try {
    expectedPuzzleId = endlessPuzzleAt(ordinal, seed).id;
  } catch {
    expectedPuzzleId = null;
  }
  if (expectedPuzzleId === null || expectedPuzzleId !== puzzle.id) {
    return null;
  }

  const expectedTimeLimit = (() => {
    try {
      return timeLimitForPuzzle(squareTier(puzzle), puzzle.clues.length);
    } catch {
      return null;
    }
  })();
  if (expectedTimeLimit === null || timeLimitMs !== expectedTimeLimit) {
    return null;
  }

  return {
    seed,
    ordinal,
    puzzle,
    timeLimitMs,
    deadlineMs,
    score,
    currentRemovalCount,
    completedCount,
    lastScore,
    phase: 'playing',
    endReason: null,
    pausedAtMs,
    awardedOrdinal,
    adContinuesUsed,
  };
}

export function serializeSuspendedEndlessRun(run: EndlessRunState): string {
  if (!isSuspendedRunCandidate(run) || run.lastScore === null || run.pausedAtMs === null) {
    throw new TypeError('Only an awaiting-next Endless run can be suspended.');
  }

  return JSON.stringify({
    version: SUSPENDED_ENDLESS_RUN_VERSION,
    run: {
      seed: run.seed,
      ordinal: run.ordinal,
      score: run.score,
      currentRemovalCount: run.currentRemovalCount,
      completedCount: run.completedCount,
      timeLimitMs: run.timeLimitMs,
      deadlineMs: run.deadlineMs,
      pausedAtMs: run.pausedAtMs,
      awardedOrdinal: run.awardedOrdinal,
      adContinuesUsed: run.adContinuesUsed,
      lastScore: run.lastScore,
      puzzle: run.puzzle,
    },
  });
}

export async function loadSuspendedEndlessRun(
  storage: KeyValueStorage,
): Promise<SuspendedEndlessRunLoad> {
  let raw: string | null;
  try {
    raw = await storage.getItem(SUSPENDED_ENDLESS_RUN_KEY);
  } catch {
    return { status: 'error' };
  }

  if (raw === null) {
    return { status: 'missing' };
  }

  const run = parseSuspendedEndlessRun(raw);
  if (run === null) {
    return { status: 'invalid', raw };
  }

  return { status: 'loaded', run };
}

export async function saveSuspendedEndlessRun(
  storage: KeyValueStorage,
  run: EndlessRunState,
): Promise<void> {
  const serialized = serializeSuspendedEndlessRun(run);
  await storage.setItem(SUSPENDED_ENDLESS_RUN_KEY, serialized);
}

export async function clearSuspendedEndlessRun(storage: KeyValueStorage): Promise<void> {
  await storage.removeItem(SUSPENDED_ENDLESS_RUN_KEY);
}
