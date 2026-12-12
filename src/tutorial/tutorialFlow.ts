import { rectArea, rectsEqual } from '../domain/geometry';
import type { Rect } from '../domain/types';
import type { TranslationFunction } from '../i18n';
import type { ClassicTutorialEligibility, SettingsLoadStatus } from '../settings/useSettings';
import type { PlacedRect } from '../state/gameReducer';
import { TUTORIAL_PUZZLE } from './tutorialPuzzle';

export const TUTORIAL_STAGE_COUNT = TUTORIAL_PUZZLE.solution.length;

export type TutorialStep = 1 | 2 | 3 | 4 | 5;

export type ClassicEntryDecision = 'tutorial' | 'levels' | 'wait';

export interface TutorialStage {
  readonly number: TutorialStep;
  readonly total: number;
  readonly instruction: string;
  readonly hintRect: Rect | null;
}

function boundedPlacedCount(placedCount: number): number {
  if (!Number.isFinite(placedCount)) {
    return 0;
  }
  return Math.min(TUTORIAL_STAGE_COUNT, Math.max(0, Math.floor(placedCount)));
}

/**
 * Step 1-5 from the number of accepted placements. A completed board remains
 * on step 5; completion is represented separately by the reducer's `won` flag.
 */
export function tutorialStepNumber(placedCount: number): TutorialStep {
  const count = boundedPlacedCount(placedCount);
  return Math.min(TUTORIAL_STAGE_COUNT, count + 1) as TutorialStep;
}

function shapeLabel(rect: Rect, t: TranslationFunction): string {
  if (rect.width === rect.height) {
    return t('tutorial.shape.square', { width: rect.width, height: rect.height });
  }
  if (rect.height === 1) {
    return t('tutorial.shape.row', { width: rect.width });
  }
  if (rect.width === 1) {
    return t('tutorial.shape.strip', { height: rect.height });
  }
  return t('tutorial.shape.rectangle', { width: rect.width, height: rect.height });
}

function instructionForStep(
  step: TutorialStep,
  next: Rect | null,
  t: TranslationFunction,
): string {
  if (next === null) {
    return t('tutorial.instruction.done');
  }

  const area = rectArea(next);
  const shape = shapeLabel(next, t);

  switch (step) {
    case 1:
      return t('tutorial.instruction.1', { shape, area });
    case 2:
      return t('tutorial.instruction.2', { shape });
    case 3:
      return t('tutorial.instruction.3', { area, shape });
    case 4:
      return t('tutorial.instruction.4', { area });
    case 5:
      return t('tutorial.instruction.5', { area });
  }
}

/**
 * The first solution rectangle that has not been placed yet. Tutorial
 * placements are normally solution rectangles, so this is also the next
 * intended placement. The visible hint can be hidden independently by
 * `tutorialStage`.
 */
export function tutorialHintRect(placed: readonly PlacedRect[]): Rect | null {
  const target = TUTORIAL_PUZZLE.solution.find(
    (solutionRect) => !placed.some((entry) => rectsEqual(entry.rect, solutionRect)),
  );
  return target ?? null;
}

export function tutorialStage(
  placed: readonly PlacedRect[],
  t: TranslationFunction,
): TutorialStage {
  const step = tutorialStepNumber(placed.length);
  const next = tutorialHintRect(placed);
  return {
    number: step,
    total: TUTORIAL_STAGE_COUNT,
    instruction: instructionForStep(step, next, t),
    // Keep the outline for the first two placements only. The remaining
    // stages rely on the clue value and the instruction text.
    hintRect: step <= 2 ? next : null,
  };
}

/**
 * Resolves the Classic card press. An unresolved settings read must wait
 * rather than risk showing the tutorial to an existing player.
 */
export function resolveClassicEntry(
  eligibility: ClassicTutorialEligibility,
): ClassicEntryDecision {
  if (eligibility === 'eligible') {
    return 'tutorial';
  }
  if (eligibility === 'ineligible') {
    return 'levels';
  }
  return 'wait';
}

/**
 * Resolves the loading gate once settings hydration settles. Only a successful
 * eligible read starts the tutorial; an unavailable settings read safely falls
 * back to Level Select.
 */
export function resolvePendingClassicEntry(
  eligibility: ClassicTutorialEligibility,
  loadStatus: SettingsLoadStatus,
): ClassicEntryDecision {
  if (eligibility === 'eligible') {
    return 'tutorial';
  }
  if (eligibility === 'ineligible') {
    return 'levels';
  }
  return loadStatus === 'loading' ? 'wait' : 'levels';
}

export type EndlessEntryDecision = 'tutorial' | 'endless';

/**
 * Resolves the Endless card press. The tutorial is shared with Classic, so a
 * player who already finished or skipped it there goes straight to Endless.
 * Anything short of a confirmed first run also goes straight to Endless.
 */
export function resolveEndlessEntry(
  eligibility: ClassicTutorialEligibility,
): EndlessEntryDecision {
  return eligibility === 'eligible' ? 'tutorial' : 'endless';
}
