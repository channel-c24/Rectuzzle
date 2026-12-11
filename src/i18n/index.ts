export { DICTIONARIES } from './dictionaries';
export { I18nProvider, type I18nProviderProps } from './I18nProvider';
export { ENGLISH_FALLBACK, I18nContext, type I18nContextValue } from './context';
export {
  createTranslator,
  interpolate,
  translate,
  type Dictionaries,
  type TranslationFunction,
} from './translate';
export { en, type TranslationDictionary, type TranslationKey } from './en';
export { tr } from './tr';
export { detectSystemLanguage, normalizeLocale, resolveLanguage } from './systemLanguage';
export { useTranslation } from './useTranslation';
export type { AppLanguage, TranslationParams } from './types';
