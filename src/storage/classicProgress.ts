import type { StarRating } from '../state/starRating';
import type { KeyValueStorage } from './keyValue';

export const CLASSIC_PROGRESS_KEY = 'rectpuzzle.classic.progress.v1';
export const CLASSIC_PROGRESS_VERSION = 1;
export const CLASSIC_PROGRESS_BACKUP_KEY = 'rectpuzzle.classic.progress.v1.corrupt';

export interface ClassicProgressRecord {
  readonly version: 1;
  readonly unlockedPuzzleIds: readonly string[];
  readonly completedPuzzleIds: readonly string[];
  readonly bestStarsByPuzzleId: Readonly<Record<string, StarRating>>;
}

export type ClassicProgressLoad =
  | { readonly status: 'missing' }
  | { readonly status: 'loaded'; readonly record: ClassicProgressRecord }
  | { readonly status: 'invalid'; readonly raw: string }
  | { readonly status: 'error' };

function isStarRating(value: unknown): value is StarRating {
  return value === 1 || value === 2 || value === 3;
}

function parseIdList(value: unknown): readonly string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length === 0) {
      return null;
    }
    if (!seen.has(entry)) {
      seen.add(entry);
      ids.push(entry);
    }
  }
  return ids;
}

function parseStarRecord(value: unknown): Readonly<Record<string, StarRating>> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const stars: Record<string, StarRating> = {};
  for (const puzzleId of Object.keys(record).sort()) {
    const rating = record[puzzleId];
    if (puzzleId.length === 0 || !isStarRating(rating)) {
      continue;
    }
    stars[puzzleId] = rating;
  }
  return stars;
}

/**
 * Parses a persisted Classic progress record.
 *
 * Returns `null` for structurally unusable data so callers can back it up and
 * avoid overwriting it. Duplicate IDs are deduped; individual invalid star
 * entries are dropped because the rest of the record remains unambiguous.
 */
export function parseClassicProgress(raw: string | null): ClassicProgressRecord | null {
  if (raw === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== CLASSIC_PROGRESS_VERSION) {
    return null;
  }

  const unlockedPuzzleIds = parseIdList(record.unlockedPuzzleIds);
  const completedPuzzleIds = parseIdList(record.completedPuzzleIds);
  const bestStarsByPuzzleId = parseStarRecord(record.bestStarsByPuzzleId);

  if (
    unlockedPuzzleIds === null ||
    completedPuzzleIds === null ||
    bestStarsByPuzzleId === null
  ) {
    return null;
  }

  return {
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds,
    completedPuzzleIds,
    bestStarsByPuzzleId,
  };
}

export function serializeClassicProgress(record: ClassicProgressRecord): string {
  if (record.version !== CLASSIC_PROGRESS_VERSION) {
    throw new TypeError('Unsupported Classic progress version.');
  }

  const bestStarsByPuzzleId: Record<string, StarRating> = {};
  for (const puzzleId of Object.keys(record.bestStarsByPuzzleId).sort()) {
    const rating = record.bestStarsByPuzzleId[puzzleId];
    if (!isStarRating(rating)) {
      throw new TypeError('Classic progress stars must be 1, 2, or 3.');
    }
    bestStarsByPuzzleId[puzzleId] = rating;
  }

  return JSON.stringify({
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: [...record.unlockedPuzzleIds],
    completedPuzzleIds: [...record.completedPuzzleIds],
    bestStarsByPuzzleId,
  });
}

export async function loadClassicProgress(
  storage: KeyValueStorage,
): Promise<ClassicProgressLoad> {
  let raw: string | null;
  try {
    raw = await storage.getItem(CLASSIC_PROGRESS_KEY);
  } catch {
    return { status: 'error' };
  }

  if (raw === null) {
    return { status: 'missing' };
  }

  const record = parseClassicProgress(raw);
  return record === null ? { status: 'invalid', raw } : { status: 'loaded', record };
}

export async function saveClassicProgress(
  storage: KeyValueStorage,
  record: ClassicProgressRecord,
): Promise<void> {
  const serialized = serializeClassicProgress(record);
  await storage.setItem(CLASSIC_PROGRESS_KEY, serialized);
}

/**
 * Copies an unusable record to the backup key. Resolves only after the write
 * succeeds and never touches the original main record.
 */
export async function backupInvalidClassicProgress(
  storage: KeyValueStorage,
  raw: string,
): Promise<void> {
  await storage.setItem(CLASSIC_PROGRESS_BACKUP_KEY, raw);
}
