import type { ValidationErrorCode } from '../domain/rules';
import type { TranslationFunction, TranslationKey } from '../i18n';
import type { Feedback } from '../state/gameReducer';

/**
 * User-facing validation codes. Every other code is developer-facing catalog
 * validation and never reaches gameplay feedback.
 */
const VALIDATION_KEYS: Partial<Record<ValidationErrorCode, TranslationKey>> = {
  EMPTY_RECT: 'validation.emptyRect',
  OUT_OF_BOUNDS: 'validation.outOfBounds',
  NO_CLUE: 'validation.noClue',
  MULTIPLE_CLUES: 'validation.multipleClues',
  AREA_MISMATCH: 'validation.areaMismatch',
  OVERLAP: 'validation.overlap',
};

/**
 * Translates reducer feedback at render time.
 *
 * The reducer stores typed descriptors (translation keys or validation codes),
 * never localized display strings, so a language switch re-renders existing
 * feedback in the new language. Unknown validation codes fall back to a generic
 * placement message instead of leaking developer text into the UI.
 */
export function feedbackText(
  t: TranslationFunction,
  feedback: Feedback | null,
): string {
  if (feedback === null) {
    return '';
  }

  if (feedback.kind === 'error') {
    const key = VALIDATION_KEYS[feedback.code] ?? 'validation.invalidPlacement';
    return t(key, feedback.params);
  }

  return t(feedback.key, feedback.params);
}
