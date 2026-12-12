import { Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';

import { PUZZLES } from '../data';
import { useTranslation } from '../i18n';
import { BrandLogo } from './BrandLogo';
import { Badge } from './components/Badge';
import { Surface } from './components/Surface';
import { StaggerGroup } from './StaggerGroup';
import { radii, spacing, twilightColors, typography } from './theme';
import { scaled } from './tabletScale';
import { useTapHandler } from './uiSounds';

interface ModeSelectScreenProps {
  readonly onSelectClassic: () => void;
  readonly onSelectEndless: () => void;
  readonly onOpenSettings?: () => void;
}

export const MODE_CARD_STAGGER_MS = 40;
export const MODE_CARD_FADE_MS = 160;
export const MODE_CARD_MAX_DELAY_MS = 40;

const GRID_CELLS = Array.from({ length: 9 }, (_, index) => index);
const GEAR_TEETH = Array.from({ length: 8 }, (_, index) => index);
const SETTINGS_BUTTON_SIZE = scaled(48);
// The app does not use a safe-area library. Keep the gear clear of the system
// status bar/notch area while preserving the existing spacing scale.
// Added to the screen's existing top padding. The app has no safe-area
// library, so approximate the status bar/notch area with the spacing scale.
const SETTINGS_TOP_INSET =
  Platform.select({
    ios: spacing.xxxl + spacing.xs,
    android: (StatusBar.currentHeight ?? 0) + spacing.xs,
    default: spacing.md,
  }) ?? spacing.md;

function ClassicGlyph() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.glyph}
    >
      <View style={styles.glyphGrid}>
        {GRID_CELLS.map((cell) => (
          <View
            key={cell}
            style={[styles.glyphCell, cell === 4 ? styles.glyphCellClassic : null]}
          />
        ))}
      </View>
    </View>
  );
}

function EndlessGlyph() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.glyph}
    >
      <View style={styles.endlessStack}>
        <View style={styles.endlessBar} />
        <View style={[styles.endlessBar, styles.endlessBarPrimary]} />
        <View style={[styles.endlessBar, styles.endlessBarShort]} />
      </View>
    </View>
  );
}

function GearGlyph() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.gear}
      testID="mode-settings-icon"
    >
      {GEAR_TEETH.map((tooth) => (
        <View
          key={tooth}
          style={[styles.gearToothWrapper, { transform: [{ rotate: `${tooth * 45}deg` }] }]}
        >
          <View style={styles.gearTooth} />
        </View>
      ))}
      <View style={styles.gearHub} />
    </View>
  );
}

