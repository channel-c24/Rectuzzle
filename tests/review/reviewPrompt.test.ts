import {
  EMPTY_REVIEW_RECORD,
  REVIEW_FIRST_ASK_AFTER_SOLVES,
  REVIEW_MAX_ASKS,
  REVIEW_MIN_DAYS_BETWEEN_ASKS,
  shouldAskForReview,
} from "../../src/review/reviewPolicy";
import {
  REVIEW_PROMPT_KEY,
  createReviewPrompter,
  parseReviewRecord,
  serializeReviewRecord,
} from "../../src/review/reviewPrompt";
import type { KeyValueStorage } from "../../src/storage/keyValue";

const DAY = 24 * 60 * 60 * 1000;

function memoryStorage(
  initial: Record<string, string> = {},
): KeyValueStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: async (key) => data[key] ?? null,
    setItem: async (key, value) => {
      data[key] = value;
    },
    removeItem: async (key) => {
      delete data[key];
    },
  };
}

async function settle() {
  for (let i = 0; i < 100; i += 1) {
    await Promise.resolve();
  }
}

describe("shouldAskForReview", () => {
  const ready = {
    ...EMPTY_REVIEW_RECORD,
    solves: REVIEW_FIRST_ASK_AFTER_SOLVES,
  };
  const happy = { stars: 3 as const, adShown: false, now: 1000 * DAY };

  it("waits for enough solved levels", () => {
    expect(
      shouldAskForReview(
        { ...ready, solves: REVIEW_FIRST_ASK_AFTER_SOLVES - 1 },
        happy,
      ),
    ).toBe(false);
    expect(shouldAskForReview(ready, happy)).toBe(true);
  });

  it("asks only on a three-star solve without an ad", () => {
    expect(shouldAskForReview(ready, { ...happy, stars: 2 })).toBe(false);
    expect(shouldAskForReview(ready, { ...happy, stars: null })).toBe(false);
    expect(shouldAskForReview(ready, { ...happy, adShown: true })).toBe(false);
  });

  it("spaces asks apart and stops after the maximum", () => {
    const asked = { ...ready, asks: 1, lastAskedAt: happy.now };
    expect(
      shouldAskForReview(asked, { ...happy, now: happy.now + 10 * DAY }),
    ).toBe(false);
    expect(
      shouldAskForReview(asked, {
        ...happy,
        now: happy.now + REVIEW_MIN_DAYS_BETWEEN_ASKS * DAY,
      }),
    ).toBe(true);
    expect(
      shouldAskForReview(
        { ...asked, asks: REVIEW_MAX_ASKS },
        { ...happy, now: happy.now + 1000 * DAY },
      ),
    ).toBe(false);
  });
});

describe("review record storage", () => {
  it("round-trips and rejects bad data", () => {
    const record = { solves: 9, asks: 1, lastAskedAt: 123 };
    expect(parseReviewRecord(serializeReviewRecord(record))).toEqual(record);
    expect(parseReviewRecord("nope")).toEqual(EMPTY_REVIEW_RECORD);
    expect(
      parseReviewRecord(JSON.stringify({ version: 1, solves: -1, asks: 0 })),
    ).toEqual(EMPTY_REVIEW_RECORD);
    expect(parseReviewRecord(null)).toEqual(EMPTY_REVIEW_RECORD);
  });
});

describe("createReviewPrompter", () => {
  it("asks once on the first three-star solve after enough levels, then waits", async () => {
    const storage = memoryStorage();
    let now = 5000 * DAY;
    const prompter = createReviewPrompter(storage, () => now);
    await prompter.load();

    const results: boolean[] = [];
    for (let i = 1; i < REVIEW_FIRST_ASK_AFTER_SOLVES; i += 1) {
      results.push(prompter.recordSolve({ stars: 3, adShown: false }));
    }
    expect(results.every((asked) => !asked)).toBe(true);
    expect(prompter.recordSolve({ stars: 2, adShown: false })).toBe(false);
    expect(prompter.recordSolve({ stars: 3, adShown: true })).toBe(false);
    expect(prompter.recordSolve({ stars: 3, adShown: false })).toBe(true);
    expect(prompter.recordSolve({ stars: 3, adShown: false })).toBe(false);

    now += REVIEW_MIN_DAYS_BETWEEN_ASKS * DAY;
    expect(prompter.recordSolve({ stars: 3, adShown: false })).toBe(true);
  });

  it("keeps counts across app launches", async () => {
    const storage = memoryStorage();
    const first = createReviewPrompter(storage, () => 0);
    await first.load();
    for (let i = 0; i < REVIEW_FIRST_ASK_AFTER_SOLVES - 1; i += 1) {
      first.recordSolve({ stars: 1, adShown: false });
    }
    await settle();
    expect(JSON.parse(storage.data[REVIEW_PROMPT_KEY]).solves).toBe(
      REVIEW_FIRST_ASK_AFTER_SOLVES - 1,
    );

    const second = createReviewPrompter(storage, () => 0);
    expect(second.recordSolve({ stars: 3, adShown: false })).toBe(false);
    await second.load();
    expect(JSON.parse(storage.data[REVIEW_PROMPT_KEY]).solves).toBe(
      REVIEW_FIRST_ASK_AFTER_SOLVES,
    );
    expect(second.recordSolve({ stars: 3, adShown: false })).toBe(true);
  });
});
