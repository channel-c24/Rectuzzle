import { createTranslator, DICTIONARIES } from '../../src/i18n';
import { createInitialState, gameReducer } from '../../src/state/gameReducer';
import {
  TUTORIAL_STAGE_COUNT,
  resolveClassicEntry,
  resolvePendingClassicEntry,
  tutorialHintRect,
  tutorialStage,
  tutorialStepNumber,
} from '../../src/tutorial/tutorialFlow';
import { TUTORIAL_PUZZLE } from '../../src/tutorial/tutorialPuzzle';

const t = createTranslator(DICTIONARIES, 'en');

function stageOf(placed: Parameters<typeof tutorialStage>[0]) {
  return tutorialStage(placed, t);
}

const RECT_0 = TUTORIAL_PUZZLE.solution[0]!;
const RECT_1 = TUTORIAL_PUZZLE.solution[1]!;
const RECT_2 = TUTORIAL_PUZZLE.solution[2]!;
const RECT_3 = TUTORIAL_PUZZLE.solution[3]!;
const RECT_4 = TUTORIAL_PUZZLE.solution[4]!;

function place(...rects: readonly (typeof RECT_0)[]) {
  return rects.reduce(
    (state, rect) => gameReducer(state, { type: 'placeRect', rect }),
    createInitialState(TUTORIAL_PUZZLE),
  );
}

describe('tutorial stage progression', () => {
  it('uses exactly five stages', () => {
    expect(TUTORIAL_STAGE_COUNT).toBe(5);
  });

  it('maps accepted placement counts to steps 1 through 5', () => {
    expect(tutorialStepNumber(0)).toBe(1);
    expect(tutorialStepNumber(1)).toBe(2);
    expect(tutorialStepNumber(2)).toBe(3);
    expect(tutorialStepNumber(3)).toBe(4);
    expect(tutorialStepNumber(4)).toBe(5);
    expect(tutorialStepNumber(5)).toBe(5);
    expect(tutorialStepNumber(99)).toBe(5);
    expect(tutorialStepNumber(-4)).toBe(1);
    expect(tutorialStepNumber(Number.NaN)).toBe(1);
  });

  it('advances only for accepted placements', () => {
    const initial = createInitialState(TUTORIAL_PUZZLE);
    expect(stageOf(initial.placed).number).toBe(1);

    const rejected = gameReducer(initial, {
      type: 'placeRect',
      rect: { row: 2, col: 0, width: 2, height: 1 },
    });
    expect(rejected.feedback?.kind).toBe('error');
    expect(stageOf(rejected.placed).number).toBe(1);

    const first = place(RECT_0);
    expect(stageOf(first.placed).number).toBe(2);

    const second = place(RECT_0, RECT_1);
    expect(stageOf(second.placed).number).toBe(3);

    const third = place(RECT_0, RECT_1, RECT_2);
    expect(stageOf(third.placed).number).toBe(4);

    const fourth = place(RECT_0, RECT_1, RECT_2, RECT_3);
    expect(fourth.won).toBe(false);
    expect(stageOf(fourth.placed).number).toBe(5);

    const fifth = place(RECT_0, RECT_1, RECT_2, RECT_3, RECT_4);
    expect(fifth.won).toBe(true);
    expect(stageOf(fifth.placed).number).toBe(5);
  });

  it('regresses when a placed rectangle is removed', () => {
    const placed = place(RECT_0, RECT_1);
    const removed = gameReducer(placed, {
      type: 'tapCell',
      coord: { row: RECT_0.row, col: RECT_0.col },
    });

    expect(stageOf(removed.placed).number).toBe(2);
  });
});

