import { defineDictionary, en, type TranslationDictionary } from './en';
import { tr } from './tr';
import type { Dictionaries } from './translate';
import type { AppLanguage } from './types';

/**
 * Registered dictionaries.
 *
 * Every dictionary must be registered through `defineDictionary` so missing
 * keys fail type checking. Lookups fall back to English when a language is
 * absent or an entry is missing.
 */
export const DICTIONARIES: Dictionaries = {
  en: defineDictionary(en),
  tr: defineDictionary(tr),
} satisfies Partial<Record<AppLanguage, TranslationDictionary>>;
