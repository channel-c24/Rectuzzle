import type { KeyValueStorage } from './keyValue';
import { createSerialTaskQueue } from './serialTaskQueue';

export const HINT_BALANCE_KEY = 'rectpuzzle.hints.balance.v1';
const HINT_BALANCE_VERSION = 1;

/** Hints a player has before ever watching an ad. */
export const STARTING_HINTS = 0;

function isValidCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function parseHintBalance(raw: string | null): number {
  if (raw === null) {
    return STARTING_HINTS;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      if (record.version === HINT_BALANCE_VERSION && isValidCount(record.hints)) {
        return record.hints;
      }
    }
  } catch {
    // Unreadable data falls back to the starting balance.
  }
  return STARTING_HINTS;
}

export function serializeHintBalance(hints: number): string {
  return JSON.stringify({ version: HINT_BALANCE_VERSION, hints });
}

/**
 * The player's saved hint count. It is shared by every level, loads once
 * from storage and writes each change back in order. Screens read it through
 * `subscribe` / `get` so a count earned on one level is still there on the next.
 */
export interface HintWallet {
  get(): number;
  /** True once the saved count has been read from storage. */
  isLoaded(): boolean;
  load(): Promise<number>;
  add(count: number): void;
  /** Uses one hint. Returns false when there is none left. */
  spend(): boolean;
  subscribe(listener: () => void): () => void;
}

export function createHintWallet(storage: KeyValueStorage): HintWallet {
  const queue = createSerialTaskQueue();
  const listeners = new Set<() => void>();
  let hints = STARTING_HINTS;
  let loaded = false;
  let loading: Promise<number> | null = null;
  // Changes made before the saved count arrives are applied on top of it.
  let pendingDelta = 0;

  const notify = () => listeners.forEach((listener) => listener());
  const persist = () => {
    const snapshot = hints;
    void queue
      .run(() => storage.setItem(HINT_BALANCE_KEY, serializeHintBalance(snapshot)))
      .catch(() => undefined);
  };

  const change = (delta: number) => {
    hints = Math.max(0, hints + delta);
    if (loaded) {
      persist();
    } else {
      pendingDelta += delta;
    }
    notify();
  };

  return {
    get: () => hints,
    isLoaded: () => loaded,
    load() {
      if (loading === null) {
        loading = queue
          .run(() => storage.getItem(HINT_BALANCE_KEY))
          .then(parseHintBalance, () => STARTING_HINTS)
          .then((saved) => {
            hints = Math.max(0, saved + pendingDelta);
            loaded = true;
            if (pendingDelta !== 0) {
              persist();
            }
            pendingDelta = 0;
            notify();
            return hints;
          });
      }
      return loading;
    },
    add(count) {
      if (isValidCount(count) && count > 0) {
        change(count);
      }
    },
    spend() {
      if (hints <= 0) {
        return false;
      }
      change(-1);
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
