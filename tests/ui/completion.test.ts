import { createTranslator, DICTIONARIES } from '../../src/i18n';
import { completionModalContent, shouldReportCompletion } from '../../src/ui/completion';

const t = createTranslator(DICTIONARIES, 'en');
const COMPLETION_TITLE = 'Level Complete!';
const ALL_LEVELS_MESSAGE = 'All levels complete!';

describe('shouldReportCompletion', () => {
  it('does not report when the level is not won', () => {
    expect(shouldReportCompletion(null, '4x4-001', false)).toBe(false);
    expect(shouldReportCompletion('4x4-001', '4x4-001', false)).toBe(false);
  });

  it('reports the first win for a puzzle', () => {
    expect(shouldReportCompletion(null, '4x4-001', true)).toBe(true);
  });

  it('does not report the same puzzle twice', () => {
    expect(shouldReportCompletion('4x4-001', '4x4-001', true)).toBe(false);
  });

  it('reports a different puzzle', () => {
    expect(shouldReportCompletion('4x4-001', '4x4-002', true)).toBe(true);
  });
});

describe('completionModalContent', () => {
  it('always uses the completion title', () => {
    expect(completionModalContent(true, t).title).toBe(COMPLETION_TITLE);
    expect(completionModalContent(false, t).title).toBe(COMPLETION_TITLE);
  });

  it('offers the next level when another level exists', () => {
    const content = completionModalContent(true, t);
    expect(content.showNextLevel).toBe(true);
    expect(content.message).not.toBe(ALL_LEVELS_MESSAGE);
  });

  it('shows the all-levels message and hides the next-level action on the final level', () => {
    const content = completionModalContent(false, t);
    expect(content.showNextLevel).toBe(false);
    expect(content.message).toBe(ALL_LEVELS_MESSAGE);
  });

  it('renders Turkish copy through the supplied translator', () => {
    const tr = createTranslator(DICTIONARIES, 'tr');
    expect(completionModalContent(true, tr).title).toBe('Bölüm Tamamlandı!');
    expect(completionModalContent(false, tr).message).toBe('Tüm bölümler tamamlandı!');
  });
});
