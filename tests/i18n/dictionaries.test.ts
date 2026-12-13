import { DICTIONARIES } from '../../src/i18n/dictionaries';
import { defineDictionary, en, type TranslationDictionary } from '../../src/i18n/en';
import { tr } from '../../src/i18n/tr';

function placeholders(template: string): ReadonlySet<string> {
  const found = new Set<string>();
  for (const match of template.matchAll(/\{([A-Za-z0-9_.]+)\}/g)) {
    found.add(match[1]!);
  }
  return found;
}

describe('English dictionary contract', () => {
  it('satisfies the shared dictionary type', () => {
    const contract: TranslationDictionary = en;
    expect(contract).toBe(en);
  });

  it('contains only non-empty string values', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(typeof value).toBe('string');
      expect(value.trim()).not.toBe('');
      expect(key.trim()).not.toBe('');
    }
  });

  it('declares interpolation placeholders for the progress template', () => {
    expect(en['common.progress']).toContain('{current}');
    expect(en['common.progress']).toContain('{total}');
  });

  it('registers English and Turkish', () => {
    expect(DICTIONARIES.en).toBe(en);
    expect(DICTIONARIES.tr).toBe(tr);
  });

  it('requires every English key in a language dictionary', () => {
    // @ts-expect-error - TranslationDictionary must implement every English key.
    const incomplete: TranslationDictionary = { 'app.name': 'Rectuzzle' };
    expect(incomplete).toEqual({ 'app.name': 'Rectuzzle' });
  });

  it('rejects an incomplete dictionary through defineDictionary', () => {
    // @ts-expect-error - defineDictionary enforces every English key.
    expect(defineDictionary({ 'app.name': 'Rectuzzle' })).toEqual({ 'app.name': 'Rectuzzle' });
  });
});

describe('Turkish dictionary contract', () => {
  it('implements every English key with a non-empty value', () => {
    const englishKeys = Object.keys(en).sort();
    const turkishKeys = Object.keys(tr).sort();
    expect(turkishKeys).toEqual(englishKeys);

    for (const key of englishKeys) {
      expect(typeof tr[key as keyof typeof tr]).toBe('string');
      expect(tr[key as keyof typeof tr].trim()).not.toBe('');
    }
  });

  it('keeps the same placeholder set for every key', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect([...placeholders(tr[key])].sort()).toEqual([...placeholders(en[key])].sort());
    }
  });

  it('preserves the immutable product names exactly', () => {
    expect(en['app.name']).toBe('Rectuzzle');
    expect(tr['app.name']).toBe('Rectuzzle');
    expect(en['brand.subtitle']).toBe('Rectangle Puzzle');
    expect(tr['brand.subtitle']).toBe('Rectangle Puzzle');
    expect(en['mode.classic.title']).toBe('Classic');
    expect(tr['mode.classic.title']).toBe('Classic');
    expect(en['mode.endless.title']).toBe('Endless Series');
    expect(tr['mode.endless.title']).toBe('Endless Series');
  });

  it('never uses the translated product name Klasik', () => {
    for (const value of Object.values(tr)) {
      expect(value).not.toContain('Klasik');
    }
  });

  it('never uses standalone Endless as a product or mode name', () => {
    for (const value of Object.values(tr)) {
      // "Endless Mode" is the title of the mode's explanation screen.
      expect(value).not.toMatch(/Endless(?! Series| Mode)/);
    }
  });
});
