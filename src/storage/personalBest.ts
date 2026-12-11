import type { KeyValueStorage } from './keyValue';

export const PERSONAL_BEST_KEY = 'rectpuzzle.endless.personalBest.v1';
export const PERSONAL_BEST_VERSION = 1;

export interface PersonalBest {
  readonly bestScore: number;
}

export interface PersonalBestOutcome {
  readonly personalBest: PersonalBest;
  readonly isNewBest: boolean;
}

const EMPTY_PERSONAL_BEST: PersonalBest = { bestScore: 0 };

function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0;
}

export function parsePersonalBest(raw: string | null): PersonalBest {
  if (raw === null) {
    return EMPTY_PERSONAL_BEST;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_PERSONAL_BEST;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return EMPTY_PERSONAL_BEST;
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== PERSONAL_BEST_VERSION || !isValidScore(record.bestScore)) {
    return EMPTY_PERSONAL_BEST;
  }

  return { bestScore: record.bestScore };
}

export function serializePersonalBest(personalBest: PersonalBest): string {
  if (!isValidScore(personalBest.bestScore)) {
    throw new TypeError('Personal best score must be a finite, non-negative integer.');
  }
  return JSON.stringify({
    version: PERSONAL_BEST_VERSION,
    bestScore: personalBest.bestScore,
  });
}

export function mergePersonalBest(current: PersonalBest, runScore: number): PersonalBest {
  const currentScore = isValidScore(current.bestScore) ? current.bestScore : 0;
  if (!isValidScore(runScore) || runScore <= currentScore) {
    return currentScore === current.bestScore ? current : { bestScore: currentScore };
  }
  return { bestScore: runScore };
}

export async function loadPersonalBest(storage: KeyValueStorage): Promise<PersonalBest> {
  const raw = await storage.getItem(PERSONAL_BEST_KEY);
  return parsePersonalBest(raw);
}

export async function savePersonalBest(
  storage: KeyValueStorage,
  personalBest: PersonalBest,
): Promise<void> {
  const serialized = serializePersonalBest(personalBest);
  await storage.setItem(PERSONAL_BEST_KEY, serialized);
}

/**
 * Deletes the stored personal best so the next load returns the initial value.
 * Only this domain key is touched.
 */
export async function clearPersonalBest(storage: KeyValueStorage): Promise<void> {
  await storage.removeItem(PERSONAL_BEST_KEY);
}

// Key-value storage has no cross-process transaction: a read-merge-write can
// lose an update if another writer changes the record between the read and write.
export async function recordPersonalBest(
  storage: KeyValueStorage,
  runScore: number,
): Promise<PersonalBest> {
  const current = await loadPersonalBest(storage);
  const merged = mergePersonalBest(current, runScore);
  if (merged.bestScore === current.bestScore) {
    return current;
  }
  await savePersonalBest(storage, merged);
  return merged;
}

export async function recordPersonalBestOutcome(
  storage: KeyValueStorage,
  runScore: number,
): Promise<PersonalBestOutcome> {
  const current = await loadPersonalBest(storage);
  const merged = mergePersonalBest(current, runScore);
  if (merged.bestScore <= current.bestScore) {
    return { personalBest: current, isNewBest: false };
  }
  await savePersonalBest(storage, merged);
  return { personalBest: merged, isNewBest: true };
}