export function ModeSelectScreen({
  onSelectClassic,
  onSelectEndless,
  onOpenSettings,
}: ModeSelectScreenProps) {
  const { t } = useTranslation();
  const handleOpenSettings = useTapHandler(onOpenSettings);

  return (
    <View style={styles.screen}>
      {onOpenSettings === undefined ? null : (
        <View style={styles.settingsBar} testID="mode-settings-bar">
          <Pressable
            accessibilityHint={t('mode.settings.a11yHint')}
            accessibilityLabel={t('mode.settings.a11yLabel')}
            accessibilityRole="button"
            accessibilityState={{ disabled: false }}
            hitSlop={spacing.sm}
            onPress={handleOpenSettings}
            style={({ pressed }) => [
              styles.settingsButton,
              pressed ? styles.settingsButtonPressed : null,
            ]}
            testID="mode-settings-button"
          >
            <GearGlyph />
          </Pressable>
        </View>
      )}

      <View style={styles.content}>
        <View style={styles.header}>
          <BrandLogo name={t('app.name')} />
          <Text style={styles.brandSubtitle}>{t('brand.subtitle')}</Text>
          <Text style={styles.subtitle}>{t('mode.title')}</Text>
        </View>

        <StaggerGroup
          style={styles.options}
          staggerMs={MODE_CARD_STAGGER_MS}
          durationMs={MODE_CARD_FADE_MS}
          maxDelayMs={MODE_CARD_MAX_DELAY_MS}
        >
          <Surface
            elevated
            accessibilityLabel={t('mode.classic.a11yLabel', { count: PUZZLES.length })}
            accessibilityHint={t('mode.classic.a11yHint')}
            onPress={onSelectClassic}
            pressedStyle={styles.cardPressed}
            style={styles.card}
            testID="mode-classic-card"
          >
            <View style={styles.cardTopRow}>
              <ClassicGlyph />
              <Badge label={t('mode.classic.badge')} testID="mode-classic-badge" variant="success" />
            </View>

            <View style={styles.cardBody}>
              <Text style={styles.optionTitle}>{t('mode.classic.title')}</Text>
              <Text style={styles.optionDescription}>{t('mode.classic.description', { count: PUZZLES.length })}</Text>
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.optionMeta}>{t('mode.classic.meta')}</Text>
              <Text style={styles.optionCue}>{t('mode.classic.cta')}</Text>
            </View>
          </Surface>

          <Surface
            elevated
            accessibilityLabel={t('mode.endless.a11yLabel')}
            accessibilityHint={t('mode.endless.a11yHint')}
            onPress={onSelectEndless}
            pressedStyle={styles.cardPressed}
            style={styles.card}
            testID="mode-endless-card"
          >
            <View style={styles.cardTopRow}>
              <EndlessGlyph />
              <Badge label={t('mode.endless.badge')} testID="mode-endless-badge" variant="primary" />
            </View>

            <View style={styles.cardBody}>
              <Text style={styles.optionTitle}>{t('mode.endless.title')}</Text>
              <Text style={styles.optionDescription}>{t('mode.endless.description')}</Text>
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.optionMeta}>{t('mode.endless.meta')}</Text>
              <Text style={styles.optionCue}>{t('mode.endless.cta')}</Text>
            </View>
          </Surface>
        </StaggerGroup>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: twilightColors.background,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.xxl,
  },
  // The gear gets its own row in normal flow, so it can never overlap the
  // centered title/cards regardless of screen height.
  settingsBar: {
    width: '100%',
    height: SETTINGS_BUTTON_SIZE,
    marginTop: SETTINGS_TOP_INSET,
    alignItems: 'flex-start',
    justifyContent: 'center',
    // Visually offset the gear without reflowing the centered menu content.
    transform: [{ translateY: spacing.xxxl + spacing.lg }],
  },
  content: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  brandSubtitle: {
    ...typography.label,
    color: twilightColors.textTertiary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: twilightColors.textSecondary,
    textAlign: 'center',
  },
  options: {
    width: '100%',
    maxWidth: scaled(420),
    gap: spacing.md,
  },
  settingsButton: {
    width: SETTINGS_BUTTON_SIZE,
    height: SETTINGS_BUTTON_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: twilightColors.surface,
    borderWidth: 1,
    borderColor: twilightColors.borderSubtle,
  },
  settingsButtonPressed: {
    backgroundColor: twilightColors.surfaceRaised,
    borderColor: twilightColors.borderStrong,
  },
  card: {
    gap: spacing.sm,
  },
  cardPressed: {
    backgroundColor: twilightColors.surfaceRaised,
    borderColor: twilightColors.borderStrong,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardBody: {
    gap: scaled(2),
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  optionTitle: {
    ...typography.heading,
    color: twilightColors.text,
  },
  optionDescription: {
    ...typography.body,
    color: twilightColors.textSecondary,
  },
  optionMeta: {
    ...typography.caption,
    color: twilightColors.textTertiary,
  },
  optionCue: {
    ...typography.button,
    color: twilightColors.primary,
  },
  glyph: {
    width: scaled(40),
    height: scaled(40),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: twilightColors.borderSubtle,
    borderRadius: radii.md,
    backgroundColor: twilightColors.surfaceRaised,
  },
  glyphGrid: {
    width: scaled(24),
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scaled(3),
  },
  glyphCell: {
    width: scaled(6),
    height: scaled(6),
    borderRadius: scaled(1.5),
    backgroundColor: twilightColors.borderStrong,
  },
  glyphCellClassic: {
    backgroundColor: twilightColors.success,
  },
  gear: {
    width: scaled(22),
    height: scaled(22),
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearToothWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  gearTooth: {
    width: scaled(3),
    height: scaled(5),
    borderRadius: scaled(1),
    backgroundColor: twilightColors.text,
  },
  gearHub: {
    width: scaled(10),
    height: scaled(10),
    borderRadius: scaled(5),
    borderWidth: 2,
    borderColor: twilightColors.text,
  },
  endlessStack: {
    width: scaled(24),
    gap: scaled(3),
  },
  endlessBar: {
    width: scaled(24),
    height: scaled(5),
    borderRadius: scaled(2.5),
    backgroundColor: twilightColors.borderStrong,
  },
  endlessBarPrimary: {
    backgroundColor: twilightColors.primary,
  },
  endlessBarShort: {
    width: scaled(16),
  },
});
