import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTranslation, type AppLanguage, type TranslationKey } from '../../i18n';
import { radii, spacing, twilightColors, typography } from '../theme';
import { scaled } from '../tabletScale';
import { useUiSounds } from '../uiSounds';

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

/**
 * Compact segmented radio control. Options flex to share the available width,
 * so longer Turkish labels never need a fixed pill width.
 */
export function LanguageSelector({
  value,
  onChange,
  disabled = false,
}: LanguageSelectorProps) {
  const { t } = useTranslation();
  const { tap } = useUiSounds();

  return (
    <View
      accessibilityLabel={t('language.label')}
      accessibilityRole="radiogroup"
      style={styles.row}
      testID="settings-language-selector"
    >
      {OPTIONS.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.testID}
            accessibilityLabel={t(option.labelKey)}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => {
              tap();
              onChange(option.value);
            }}
            style={({ pressed }) => [
              styles.option,
              checked ? styles.optionChecked : styles.optionUnchecked,
              pressed && !disabled ? styles.optionPressed : null,
              disabled ? styles.optionDisabled : null,
            ]}
            testID={option.testID}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[
                styles.optionLabel,
                checked ? styles.optionLabelChecked : styles.optionLabelUnchecked,
              ]}
            >
              {t(option.labelKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  option: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: scaled(34),
    minWidth: scaled(56),
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionChecked: {
    backgroundColor: twilightColors.primary,
    borderColor: twilightColors.primary,
  },
  optionUnchecked: {
    backgroundColor: twilightColors.surfaceSunken,
    borderColor: twilightColors.borderSubtle,
  },
  optionPressed: {
    backgroundColor: twilightColors.surfaceRaised,
    borderColor: twilightColors.borderStrong,
  },
  optionDisabled: {
    opacity: 0.5,
  },
  optionLabel: {
    ...typography.caption,
    fontWeight: '700',
    textAlign: 'center',
  },
  optionLabelChecked: {
    color: twilightColors.textOnAccent,
  },
  optionLabelUnchecked: {
    color: twilightColors.textSecondary,
  },
});
