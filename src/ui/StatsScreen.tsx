import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { PuzzleCatalog } from '../domain/types';
import { useTranslation } from '../i18n';
import type { ProgressState } from '../state/progress';
import type { DailyStreakView } from '../state/dailyStreak';
import { buildGameStatistics, formatSolveTime } from '../state/statistics';
import { enqueueClassicBestTimesLoad, type ClassicBestTimes } from '../storage/classicBestTimes';
import type { KeyValueStorage } from '../storage/keyValue';
import { enqueuePersonalBestLoad } from '../storage/personalBestQueue';
import { Button } from './components/Button';
import { Surface } from './components/Surface';
import { radii, spacing, typography, type ThemeColors } from './theme';
import {
  LIST_SECTION_FADE_MS,
  LIST_SECTION_MAX_DELAY_MS,
  LIST_SECTION_STAGGER_MS,
} from './screenTransitions';
import { StaggerGroup } from './StaggerGroup';
import { useThemedStyles } from './ThemeProvider';
import { scaled } from './tabletScale';

interface StatsScreenProps {
  readonly puzzles: PuzzleCatalog;
  readonly progress: Pick<ProgressState, 'completedIndices' | 'bestStarsByPuzzleId'>;
  readonly storage: KeyValueStorage;
  /** Today's streak numbers; `null` while loading or when not available. */
  readonly dailyStreak?: DailyStreakView | null;
  readonly onBack: () => void;
}

const EMPTY_VALUE = '—';

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

interface StatTileProps {
  readonly value: string;
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly gold?: boolean;
  readonly testID: string;
}

function StatTile({ value, label, accessibilityLabel, gold = false, testID }: StatTileProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Surface style={styles.tile} padding={spacing.md} testID={testID}>
      <View accessible accessibilityRole="text" accessibilityLabel={accessibilityLabel} style={styles.tileInner}>
        <View style={styles.tileValueRow}>
          {gold ? <Text style={styles.tileStar}>★</Text> : null}
          <Text style={styles.tileValue} testID={`${testID}-value`}>
            {value}
          </Text>
        </View>
        <Text style={styles.tileLabel}>{label}</Text>
      </View>
    </Surface>
  );
}

