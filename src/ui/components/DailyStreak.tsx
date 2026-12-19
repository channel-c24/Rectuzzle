import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../../i18n';
import type { DailyStreakView } from '../../state/dailyStreak';
import { fontFamilies } from '../fonts';
import { radii, spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';
import { AdBadge } from './AdBadge';
import { Button } from './Button';
import { Surface } from './Surface';

const FIRE = '🔥';

/** Small "🔥 5 · 6/10 ★" pill for the mode menu. */
export function StreakChip({ view }: { readonly view: DailyStreakView }) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const done = view.goalMetToday;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('streak.chip.a11y', {
        count: view.streak,
        stars: Math.min(view.todayStars, view.goal),
        goal: view.goal,
      })}
      style={[styles.chip, done ? styles.chipDone : null]}
      testID="streak-chip"
    >
      <Text style={[styles.fire, view.streak === 0 ? styles.fireIdle : null]}>{FIRE}</Text>
      <Text style={styles.chipCount} testID="streak-chip-count">
        {view.streak}
      </Text>
      <View style={styles.chipDivider} />
      <Text style={styles.chipToday} testID="streak-chip-today">
        {`${Math.min(view.todayStars, view.goal)}/${view.goal}`}
      </Text>
      <Text style={styles.star}>★</Text>
    </View>
  );
}

/** "Today 6/10 ★" progress line above the Classic board. */
export function DailyGoalBar({
  view,
  width,
}: {
  readonly view: DailyStreakView;
  readonly width: number;
}) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const stars = Math.min(view.todayStars, view.goal);
  const done = view.goalMetToday;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        done
          ? t('streak.goalDone.a11y', { count: view.streak })
          : t('streak.today.a11y', { stars, goal: view.goal })
      }
      accessibilityValue={{ min: 0, max: view.goal, now: stars }}
      accessibilityLiveRegion="polite"
      style={[styles.bar, { width }]}
      testID="daily-goal-bar"
    >
      {done ? (
        // The goal is met: only the streak day stays, centered in the row.
        <View style={styles.barDoneRow}>
          <View style={[styles.barStreak, styles.barStreakDone]}>
            <Text style={styles.fireSmall}>{FIRE}</Text>
            <Text style={styles.barStreakCount} testID="daily-goal-streak">
              {t('streak.dayCount', { count: view.streak })}
            </Text>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.barLabelRow}>
            <Text style={styles.barLabel} testID="daily-goal-label">
              {t('streak.today', { stars, goal: view.goal })}
            </Text>
            <Text style={styles.star}>★</Text>
          </View>
          <View style={styles.track} testID="daily-goal-track">
            <View style={[styles.fill, { width: `${(stars / view.goal) * 100}%` }]} />
          </View>
          <View style={styles.barStreak}>
            <Text style={[styles.fireSmall, view.streak === 0 ? styles.fireIdle : null]}>{FIRE}</Text>
            <Text style={styles.barStreakCount} testID="daily-goal-streak">
              {view.streak}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

export type RescueStatus = 'idle' | 'loading' | 'unavailable' | 'dismissed';

/** Offer to keep a streak after one missed day by watching a rewarded ad. */
export function StreakRescueCard({
  view,
  status,
  onRescue,
}: {
  readonly view: DailyStreakView;
  readonly status: RescueStatus;
  readonly onRescue: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  return (
    <Surface elevated style={styles.rescueCard} testID="streak-rescue-card">
      <View style={styles.rescueCopy}>
        <Text style={styles.rescueTitle}>
          {`${FIRE} ${t('streak.rescue.title', { count: view.rescuableStreak })}`}
        </Text>
        <Text style={styles.rescueMessage}>{t('streak.rescue.message')}</Text>
      </View>
      <Button
        label={t('streak.rescue.button')}
        onPress={onRescue}
        disabled={status === 'loading'}
        variant="primary"
        accessibilityLabel={t('streak.rescue.a11y', { count: view.rescuableStreak })}
        leadingIcon={<AdBadge onAccent loading={status === 'loading'} testID="streak-rescue-ad-badge" />}
        testID="streak-rescue-button"
      />
      {status === 'unavailable' || status === 'dismissed' ? (
        <Text style={styles.rescueError} accessibilityLiveRegion="polite" testID="streak-rescue-error">
          {t(status === 'dismissed' ? 'streak.rescue.dismissed' : 'game.skipUnavailable')}
        </Text>
      ) : null}
    </Surface>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaled(5),
    paddingHorizontal: spacing.md,
    minHeight: scaled(40),
    borderRadius: radii.pill,
    backgroundColor: c.surface,
    borderWidth: 1.5,
    borderColor: c.borderStrong,
  },
  chipDone: {
    borderColor: c.gold,
  },
  fire: {
    fontSize: scaled(17),
    lineHeight: scaled(22),
  },
  fireSmall: {
    fontSize: scaled(14),
    lineHeight: scaled(18),
  },
  fireIdle: {
    opacity: 0.4,
  },
  chipCount: {
    ...typography.bodyStrong,
    fontFamily: fontFamilies.numeral,
    color: c.text,
  },
  chipDivider: {
    width: 1,
    height: scaled(16),
    marginHorizontal: scaled(3),
    backgroundColor: c.borderStrong,
  },
  chipToday: {
    ...typography.label,
    fontFamily: fontFamilies.numeral,
    color: c.textSecondary,
  },
  star: {
    fontSize: scaled(14),
    lineHeight: scaled(18),
    color: c.gold,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  barLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaled(3),
  },
  barLabel: {
    ...typography.label,
    color: c.textSecondary,
  },
  track: {
    flex: 1,
    height: scaled(8),
    borderRadius: radii.pill,
    backgroundColor: c.surfaceSunken,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: c.primary,
  },
  barDoneRow: {
    flex: 1,
    alignItems: 'center',
  },
  barStreak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaled(2),
  },
  barStreakDone: {
    paddingHorizontal: spacing.sm,
    paddingVertical: scaled(2),
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: c.gold,
    backgroundColor: `${c.gold}1F`,
  },
  barStreakCount: {
    ...typography.label,
    fontFamily: fontFamilies.numeral,
    color: c.text,
  },
  rescueCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderColor: c.primary,
  },
  rescueCopy: {
    gap: scaled(2),
  },
  rescueTitle: {
    ...typography.bodyStrong,
    color: c.text,
  },
  rescueMessage: {
    ...typography.caption,
    color: c.textSecondary,
  },
  rescueError: {
    ...typography.caption,
    color: c.error,
    textAlign: 'center',
  },
});
