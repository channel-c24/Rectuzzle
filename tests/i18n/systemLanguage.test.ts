import {
  detectSystemLanguage,
  normalizeLocale,
  resolveLanguage,
} from '../../src/i18n/systemLanguage';

describe('normalizeLocale', () => {
  it.each(['tr', 'tr-TR', 'tr_TR', 'TR', 'tr-CY', 'tr_TR.UTF-8'])(
    'maps the Turkish locale %s to tr',
    (locale) => {
      expect(normalizeLocale(locale)).toBe('tr');
    },
  );

  it.each(['en', 'en-US', 'de-DE', 'az-AZ', 'trx', 'turkish', ''])(
    'maps the non-Turkish locale %s to en',
    (locale) => {
      expect(normalizeLocale(locale)).toBe('en');
    },
  );

  it('falls back to en for unusable runtime values', () => {
    expect(normalizeLocale(null)).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
    expect(normalizeLocale(42 as unknown as string)).toBe('en');
  });

  it('ignores surrounding whitespace', () => {
    expect(normalizeLocale('  tr-TR  ')).toBe('tr');
  });
});

describe('resolveLanguage', () => {
  it('normalizes the resolved locale', () => {
    expect(resolveLanguage(() => 'tr_TR')).toBe('tr');
    expect(resolveLanguage(() => 'en-GB')).toBe('en');
  });

  it('falls back to en when the resolver throws', () => {
    expect(
      resolveLanguage(() => {
        throw new Error('Intl unavailable');
      }),
    ).toBe('en');
  });

  it('falls back to en when the resolver returns no usable value', () => {
    expect(resolveLanguage(() => undefined as unknown as string)).toBe('en');
  });
});

describe('detectSystemLanguage', () => {
  it('returns a supported language', () => {
    expect(['en', 'tr']).toContain(detectSystemLanguage());
  });
});
