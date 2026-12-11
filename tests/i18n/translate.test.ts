import { DICTIONARIES } from '../../src/i18n/dictionaries';
import { en, type TranslationKey } from '../../src/i18n/en';
import {
  createTranslator,
  interpolate,
  translate,
  type Dictionaries,
} from '../../src/i18n/translate';

describe('interpolate', () => {
  it('replaces named placeholders', () => {
    expect(interpolate('Hello {name}', { name: 'Ada' })).toBe('Hello Ada');
  });

  it('replaces every occurrence and stringifies numbers', () => {
    expect(interpolate('{current} of {total}', { current: 2, total: 5 })).toBe('2 of 5');
    expect(interpolate('{a}-{a}', { a: 7 })).toBe('7-7');
  });

  it('leaves unknown placeholders untouched', () => {
    expect(interpolate('Hello {name}, {missing}', { name: 'Ada' })).toBe('Hello Ada, {missing}');
  });

  it('returns the template when no parameters are supplied', () => {
    expect(interpolate('{current} of {total}')).toBe('{current} of {total}');
    expect(interpolate('Literal text', { current: 1 })).toBe('Literal text');
  });

  it('ignores inherited properties', () => {
    const params = Object.create({ name: 'inherited' }) as Record<string, string>;
    params.own = 'own';
    expect(interpolate('{name} {own}', params)).toBe('{name} own');
  });
});

describe('translate', () => {
  it('resolves English text', () => {
    expect(translate(DICTIONARIES, 'en', 'app.name')).toBe('Rectuzzle');
    expect(translate(DICTIONARIES, 'en', 'language.label')).toBe('Language');
  });

  it('interpolates parameters from the dictionary template', () => {
    expect(
      translate(DICTIONARIES, 'en', 'common.progress', { current: 3, total: 8 }),
    ).toBe('3 of 8');
  });

  it('falls back to English when the requested language has no entry', () => {
    const partial: Dictionaries = { en, tr: { 'app.name': 'Rectuzzle' } };
    expect(translate(partial, 'tr', 'app.name')).toBe('Rectuzzle');
    expect(translate(partial, 'tr', 'language.label')).toBe('Language');
  });

  it('resolves registered Turkish entries before the English fallback', () => {
    expect(translate(DICTIONARIES, 'tr', 'language.label')).toBe('Dil');
    expect(
      translate(DICTIONARIES, 'tr', 'common.progress', { current: 3, total: 8 }),
    ).toBe('3 / 8');
  });

  it('returns the key itself when no dictionary contains it', () => {
    const missingKey = 'not.a.real.key' as TranslationKey;
    expect(translate(DICTIONARIES, 'en', missingKey)).toBe('not.a.real.key');
  });

  it('creates a translator bound to one language', () => {
    const t = createTranslator(DICTIONARIES, 'en');
    expect(t('language.english')).toBe('English');
    expect(t('common.progress', { current: 1, total: 2 })).toBe('1 of 2');
  });
});
