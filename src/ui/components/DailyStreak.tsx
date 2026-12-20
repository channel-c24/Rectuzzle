import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../../i18n';
import type { DailyStreakView } from '../../state/dailyStreak';
import { fontFamilies } from '../fonts';
import { radii, spacing, typography, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { scaled } from '../tabletScale';
import { useReducedMotion } from '../useReducedMotion';
import { AdBadge } from './AdBadge';
import { Button } from './Button';
import { Surface } from './Surface';

const FIRE = '🔥';

// The streak and stars the menu pill showed last, so it can celebrate what
// changed since then (a finished goal or a rescued streak) when it comes back.
let lastChipShown: { streak: number; stars: number } | null = null;

/** Small "🔥 5 · 6/10 ★" pill for the mode menu. */
export function StreakChip({ view }: { readonly view: DailyStreakView }) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const done = view.goalMetToday;
  const stars = done ? view.todayStars : Math.min(view.todayStars, view.goal);
  const pop = useRef(new Animated.Value(1)).current;
  const flame = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const before = lastChipShown;
    lastChipShown = { streak: view.streak, stars };
    if (reduceMotion || before === null) {
      return;
    }
    const streakGrew = view.streak > before.streak;
    if (!streakGrew && stars === before.stars) {
      return;
    }
    // New stars give the pill a small bounce; a grown streak also makes the
    // flame flare up.
    pop.setValue(0.85);
    const animations = [
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }),
    ];
    if (streakGrew) {
      flame.setValue(1);
      animations.push(
        Animated.sequence([
          Animated.timing(flame, { toValue: 1.6, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(flame, { toValue: 1, friction: 3, tension: 120, useNativeDriver: true }),
        ]),
      );
    }
    const animation = Animated.parallel(animations);
    // Starts once the menu has faded in.
    const timer = setTimeout(() => animation.start(), 250);
    return () => {
      clearTimeout(timer);
      animation.stop();
    };
  }, [view.streak, stars, reduceMotion, pop, flame]);

  return (
    <Animated.View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('streak.chip.a11y', {
        count: view.streak,
        stars,
        goal: view.goal,
      })}
      style={[styles.chip, done ? styles.chipDone : null, { transform: [{ scale: pop }] }]}
      testID="streak-chip"
    >
      <Animated.Text
        style={[
          styles.fire,
          view.streak === 0 ? styles.fireIdle : null,
          { transform: [{ scale: flame }] },
        ]}
      >
        {FIRE}
      </Animated.Text>
      <Text style={styles.chipCount} testID="streak-chip-count">
        {view.streak}
      </Text>
      <View style={styles.chipDivider} />
      <Text style={styles.chipToday} testID="streak-chip-today">
        {/* After the goal, only today's count: no "25/20" that reads like a cap. */}
        {done ? String(view.todayStars) : `${stars}/${view.goal}`}
      </Text>
      <Text style={styles.star}>★</Text>
    </Animated.View>
  );
}

const FILL_MS = 450;
const ROW_FADE_MS = 220;

/**
 * "Today 6/10 ★" progress line above the Classic board. New stars fill the
 * line smoothly. When they finish the goal, the line fills up, the row fades
 * out and a "🔥 Day N" pill pops in its place.
 */
export function DailyGoalBar({
  view,
  width,
}: {
  readonly view: DailyStreakView;
  readonly width: number;
}) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const stars = Math.min(view.todayStars, view.goal);
  const done = view.goalMetToday;
  const ratio = stars / view.goal;

  // Which face is on screen. It switches to the streak pill only after the
  // fill and fade have played.
  const [showDone, setShowDone] = useState(done);
  const fill = useRef(new Animated.Value(ratio)).current;
  const rowOpacity = useRef(new Animated.Value(1)).current;
  const pillScale = useRef(new Animated.Value(done ? 1 : 0)).current;
  const flame = useRef(new Animated.Value(1)).current;
  const starPop = useRef(new Animated.Value(1)).current;
  const lastStarsRef = useRef(stars);

  useEffect(() => {
    const grew = stars > lastStarsRef.current;
    lastStarsRef.current = stars;

    if (reduceMotion) {
      fill.setValue(ratio);
      rowOpacity.setValue(1);
      pillScale.setValue(1);
      setShowDone(done);
      return;
    }

    if (done && !showDone) {
      // Goal finished on this screen: fill up, fade the row, pop the pill.
      const animation = Animated.sequence([
        Animated.timing(fill, { toValue: 1, duration: FILL_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.delay(250),
        Animated.timing(rowOpacity, { toValue: 0, duration: ROW_FADE_MS, useNativeDriver: false }),
      ]);
      animation.start(({ finished }) => {
        if (finished) {
          pillScale.setValue(0);
          setShowDone(true);
        }
      });
      return () => animation.stop();
    }

    if (!done && grew) {
      starPop.setValue(1.35);
      const animation = Animated.parallel([
        Animated.timing(fill, { toValue: ratio, duration: FILL_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.spring(starPop, { toValue: 1, friction: 4, tension: 140, useNativeDriver: false }),
      ]);
      animation.start();
      return () => animation.stop();
    }
    fill.setValue(ratio);
    return undefined;
  }, [stars, ratio, done, showDone, reduceMotion, fill, rowOpacity, pillScale, starPop]);

  // The pill springs in, then the flame flares once.
  useEffect(() => {
    if (!showDone || reduceMotion) {
      return;
    }
    flame.setValue(1);
    const animation = Animated.sequence([
      Animated.spring(pillScale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: false }),
      Animated.timing(flame, { toValue: 1.5, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.spring(flame, { toValue: 1, friction: 3, tension: 120, useNativeDriver: false }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [showDone, reduceMotion, pillScale, flame]);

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
      {showDone ? (
        // The goal is met: only the streak day stays, centered in the row.
        <View style={styles.barDoneRow}>
          <Animated.View
            style={[
              styles.barStreak,
              styles.barStreakDone,
              { opacity: pillScale, transform: [{ scale: pillScale }] },
            ]}
            testID="daily-goal-done-pill"
          >
            <Animated.Text style={[styles.fireSmall, { transform: [{ scale: flame }] }]}>
              {FIRE}
            </Animated.Text>
            <Text style={styles.barStreakCount} testID="daily-goal-streak">
              {t('streak.dayCount', { count: view.streak })}
            </Text>
          </Animated.View>
        </View>
      ) : (
        <Animated.View style={[styles.barRow, { opacity: rowOpacity }]}>
          <View style={styles.barLabelRow}>
            <Text style={styles.barLabel} testID="daily-goal-label">
              {t('streak.today', { stars, goal: view.goal })}
            </Text>
            <Animated.Text style={[styles.star, { transform: [{ scale: starPop }] }]}>★</Animated.Text>
          </View>
          <View style={styles.track} testID="daily-goal-track">
            <Animated.View
              style={[
                styles.fill,
                {
                  width: fill.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            />
          </View>
          <View style={styles.barStreak}>
            <Text style={[styles.fireSmall, view.streak === 0 ? styles.fireIdle : null]}>{FIRE}</Text>
            <Text style={styles.barStreakCount} testID="daily-goal-streak">
              {view.streak}
            </Text>
          </View>
        </Animated.View>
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
  barRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
