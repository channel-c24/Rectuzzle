import { Modal, StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '../i18n';
import type { ScoreBreakdown } from '../state/endlessScore';
import type { PersonalBest } from '../storage/personalBest';
import { Button } from './components/Button';
import { Surface } from './components/Surface';
import { formatPersonalBestValue } from './endlessPresentation';
import type { BestLoadStatus } from './endlessResultState';
import { radii, shadows, spacing, typography, type ThemeColors } from './theme';
import { useThemedStyles } from './ThemeProvider';
import { useReducedMotion } from './useReducedMotion';
import { scaled } from './tabletScale';

interface PuzzleCompletePopupProps {
  readonly puzzleNumber: number;
  readonly scoreBreakdown: ScoreBreakdown;
  readonly runScore: number;
  readonly completedCount: number;
  readonly personalBest: PersonalBest | null;
  readonly loadStatus: BestLoadStatus;
  /**
   * True while Home is persisting the suspended run. Both actions are disabled
   * so advancing cannot race the suspension write.
   */
  readonly busy?: boolean;
  /** True when the suspension write failed and the run is still on screen. */
  readonly homeError?: boolean;
  readonly onNext: () => void;
  readonly onHome: () => void;
}

/**
 * A negative total is not a reachable scoring outcome, but the popup must never
 * render one even if a malformed breakdown reaches the UI layer.
 */
export function displayPuzzleScore(breakdown: ScoreBreakdown): number {
  return Math.max(0, breakdown.total);
}

export function formatSignedPoints(points: number): string {
  return `+${Math.max(0, points)}`;
}

export function formatRemovalPenalty(penalty: number): string {
  const safePenalty = Math.max(0, penalty);
  return safePenalty === 0 ? '0' : `-${safePenalty}`;
}

/**
 * The penalty is capped when it consumes every point available for the puzzle
 * (base + speed). A zero penalty is never treated as capped.
 */
export function isRemovalPenaltyCapped(breakdown: ScoreBreakdown): boolean {
  const earnedPoints = breakdown.basePoints + breakdown.speedBonus;
  return breakdown.removalPenalty > 0 && breakdown.removalPenalty >= earnedPoints;
}

export function PuzzleCompletePopup({
  puzzleNumber,
  scoreBreakdown,
  runScore,
  completedCount,
  personalBest,
  loadStatus,
  busy = false,
  homeError = false,
  onNext,
  onHome,
}: PuzzleCompletePopupProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const puzzleScore = displayPuzzleScore(scoreBreakdown);
  const capped = isRemovalPenaltyCapped(scoreBreakdown);
  const hasPenalty = scoreBreakdown.removalPenalty > 0;
  const reduceMotion = useReducedMotion();

  return (
    <Modal
      visible
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onHome}
    >
      <View style={styles.backdrop} testID="puzzle-complete-backdrop">
        <Surface
          padding={spacing.xxl}
          radius={radii.lg}
          style={[styles.popup, shadows.modal]}
          testID="puzzle-complete-card"
        >
          <Text style={styles.title}>
            {t('endless.popup.title', { number: puzzleNumber })}
          </Text>

          <View style={styles.breakdown}>
            <BreakdownRow
              label={t('endless.popup.basePoints')}
              value={formatSignedPoints(scoreBreakdown.basePoints)}
            />
            <BreakdownRow
              label={t('endless.popup.speedBonus')}
              value={formatSignedPoints(scoreBreakdown.speedBonus)}
            />
            <BreakdownRow
              label={t('endless.popup.removals')}
              value={scoreBreakdown.removalCount}
            />
            <BreakdownRow
              label={t('endless.popup.removalPenalty')}
              value={formatRemovalPenalty(scoreBreakdown.removalPenalty)}
              tone={hasPenalty ? 'penalty' : 'default'}
            />
            {capped ? (
              <Text style={styles.capNote}>{t('endless.popup.capNote')}</Text>
            ) : null}

            <View style={styles.divider} />

            <BreakdownRow
              label={t('endless.popup.puzzleScore')}
              value={puzzleScore}
              emphasis
            />
          </View>

          <Surface
            padding={spacing.md}
            radius={radii.md}
            style={styles.runScoreRow}
            testID="puzzle-complete-run-score"
          >
            <Text style={styles.runScoreLabel}>{t('endless.popup.totalRunScore')}</Text>
            <Text style={styles.runScoreValue}>{Math.max(0, runScore)}</Text>
          </Surface>

          <View style={styles.statsRow}>
            <Stat label={t('endless.popup.puzzlesSolved')} value={completedCount} />
            <Stat
              label={t('endless.popup.personalBest')}
              value={formatPersonalBestValue(personalBest, loadStatus, t)}
            />
          </View>

          <View style={styles.actions}>
            <Button
              label={t('common.next')}
              onPress={onNext}
              variant="primary"
              disabled={busy}
              style={styles.actionButton}
              testID="puzzle-complete-next-button"
            />
            <Button
              label={t('common.home')}
              onPress={onHome}
              variant="secondary"
              disabled={busy}
              style={styles.actionButton}
              testID="puzzle-complete-home-button"
            />
          </View>
          {homeError ? (
            <Text
              accessibilityLiveRegion="polite"
              style={styles.homeError}
              testID="puzzle-complete-home-error"
            >
              {t('endless.popup.homeSaveError')}
            </Text>
          ) : null}
        </Surface>
      </View>
    </Modal>
  );
}

