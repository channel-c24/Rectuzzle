import type { KeyValueStorage } from './keyValue';
import { createSerialTaskQueue, type SerialTaskQueue } from './serialTaskQueue';

export const CLASSIC_BEST_TIMES_KEY = 'rectpuzzle.classic.bestTimes.v1';
export const CLASSIC_BEST_TIMES_VERSION = 1;

/** Fastest self-solved time for each Classic level, in whole milliseconds. */
export type ClassicBestTimes = Readonly<Record<string, number>>;

const EMPTY: ClassicBestTimes = {};

function isValidTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * Reads the saved best times. Anything unreadable counts as "no times yet":
 * this is a statistic, never progress, so a bad record must not block play.
 * Single bad entries are dropped and the rest are kept.
 */
export function parseClassicBestTimes(raw: string | null): ClassicBestTimes {
  if (raw === null) {
    return EMPTY;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return EMPTY;
  }
  const record = parsed as Record<string, unknown>;
  const times = record.bestMsByPuzzleId;
  if (
    record.version !== CLASSIC_BEST_TIMES_VERSION ||
    typeof times !== 'object' ||
    times === null ||
    Array.isArray(times)
  ) {
    return EMPTY;
  }
  const result: Record<string, number> = {};
  for (const [puzzleId, ms] of Object.entries(times as Record<string, unknown>)) {
    if (puzzleId.length > 0 && isValidTime(ms)) {
      result[puzzleId] = ms;
    }
  }
  return result;
}

export function serializeClassicBestTimes(times: ClassicBestTimes): string {
  const bestMsByPuzzleId: Record<string, number> = {};
  for (const puzzleId of Object.keys(times).sort()) {
    const ms = times[puzzleId];
    if (!isValidTime(ms)) {
      throw new TypeError('Classic best times must be positive whole milliseconds.');
    }
    bestMsByPuzzleId[puzzleId] = ms;
  }
  return JSON.stringify({ version: CLASSIC_BEST_TIMES_VERSION, bestMsByPuzzleId });
}

/** Keeps the faster of the saved time and the new one. */
export function mergeClassicBestTime(
  times: ClassicBestTimes,
  puzzleId: string,
  solveMs: number,
): ClassicBestTimes {
  const ms = Math.round(solveMs);
  if (puzzleId.length === 0 || !isValidTime(ms)) {
    return times;
  }
  const current = times[puzzleId];
  if (current !== undefined && current <= ms) {
    return times;
  }
  return { ...times, [puzzleId]: ms };
}

export async function loadClassicBestTimes(storage: KeyValueStorage): Promise<ClassicBestTimes> {
  return parseClassicBestTimes(await storage.getItem(CLASSIC_BEST_TIMES_KEY));
}

export async function recordClassicBestTime(
  storage: KeyValueStorage,
  puzzleId: string,
  solveMs: number,
): Promise<ClassicBestTimes> {
  const current = await loadClassicBestTimes(storage);
  const next = mergeClassicBestTime(current, puzzleId, solveMs);
  if (next !== current) {
    await storage.setItem(CLASSIC_BEST_TIMES_KEY, serializeClassicBestTimes(next));
  }
  return next;
}

export async function clearClassicBestTimes(storage: KeyValueStorage): Promise<void> {
  await storage.removeItem(CLASSIC_BEST_TIMES_KEY);
}

// Reads, merges and writes run one after another per storage, so two quick
// solves or a reset in between can never overwrite each other.
const queues = new WeakMap<KeyValueStorage, SerialTaskQueue>();

function queueFor(storage: KeyValueStorage): SerialTaskQueue {
  let queue = queues.get(storage);
  if (queue === undefined) {
    queue = createSerialTaskQueue();
    queues.set(storage, queue);
  }
  return queue;
}

export function enqueueClassicBestTimesLoad(storage: KeyValueStorage): Promise<ClassicBestTimes> {
  return queueFor(storage).run(() => loadClassicBestTimes(storage));
}

export function enqueueClassicBestTimeRecord(
  storage: KeyValueStorage,
  puzzleId: string,
  solveMs: number,
): Promise<ClassicBestTimes> {
  return queueFor(storage).run(() => recordClassicBestTime(storage, puzzleId, solveMs));
}

export function enqueueClassicBestTimesClear(storage: KeyValueStorage): Promise<void> {
  return queueFor(storage).run(() => clearClassicBestTimes(storage));
}
