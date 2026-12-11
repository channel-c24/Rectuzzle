import type { TranslationDictionary, TranslationKey } from './en';
import type { AppLanguage, TranslationParams } from './types';

/**
 * Registered language dictionaries. A language may be absent entirely, and an
 * in-progress dictionary may be partially populated; missing entries fall back
 * to English. The strict full-key contract lives in `TranslationDictionary`.
 */
export type Dictionaries = Readonly<
  Partial<Record<AppLanguage, Partial<TranslationDictionary>>>
>;

/** Signature used by the provider and the `useTranslation` hook. */
export type TranslationFunction = (key: TranslationKey, params?: TranslationParams) => string;

const PLACEHOLDER_PATTERN = /\{([A-Za-z0-9_.]+)\}/g;

/**
 * Replaces `{name}` placeholders with the matching parameter value.
 *
 * Unknown placeholders are preserved verbatim so a malformed call is visible in
 * the UI instead of silently dropping text.
 */
export function interpolate(template: string, params?: TranslationParams): string {
  if (params === undefined) {
    return template;
  }

  return template.replace(PLACEHOLDER_PATTERN, (placeholder: string, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) {
      return placeholder;
    }

    const value: string | number | undefined = params[name];
    return value === undefined ? placeholder : String(value);
  });
}

/**
 * Resolves a translation with a predictable fallback chain:
 * target language, then English, then the key itself.
 */
export function translate(
  dictionaries: Dictionaries,
  language: AppLanguage,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const template = dictionaries[language]?.[key] ?? dictionaries.en?.[key] ?? key;
  return interpolate(template, params);
}

/** Binds a dictionary set and language into a stable translation function. */
export function createTranslator(
  dictionaries: Dictionaries,
  language: AppLanguage,
): TranslationFunction {
  return (key, params) => translate(dictionaries, language, key, params);
}
