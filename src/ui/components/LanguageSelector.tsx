import { useTranslation, type AppLanguage, type TranslationKey } from '../../i18n';
import { SegmentedSelector } from './SegmentedSelector';

export interface LanguageSelectorProps {
  readonly value: AppLanguage | null;
  readonly onChange: (language: AppLanguage | null) => void;
  readonly disabled?: boolean;
}

interface LanguageOption {
  readonly value: AppLanguage | null;
  readonly labelKey: TranslationKey;
  readonly testID: string;
}

/**
 * Exactly three choices, in this order. `null` represents the System option and
 * is never displayed as text; the label always comes from the dictionary.
 */
const OPTIONS: readonly LanguageOption[] = [
  { value: null, labelKey: 'language.system', testID: 'settings-language-system' },
  { value: 'en', labelKey: 'language.english', testID: 'settings-language-en' },
  { value: 'tr', labelKey: 'language.turkish', testID: 'settings-language-tr' },
];

export function LanguageSelector({ value, onChange, disabled = false }: LanguageSelectorProps) {
  const { t } = useTranslation();

  return (
    <SegmentedSelector
      accessibilityLabel={t('language.label')}
      disabled={disabled}
      onChange={onChange}
      options={OPTIONS.map((option) => ({
        value: option.value,
        label: t(option.labelKey),
        testID: option.testID,
      }))}
      testID="settings-language-selector"
      value={value}
    />
  );
}
