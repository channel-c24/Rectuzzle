jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import * as React from "react";
import { act } from "react";

import {
  createInterstitialPacer,
  type InterstitialPacer,
  type RewardedAdController,
  type RewardedOutcome,
} from "../../src/ads";
import type { Puzzle } from "../../src/domain/types";
import type { ReviewPrompter } from "../../src/review/reviewPrompt";
import { GameScreen, REVIEW_PROMPT_DELAY_MS } from "../../src/ui/GameScreen";
import {
  findByTestID,
  findNode,
  renderTree,
  styleOf,
  type MountedTree,
} from "../support/testRenderer";

/** A 2x2 board solved by one rectangle covering it. */
const TINY: Puzzle = {
  version: 1,
  id: "tiny",
  width: 2,
  height: 2,
  clues: [{ row: 0, col: 0, value: 4 }],
  solution: [{ row: 0, col: 0, width: 2, height: 2 }],
};

class FakeInterstitial implements RewardedAdController {
  preloads = 0;
  shows = 0;
  ready = true;
  private resolveShow: ((outcome: RewardedOutcome) => void) | null = null;
  preload() {
    this.preloads += 1;
  }
  isReady() {
    return this.ready;
  }
  show() {
    this.shows += 1;
    return new Promise<RewardedOutcome>((resolve) => {
      this.resolveShow = resolve;
    });
  }
  close() {
    this.resolveShow?.("dismissed");
    this.resolveShow = null;
  }
}

async function flush(turns = 12) {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

function touchHistory(
  x: number,
  y: number,
  startX: number,
  startY: number,
  t: number,
) {
  return {
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: t,
    touchBank: [
      {
        touchActive: true,
        startPageX: startX,
        startPageY: startY,
        startTimeStamp: 1,
        currentPageX: x,
        currentPageY: y,
        currentTimeStamp: t,
        previousPageX: startX,
        previousPageY: startY,
        previousTimeStamp: t - 1,
      },
    ],
  };
}

async function solveTiny(mounted: MountedTree) {
  const width = styleOf(findByTestID(mounted.container, "board-root"))
    .width as number;
  const cell = (width - 4) / TINY.width;
  const surface = findByTestID(mounted.container, "board-surface");
  type Handler = (event: unknown) => void;
  const props = surface.props as Record<string, Handler>;
  const sx = cell * 0.5;
  const sy = cell * 0.5;
  const ex = cell * 1.5;
  const ey = cell * 1.5;
  await act(async () => {
    props.onResponderGrant({
      nativeEvent: { locationX: sx, locationY: sy },
      touchHistory: touchHistory(sx, sy, sx, sy, 1),
    });
    props.onResponderMove({
      nativeEvent: {},
      touchHistory: touchHistory(ex, ey, sx, sy, 2),
    });
    props.onResponderRelease({
      nativeEvent: {},
      touchHistory: touchHistory(ex, ey, sx, sy, 2),
    });
  });
  await flush();
}

function modalVisible(mounted: MountedTree): boolean {
  return (
    findNode(
      mounted.container,
      (node) => node.props.testID === "completion-modal-card",
    ) !== null
  );
}

function fakePrompter(answer: boolean) {
  const solves: { stars: unknown; adShown: boolean }[] = [];
  const prompter: ReviewPrompter = {
    load: async () => undefined,
    recordSolve(solve) {
      solves.push(solve);
      return answer;
    },
  };
  return { prompter, solves };
}

async function playLevel(options: {
  prompter: ReviewPrompter;
  ad?: FakeInterstitial | null;
  pacer?: InterstitialPacer;
  isEndless?: boolean;
}) {
  const requestReview = jest.fn(async () => undefined);
  const mounted = await renderTree(
    React.createElement(GameScreen, {
      puzzle: TINY,
      onExit: jest.fn(),
      onSolved: jest.fn(),
      hasNextLevel: true,
      onNextLevel: jest.fn(),
      isEndless: options.isEndless ?? false,
      rewardedAd: null,
      interstitialAd: options.ad ?? null,
      interstitialPacer: options.pacer ?? createInterstitialPacer(99),
      reviewPrompter: options.prompter,
      requestReview,
    }),
  );
  await solveTiny(mounted);
  return { mounted, requestReview };
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe("rating window after a Classic level", () => {
  it("asks for a rating a moment after the completion card when due", async () => {
    const { prompter, solves } = fakePrompter(true);
    const { mounted, requestReview } = await playLevel({ prompter });
    expect(solves).toEqual([{ stars: 3, adShown: false }]);
    expect(modalVisible(mounted)).toBe(true);
    expect(requestReview).not.toHaveBeenCalled();
    await wait(REVIEW_PROMPT_DELAY_MS + 50);
    expect(requestReview).toHaveBeenCalledTimes(1);
    await mounted.unmount();
  });

  it("does not ask when the prompter says no", async () => {
    const { prompter } = fakePrompter(false);
    const { mounted, requestReview } = await playLevel({ prompter });
    await wait(REVIEW_PROMPT_DELAY_MS + 50);
    expect(requestReview).not.toHaveBeenCalled();
    await mounted.unmount();
  });

  it("tells the prompter when the interstitial is shown for this level", async () => {
    const { prompter, solves } = fakePrompter(false);
    const ad = new FakeInterstitial();
    const { mounted } = await playLevel({
      prompter,
      ad,
      pacer: createInterstitialPacer(1),
    });
    expect(ad.shows).toBe(1);
    expect(solves).toEqual([{ stars: 3, adShown: true }]);
    await act(async () => ad.close());
    await mounted.unmount();
  });

  it("never asks in Endless", async () => {
    const { prompter, solves } = fakePrompter(true);
    const { mounted, requestReview } = await playLevel({
      prompter,
      isEndless: true,
    });
    await wait(REVIEW_PROMPT_DELAY_MS + 50);
    expect(solves).toEqual([]);
    expect(requestReview).not.toHaveBeenCalled();
    await mounted.unmount();
  });

  it("drops a pending ask when the level is left", async () => {
    const { prompter } = fakePrompter(true);
    const { mounted, requestReview } = await playLevel({ prompter });
    await mounted.unmount();
    await wait(REVIEW_PROMPT_DELAY_MS + 50);
    expect(requestReview).not.toHaveBeenCalled();
  });
});
