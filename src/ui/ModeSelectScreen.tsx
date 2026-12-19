import { Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';

import { PUZZLES } from '../data';
import { useTranslation } from '../i18n';
import { BrandLogo } from './BrandLogo';
import { Badge } from './components/Badge';
import { StreakChip, StreakRescueCard, type RescueStatus } from './components/DailyStreak';
import type { DailyStreakView } from '../state/dailyStreak';
import { SettingsIcon, StatsIcon } from './components/Icons';
import { Surface } from './components/Surface';
import { StaggerGroup } from './StaggerGroup';
import { radii, spacing, typography, type ThemeColors } from './theme';
import { useThemeColors, useThemedStyles } from './ThemeProvider';
import { scaled } from './tabletScale';

interface ModeSelectScreenProps {
  readonly onSelectClassic: () => void;
  readonly onSelectEndless: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenStats?: () => void;
  /** Today's streak, or null while it loads (nothing is shown then). */
  readonly dailyStreak?: DailyStreakView | null;
  /** Shown with the rescue card when a missed day can be rescued. */
  readonly onRescueStreak?: () => void;
  readonly rescueStatus?: RescueStatus;
}

export const MODE_CARD_STAGGER_MS = 40;
export const MODE_CARD_FADE_MS = 160;
export const MODE_CARD_MAX_DELAY_MS = 40;

const GRID_CELLS = Array.from({ length: 9 }, (_, index) => index);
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
  const styles = useThemedStyles(createStyles);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.glyph, styles.glyphClassic]}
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
  const styles = useThemedStyles(createStyles);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.glyph, styles.glyphEndless]}
    >
      <View style={styles.endlessStack}>
        <View style={styles.endlessBar} />
        <View style={[styles.endlessBar, styles.endlessBarPrimary]} />
        <View style={[styles.endlessBar, styles.endlessBarShort]} />
      </View>
    </View>
  );
}

function SettingsGlyph({ pressed = false }: { readonly pressed?: boolean }) {
  const colors = useThemeColors();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID="mode-settings-icon"
    >
      <SettingsIcon color={colors.textSecondary} holeColor={pressed ? colors.surfaceRaised : colors.surface} />
    </View>
  );
}

/** The card's call to action, without the arrow some translations carry. */
function ctaLabel(text: string): string {
  return text.replace(/\s*[→>]\s*$/u, '');
}

function PlayCue({ label }: { readonly label: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View
      style={styles.playCue}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={styles.playCueText}>{ctaLabel(label)}</Text>
    </View>
  );
}

export function ModeSelectScreen({
  onSelectClassic,
  onSelectEndless,
  onOpenSettings,
  onOpenStats,
  dailyStreak = null,
  onRescueStreak,
  rescueStatus = 'idle',
}: ModeSelectScreenProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const { t } = useTranslation();

  return (
    <View style={styles.screen}>
      {onOpenSettings === undefined ? null : (
        <View style={styles.settingsBar} testID="mode-settings-bar">
          {onOpenStats === undefined ? null : (
            <Pressable
              accessibilityHint={t('mode.stats.a11yHint')}
              accessibilityLabel={t('mode.stats.a11yLabel')}
              accessibilityRole="button"
              hitSlop={spacing.sm}
              onPress={onOpenStats}
              style={({ pressed }) => [
                styles.settingsButton,
                pressed ? styles.settingsButtonPressed : null,
              ]}
              testID="mode-stats-button"
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
              >
                <StatsIcon color={colors.textSecondary} />
              </View>
            </Pressable>
          )}
          {dailyStreak === null ? null : (
            <View style={styles.streakSlot}>
              <StreakChip view={dailyStreak} />
            </View>
          )}
          <Pressable
            accessibilityHint={t('mode.settings.a11yHint')}
            accessibilityLabel={t('mode.settings.a11yLabel')}
            accessibilityRole="button"
            accessibilityState={{ disabled: false }}
            hitSlop={spacing.sm}
            onPress={onOpenSettings}
            style={({ pressed }) => [
              styles.settingsButton,
              styles.settingsButtonEnd,
              pressed ? styles.settingsButtonPressed : null,
            ]}
            testID="mode-settings-button"
          >
            {({ pressed }) => <SettingsGlyph pressed={pressed} />}
          </Pressable>
        </View>
      )}

      <View style={styles.content}>
        {/* The streak warning sits above the logo. */}
        {dailyStreak !== null && dailyStreak.canRescue && onRescueStreak !== undefined ? (
          <View style={styles.options}>
            <StreakRescueCard view={dailyStreak} status={rescueStatus} onRescue={onRescueStreak} />
          </View>
        ) : null}

        <View style={styles.header}>
          <BrandLogo name={t('app.name')} />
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

            <PlayCue label={t('mode.classic.cta')} />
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

            <PlayCue label={t('mode.endless.cta')} />
          </Surface>
        </StaggerGroup>
      </View>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.background,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.xxl,
  },
  // The settings button gets its own row in normal flow, so it can never
  // overlap the centered title/cards regardless of screen height.
  settingsBar: {
    width: '100%',
    height: SETTINGS_BUTTON_SIZE,
    marginTop: SETTINGS_TOP_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    // Statistics sits top-left, Settings top-right.
    justifyContent: 'space-between',
  },
  // Centers the streak pill between the Statistics and Settings buttons.
  streakSlot: {
    flex: 1,
    alignItems: 'center',
  },
  content: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.md,
  },
  options: {
    width: '100%',
    maxWidth: scaled(420),
    gap: spacing.lg,
  },
  settingsButton: {
    width: SETTINGS_BUTTON_SIZE,
    height: SETTINGS_BUTTON_SIZE,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
    borderWidth: 1.5,
    borderColor: c.borderStrong,
  },
  // Stays on the right even when there is no Statistics button.
  settingsButtonEnd: {
    marginLeft: 'auto',
  },
  settingsButtonPressed: {
    backgroundColor: c.surfaceRaised,
    transform: [{ scale: 0.94 }],
  },
  card: {
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radii.xl,
  },
  cardPressed: {
    backgroundColor: c.surfaceRaised,
    borderColor: c.borderStrong,
    transform: [{ scale: 0.985 }],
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
  optionTitle: {
    ...typography.title,
    color: c.text,
  },
  optionDescription: {
    ...typography.body,
    color: c.textSecondary,
  },
  playCue: {
    minHeight: scaled(50),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    backgroundColor: c.primary,
    borderWidth: 1.5,
    borderColor: c.primaryEdge,
  },
  playCueText: {
    ...typography.button,
    fontSize: scaled(18),
    color: c.textOnAccent,
  },
  glyph: {
    width: scaled(48),
    height: scaled(48),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  glyphClassic: {
    backgroundColor: `${c.success}2E`,
  },
  glyphEndless: {
    backgroundColor: `${c.primary}2E`,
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
    backgroundColor: c.borderStrong,
  },
  glyphCellClassic: {
    backgroundColor: c.success,
  },
  endlessStack: {
    width: scaled(24),
    gap: scaled(3),
  },
  endlessBar: {
    width: scaled(22),
    height: scaled(5),
    borderRadius: scaled(2.5),
    backgroundColor: c.borderStrong,
  },
  endlessBarPrimary: {
    width: scaled(28),
    backgroundColor: c.primary,
  },
  endlessBarShort: {
    width: scaled(16),
  },
});