export function StatsScreen({
  puzzles,
  progress,
  storage,
  dailyStreak = null,
  onBack,
}: StatsScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const [bestTimes, setBestTimes] = useState<ClassicBestTimes>({});
  const [bestScore, setBestScore] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    enqueueClassicBestTimesLoad(storage).then(
      (times) => {
        if (active) {
          setBestTimes(times);
        }
      },
      () => {},
    );
    enqueuePersonalBestLoad(storage).promise.then(
      (best) => {
        if (active) {
          setBestScore(best.bestScore);
        }
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [storage]);

  const stats = useMemo(
    () => buildGameStatistics(puzzles, progress, bestTimes),
    [puzzles, progress, bestTimes],
  );
  const hasAnyTime = stats.bestTimesBySize.some((row) => row.bestMs !== null);

  return (
    <View style={styles.screen} testID="stats-screen">
      <Text accessibilityRole="header" style={styles.title}>
        {t('stats.title')}
      </Text>

      <ScrollView
        style={styles.scroller}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <StaggerGroup
          style={styles.sections}
          staggerMs={LIST_SECTION_STAGGER_MS}
          durationMs={LIST_SECTION_FADE_MS}
          maxDelayMs={LIST_SECTION_MAX_DELAY_MS}
        >
          <Section title={t('mode.classic.title')}>
            <View style={styles.tileRow}>
              <StatTile
                value={String(stats.solvedCount)}
                label={t('stats.solved')}
                accessibilityLabel={t('stats.solved.a11y', {
                  count: stats.solvedCount,
                  total: stats.levelCount,
                })}
                testID="stats-solved"
              />
              <StatTile
                value={String(stats.totalStars)}
                label={t('stats.stars')}
                accessibilityLabel={t('stats.stars.a11y', {
                  count: stats.totalStars,
                  total: stats.maxStars,
                })}
                gold
                testID="stats-stars"
              />
              <StatTile
                value={String(stats.threeStarCount)}
                label={t('stats.threeStars')}
                accessibilityLabel={t('stats.threeStars.a11y', { count: stats.threeStarCount })}
                testID="stats-three-stars"
              />
            </View>
          </Section>

          <Section title={t('stats.streak')}>
            <View style={styles.tileRow}>
              <StatTile
                value={`🔥 ${dailyStreak?.streak ?? 0}`}
                label={t('stats.streak.current')}
                accessibilityLabel={t('stats.streak.a11y', {
                  label: t('stats.streak.current'),
                  count: dailyStreak?.streak ?? 0,
                })}
                testID="stats-streak-current"
              />
              <StatTile
                value={String(dailyStreak?.longestStreak ?? 0)}
                label={t('stats.streak.longest')}
                accessibilityLabel={t('stats.streak.a11y', {
                  label: t('stats.streak.longest'),
                  count: dailyStreak?.longestStreak ?? 0,
                })}
                testID="stats-streak-longest"
              />
              <StatTile
                value={String(dailyStreak?.bestDayStars ?? 0)}
                label={t('stats.streak.bestDay')}
                accessibilityLabel={t('stats.streak.bestDay.a11y', {
                  count: dailyStreak?.bestDayStars ?? 0,
                })}
                gold
                testID="stats-streak-best-day"
              />
            </View>
            <Text style={styles.note} testID="stats-streak-note">
              {t('stats.streak.note')}
            </Text>
          </Section>

          <Section title={t('mode.endless.title')}>
            <Surface padding={spacing.lg} style={styles.scoreRow} testID="stats-endless-best">
              <Text style={styles.scoreLabel}>{t('stats.endlessBest')}</Text>
              <Text style={styles.scoreValue} testID="stats-endless-best-value">
                {bestScore === null || bestScore === 0 ? EMPTY_VALUE : String(bestScore)}
              </Text>
            </Surface>
          </Section>

          <Section title={t('stats.bestTimes')}>
            <Surface padding={0} style={styles.timesCard} testID="stats-best-times">
              {stats.bestTimesBySize.map((row, index) => {
                const size = t('stats.boardSize', { width: row.width, height: row.height });
                const time = row.bestMs === null ? EMPTY_VALUE : formatSolveTime(row.bestMs);
                return (
                  <View
                    key={`${row.width}x${row.height}`}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={
                      row.bestMs === null || row.levelNumber === null
                        ? t('stats.bestTime.noneA11y', { size })
                        : t('stats.bestTime.a11y', { size, time, level: row.levelNumber })
                    }
                    style={[styles.timeRow, index > 0 ? styles.timeRowDivider : null]}
                    testID={`stats-time-${row.width}x${row.height}`}
                  >
                    <Text style={styles.timeSize}>{size}</Text>
                    <Text style={styles.timeLevel}>
                      {row.levelNumber === null
                        ? ''
                        : t('game.levelTitle', { number: row.levelNumber })}
                    </Text>
                    <Text
                      style={[styles.timeValue, row.bestMs === null ? styles.timeValueEmpty : null]}
                    >
                      {time}
                    </Text>
                  </View>
                );
              })}
            </Surface>
            {hasAnyTime ? null : (
              <Text style={styles.note} testID="stats-best-times-empty">
                {t('stats.bestTimes.empty')}
              </Text>
            )}
          </Section>

        </StaggerGroup>
      </ScrollView>

      <Button
        label={t('common.back')}
        onPress={onBack}
        variant="secondary"
        style={styles.backButton}
        testID="stats-back-button"
      />
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg + spacing.xxxl,
    paddingBottom: spacing.xxxl + spacing.lg,
    gap: spacing.lg,
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  scroller: {
    flex: 1,
    width: '100%',
    maxWidth: scaled(460),
  },
  content: {
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  sections: {
    gap: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.label,
    color: c.textTertiary,
    marginLeft: spacing.sm,
  },
  tileRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
  },
  tileInner: {
    alignItems: 'center',
    gap: scaled(2),
  },
  tileValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaled(4),
  },
  tileStar: {
    fontSize: scaled(20),
    lineHeight: scaled(26),
    color: c.gold,
    textShadowColor: c.goldEdge,
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 0,
  },
  tileValue: {
    ...typography.stat,
    color: c.text,
  },
  tileLabel: {
    ...typography.caption,
    color: c.textSecondary,
    textAlign: 'center',
  },
  timesCard: {
    overflow: 'hidden',
    borderRadius: radii.xl,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + spacing.xs,
    gap: spacing.md,
  },
  timeRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.borderSubtle,
  },
  timeSize: {
    ...typography.bodyStrong,
    color: c.text,
    minWidth: scaled(64),
  },
  timeLevel: {
    ...typography.caption,
    color: c.textTertiary,
    flex: 1,
  },
  timeValue: {
    ...typography.stat,
    fontSize: scaled(18),
    lineHeight: scaled(24),
    color: c.text,
  },
  timeValueEmpty: {
    color: c.textTertiary,
  },
  note: {
    ...typography.caption,
    color: c.textTertiary,
    textAlign: 'center',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  scoreLabel: {
    ...typography.bodyStrong,
    color: c.text,
    flex: 1,
  },
  scoreValue: {
    ...typography.stat,
    color: c.primary,
  },
  backButton: {
    minWidth: scaled(160),
  },
});