describe('tutorial hint', () => {
  it('points at the first unplaced solution rectangle', () => {
    expect(tutorialHintRect([])).toEqual(RECT_0);
    expect(tutorialHintRect(place(RECT_0).placed)).toEqual(RECT_1);
    expect(tutorialHintRect(place(RECT_0, RECT_1).placed)).toEqual(RECT_2);
    expect(tutorialHintRect(place(RECT_0, RECT_1, RECT_2).placed)).toEqual(RECT_3);
    expect(tutorialHintRect(place(RECT_0, RECT_1, RECT_2, RECT_3).placed)).toEqual(RECT_4);
    expect(tutorialHintRect(place(RECT_0, RECT_1, RECT_2, RECT_3, RECT_4).placed)).toBeNull();
  });

  it('still finds the earliest unplaced rectangle when placements happen out of order', () => {
    expect(tutorialHintRect(place(RECT_1).placed)).toEqual(RECT_0);
    expect(tutorialHintRect(place(RECT_2, RECT_1).placed)).toEqual(RECT_0);
    expect(tutorialHintRect(place(RECT_2, RECT_1, RECT_0).placed)).toEqual(RECT_3);
  });

  it('shows the outline in stages 1 and 2 and hides it from stage 3 onward', () => {
    expect(stageOf([]).hintRect).toEqual(RECT_0);
    expect(stageOf(place(RECT_0).placed).hintRect).toEqual(RECT_1);
    expect(stageOf(place(RECT_0, RECT_1).placed).hintRect).toBeNull();
    expect(stageOf(place(RECT_0, RECT_1, RECT_2).placed).hintRect).toBeNull();
    expect(stageOf(place(RECT_0, RECT_1, RECT_2, RECT_3).placed).hintRect).toBeNull();
    expect(
      stageOf(place(RECT_0, RECT_1, RECT_2, RECT_3, RECT_4).placed).hintRect,
    ).toBeNull();
  });

  it('returns an instruction derived from the next unplaced rectangle', () => {
    expect(stageOf([]).instruction).toContain('1×4');
    expect(stageOf([]).instruction).toContain('area');

    expect(stageOf(place(RECT_0).placed).instruction).toContain('3×1');
    expect(stageOf(place(RECT_0).placed).instruction).toContain('highlighted');

    expect(stageOf(place(RECT_0, RECT_1).placed).instruction).toContain('2×2');
    expect(stageOf(place(RECT_0, RECT_1).placed).instruction).toContain('another clue');

    expect(stageOf(place(RECT_0, RECT_1, RECT_2).placed).instruction).toContain(
      'remaining 3',
    );
    expect(
      stageOf(place(RECT_0, RECT_1, RECT_2, RECT_3).placed).instruction,
    ).toContain('remaining 2');
  });

  it('keeps the instruction consistent when placements happen out of order', () => {
    const afterRow = stageOf(place(RECT_1).placed);
    expect(afterRow.number).toBe(2);
    expect(afterRow.instruction).toContain('1×4');
    expect(afterRow.instruction).not.toContain('3×1');

    const afterSquare = stageOf(place(RECT_2, RECT_0).placed);
    expect(afterSquare.number).toBe(3);
    expect(afterSquare.instruction).toContain('3×1');
    expect(afterSquare.instruction).toContain('another clue');
  });
});

describe('Classic entry resolution', () => {
  it('routes eligible players to the tutorial and returning players to Level Select', () => {
    expect(resolveClassicEntry('eligible')).toBe('tutorial');
    expect(resolveClassicEntry('ineligible')).toBe('levels');
    expect(resolveClassicEntry('unresolved')).toBe('wait');
  });

  it('waits for loading settings but falls back safely when they are unavailable', () => {
    expect(resolvePendingClassicEntry('unresolved', 'loading')).toBe('wait');
    expect(resolvePendingClassicEntry('unresolved', 'unavailable')).toBe('levels');
    expect(resolvePendingClassicEntry('unresolved', 'ready')).toBe('levels');
    expect(resolvePendingClassicEntry('eligible', 'ready')).toBe('tutorial');
    expect(resolvePendingClassicEntry('ineligible', 'ready')).toBe('levels');
  });
});