interface BreakdownRowProps {
  readonly label: string;
  readonly value: string | number;
  readonly tone?: 'default' | 'penalty';
  readonly emphasis?: boolean;
}

function BreakdownRow({ label, value, tone = 'default', emphasis = false }: BreakdownRowProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.breakdownRow}>
      <Text style={[styles.breakdownLabel, emphasis ? styles.totalLabel : null]}>{label}</Text>
      <Text
        style={[
          styles.breakdownValue,
          tone === 'penalty' ? styles.penaltyValue : null,
          emphasis ? styles.totalValue : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

interface StatProps {
  readonly label: string;
  readonly value: string | number;
}

function Stat({ label, value }: StatProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text
        style={styles.statValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {value}
      </Text>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: c.modalBackdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
  },
  popup: {
    width: '100%',
    maxWidth: scaled(380),
    gap: spacing.lg,
  },
  title: {
    ...typography.title,
    color: c.text,
    textAlign: 'center',
  },
  breakdown: {
    gap: spacing.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  breakdownLabel: {
    ...typography.caption,
    color: c.textSecondary,
    fontWeight: '600',
  },
  breakdownValue: {
    ...typography.body,
    color: c.text,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  penaltyValue: {
    color: c.error,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: c.borderSubtle,
    marginVertical: scaled(2),
  },
  totalLabel: {
    ...typography.label,
    color: c.text,
  },
  totalValue: {
    ...typography.stat,
    color: c.text,
  },
  capNote: {
    ...typography.caption,
    color: c.error,
    fontWeight: '600',
    textAlign: 'right',
  },
  runScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: c.surfaceSunken,
  },
  runScoreLabel: {
    ...typography.label,
    color: c.textTertiary,
  },
  runScoreValue: {
    ...typography.heading,
    color: c.text,
    fontVariant: ['tabular-nums'],
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: spacing.md,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  statLabel: {
    ...typography.label,
    color: c.textTertiary,
    fontSize: scaled(11),
    lineHeight: scaled(14),
    letterSpacing: scaled(1),
  },
  statValue: {
    ...typography.heading,
    color: c.text,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  homeError: {
    ...typography.caption,
    color: c.error,
    fontWeight: '600',
    textAlign: 'center',
  },
  actionButton: {
    flex: 1,
  },
});
