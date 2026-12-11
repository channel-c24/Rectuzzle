import { createTranslator, DICTIONARIES } from '../../src/i18n';
import { createInitialState, gameReducer } from '../../src/state/gameReducer';
import { DEFAULT_PUZZLE } from '../../src/data';
import { validateMove } from '../../src/domain/rules';
import { TUTORIAL_PUZZLE } from '../../src/tutorial/tutorialPuzzle';
import { feedbackText } from '../../src/ui/gameFeedback';
import type { Feedback } from '../../src/state/gameReducer';

const en = createTranslator(DICTIONARIES, 'en');
const tr = createTranslator(DICTIONARIES, 'tr');

describe('feedbackText', () => {
  it('returns an empty string for no feedback', () => {
    expect(feedbackText(en, null)).toBe('');
    expect(feedbackText(tr, null)).toBe('');
  });

  it('translates info and success descriptors in both languages', () => {
    expect(feedbackText(en, { kind: 'info', key: 'feedback.placed' })).toBe('Placed.');
    expect(feedbackText(tr, { kind: 'info', key: 'feedback.placed' })).toBe('Yerleştirildi.');
    expect(feedbackText(en, { kind: 'success', key: 'feedback.solved' })).toBe(
      'Solved! Every cell is covered.',
    );
    expect(feedbackText(tr, { kind: 'success', key: 'feedback.solved' })).toBe(
      'Çözüldü! Tüm hücreler kaplandı.',
    );
  });

  it('maps every user-facing validation code to a localized message', () => {
    expect(
      feedbackText(en, { kind: 'error', code: 'MULTIPLE_CLUES', params: { count: 2 } }),
    ).toBe('Rectangle must contain exactly one clue (found 2).');
    expect(
      feedbackText(tr, { kind: 'error', code: 'MULTIPLE_CLUES', params: { count: 2 } }),
    ).toBe('Dikdörtgen tam olarak bir ipucu içermeli (2 bulundu).');

    expect(
      feedbackText(en, { kind: 'error', code: 'AREA_MISMATCH', params: { value: 4 } }),
    ).toBe('Rectangle area must equal its clue value (4).');
    expect(
      feedbackText(tr, { kind: 'error', code: 'AREA_MISMATCH', params: { value: 4 } }),
    ).toBe('Dikdörtgenin alanı ipucu değerine eşit olmalı (4).');

    expect(feedbackText(en, { kind: 'error', code: 'OVERLAP' })).toBe(
      'Rectangle overlaps an existing one.',
    );
  });

  it('falls back to a generic placement message for developer-only codes', () => {
    const feedback: Feedback = { kind: 'error', code: 'INCOMPLETE_COVERAGE' };
    expect(feedbackText(en, feedback)).toBe('That rectangle cannot be placed.');
    expect(feedbackText(tr, feedback)).toBe('Bu dikdörtgen yerleştirilemiyor.');
  });
});

describe('reducer feedback descriptors', () => {
  it('stores keys instead of localized strings', () => {
    const initial = createInitialState(DEFAULT_PUZZLE);
    expect(initial.feedback).toEqual({ kind: 'info', key: 'feedback.dragHint' });

    const placed = gameReducer(initial, {
      type: 'placeRect',
      rect: DEFAULT_PUZZLE.solution[0]!,
    });
    expect(placed.feedback).toEqual({ kind: 'success', key: 'feedback.placed' });
  });

  it('stores structured validation codes and parameters', () => {
    const result = validateMove(TUTORIAL_PUZZLE, [], { row: 2, col: 0, width: 2, height: 1 });
    expect(result.valid).toBe(false);
    expect(result.errors[0]?.code).toBe('MULTIPLE_CLUES');
    expect(result.errors[0]?.params).toEqual({ count: 2 });
  });
});
