import { useTranslation, type TranslationKey } from '../../i18n';
import type { ThemePreference } from '../themeTypes';
import { SegmentedSelector } from './SegmentedSelector';

export interface ThemeSelectorProps {
  readonly value: ThemePreference | null;
  readonly onChange: (theme: ThemePreference | null) => void;
  readonly disabled?: boolean;
}

interface ThemeOption {
  readonly value: ThemePreference | null;
  readonly labelKey: TranslationKey;
  readonly testID: string;
}

/** `null` follows the device appearance (System). */
const OPTIONS: readonly ThemeOption[] = [
  { value: null, labelKey: 'theme.system', testID: 'settings-theme-system' },
  { value: 'dark', labelKey: 'theme.dark', testID: 'settings-theme-dark' },
  { value: 'light', labelKey: 'theme.light', testID: 'settings-theme-light' },
];

export function ThemeSelector({ value, onChange, disabled = false }: ThemeSelectorProps) {
  const { t } = useTranslation();

  return (
    <SegmentedSelector
      accessibilityLabel={t('settings.theme.label')}
      disabled={disabled}
      onChange={onChange}
      options={OPTIONS.map((option) => ({
        value: option.value,
        label: t(option.labelKey),
        testID: option.testID,
      }))}
      testID="settings-theme-selector"
      value={value}
    />
  );
}
