import type { KeyValueStorage } from "../storage/keyValue";
import { createSerialTaskQueue } from "../storage/serialTaskQueue";
import {
  EMPTY_REVIEW_RECORD,
  shouldAskForReview,
  type ReviewPromptRecord,
  type SolveContext,
} from "./reviewPolicy";

export const REVIEW_PROMPT_KEY = "rectpuzzle.review.prompt.v1";
const REVIEW_PROMPT_VERSION = 1;

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export function parseReviewRecord(raw: string | null): ReviewPromptRecord {
  if (raw === null) {
    return EMPTY_REVIEW_RECORD;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const lastAskedAt = record.lastAskedAt;
      if (
        record.version === REVIEW_PROMPT_VERSION &&
        isCount(record.solves) &&
        isCount(record.asks) &&
        (lastAskedAt === null || isCount(lastAskedAt))
      ) {
        return { solves: record.solves, asks: record.asks, lastAskedAt };
      }
    }
  } catch {
    // Unreadable data starts again from an empty record.
  }
  return EMPTY_REVIEW_RECORD;
}

export function serializeReviewRecord(record: ReviewPromptRecord): string {
  return JSON.stringify({ version: REVIEW_PROMPT_VERSION, ...record });
}

/**
 * Remembers solved levels and past rating asks across app launches and says
 * when to ask for a rating. Solves recorded before the saved record has been
 * read are added on top of it, but never trigger an ask themselves.
 */
export interface ReviewPrompter {
  load(): Promise<void>;
  /** Records one self-solved Classic level. Returns true when to ask now. */
  recordSolve(solve: Omit<SolveContext, "now">): boolean;
}

export function createReviewPrompter(
  storage: KeyValueStorage,
  now: () => number = Date.now,
): ReviewPrompter {
  const queue = createSerialTaskQueue();
  let record = EMPTY_REVIEW_RECORD;
  let loaded = false;
  let loading: Promise<void> | null = null;
  let pendingSolves = 0;

  const persist = () => {
    const snapshot = record;
    void queue
      .run(() =>
        storage.setItem(REVIEW_PROMPT_KEY, serializeReviewRecord(snapshot)),
      )
      .catch(() => undefined);
  };

  return {
    load() {
      if (loading === null) {
        loading = queue
          .run(() => storage.getItem(REVIEW_PROMPT_KEY))
          .then(parseReviewRecord, () => EMPTY_REVIEW_RECORD)
          .then((saved) => {
            record = { ...saved, solves: saved.solves + pendingSolves };
            loaded = true;
            if (pendingSolves > 0) {
              persist();
            }
            pendingSolves = 0;
          });
      }
      return loading;
    },
    recordSolve(solve) {
      if (!loaded) {
        pendingSolves += 1;
        return false;
      }
      record = { ...record, solves: record.solves + 1 };
      const at = now();
      const ask = shouldAskForReview(record, { ...solve, now: at });
      if (ask) {
        record = { ...record, asks: record.asks + 1, lastAskedAt: at };
      }
      persist();
      return ask;
    },
  };
}

const prompters = new WeakMap<KeyValueStorage, ReviewPrompter>();

/** One shared prompter per storage, loaded on first use. */
export function reviewPrompterFor(storage: KeyValueStorage): ReviewPrompter {
  let prompter = prompters.get(storage);
  if (prompter === undefined) {
    prompter = createReviewPrompter(storage);
    prompters.set(storage, prompter);
    void prompter.load();
  }
  return prompter;
}
