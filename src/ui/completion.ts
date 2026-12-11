import type { TranslationFunction } from '../i18n';

export function shouldReportCompletion(
  lastReportedPuzzleId: string | null,
  puzzleId: string,
  won: boolean,
): boolean {
  return won && lastReportedPuzzleId !== puzzleId;
}

export interface CompletionModalContent {
  readonly title: string;
  readonly message: string;
  readonly showNextLevel: boolean;
}

/**
 * Builds localized completion copy. The caller supplies the active translator
 * so the modal updates immediately when the language changes.
 */
export function completionModalContent(
  hasNextLevel: boolean,
  t: TranslationFunction,
): CompletionModalContent {
  return {
    title: t('completion.title'),
    message: t(hasNextLevel ? 'completion.nextMessage' : 'completion.allMessage'),
    showNextLevel: hasNextLevel,
  };
}
