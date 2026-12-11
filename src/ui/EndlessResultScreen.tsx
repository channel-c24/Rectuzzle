import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTranslation } from '../i18n';
import type { EndlessEndReason } from '../state/endlessRun';
import type { PersonalBest } from '../storage/personalBest';
import { Badge } from './components/Badge';
import { Button } from './components/Button';
import { formatPersonalBestValue, runEndTitle } from './endlessPresentation';
import {
  QUIT_RESULT_CONTENT_FADE_MS,
  QUIT_RESULT_CONTENT_MAX_DELAY_MS,
  QUIT_RESULT_CONTENT_STAGGER_MS,
} from './endlessQuitTransition';
import type { BestLoadStatus, RunSaveStatus } from './endlessResultState';
import { StaggerGroup } from './StaggerGroup';
import { spacing, twilightColors, typography } from './theme';
import { scaled } from './tabletScale';

export type ContinueAdStatus = 'idle' | 'loading' | 'unavailable' | 'dismissed';

/** Offered on the Time's Up screen while the run still has ad continues left. */
export interface ContinueOffer {
  readonly remaining: number;
  readonly status: ContinueAdStatus;
  readonly onContinue: () => void;
}

interface EndlessResultScreenProps {
  readonly endReason: EndlessEndReason;
  readonly score: number;
  readonly completedCount: number;
  readonly personalBest: PersonalBest | null;
  readonly loadStatus: BestLoadStatus;
  readonly saveStatus: RunSaveStatus;
  readonly isNewBest: boolean;
  readonly onPlayAgain: () => void;
  readonly onExitToModes: () => void;
  readonly continueOffer?: ContinueOffer | null;
  /**
   * Quit results reveal their body with the same staggered composition as Mode
   * Select, using the scoped result timings. Timeout results keep their
   * existing instant appearance.
   */
  readonly revealContent?: boolean;
}

interface RevealGroupProps {
  readonly reveal: boolean;
  readonly style: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}

/**
 * Reuses the Mode Select reveal structure with the scoped Quit Run timings so
 * the Run Ended body assembles in the same layered way without changing the
 * shared Mode Select behavior. Without `reveal`, children mount as a plain
 * group and no animation is started.
 */
function RevealGroup({ reveal, style, children }: RevealGroupProps) {
  if (!reveal) {
    return <View style={style}>{children}</View>;
  }

  return (
    <StaggerGroup
      style={style}
      staggerMs={QUIT_RESULT_CONTENT_STAGGER_MS}
      durationMs={QUIT_RESULT_CONTENT_FADE_MS}
      maxDelayMs={QUIT_RESULT_CONTENT_MAX_DELAY_MS}
    >
      {children}
    </StaggerGroup>
  );
}

export function EndlessResultScreen({
  endReason,
  score,
  completedCount,
  personalBest,
  loadStatus,
  saveStatus,
  isNewBest,
  onPlayAgain,
  onExitToModes,
  continueOffer = null,
  revealContent = false,
}: EndlessResultScreenProps) {
  const { t } = useTranslation();
  const showNewBest = isNewBest && saveStatus === 'saved';

  return (
    <View style={styles.screen} testID="endless-result-screen">
      <Text style={styles.title}>{runEndTitle(endReason, t)}</Text>
      <Text style={styles.subtitle}>{t('mode.endless.title')}</Text>

      {showNewBest ? (
        <Badge
          label={t('endless.result.newBest')}
          variant="success"
          testID="endless-result-new-best"
        />
      ) : null}

      <RevealGroup reveal={revealContent} style={styles.scoreGroup}>
        <View style={styles.scoreBlock}>
          <Text style={styles.scoreLabel}>{t('endless.result.finalScore')}</Text>
          <Text
            style={styles.scoreValue}
            testID="endless-result-score"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {score}
          </Text>
        </View>
      </RevealGroup>

      <RevealGroup reveal={revealContent} style={styles.statsRowOuter}>
        <View style={styles.statsRow}>
          <Stat label={t('endless.result.puzzlesSolved')} value={completedCount} />
          <Stat
            label={t('endless.result.personalBest')}
            value={formatPersonalBestValue(personalBest, loadStatus, t)}
          />
        </View>
      </RevealGroup>

      {saveStatus === 'saving' ? (
        <Text style={styles.status}>{t('endless.result.saving')}</Text>
      ) : null}
      {saveStatus === 'save-error' ? (
        <Text style={[styles.status, styles.errorStatus]}>
          {t('endless.result.saveError')}
        </Text>
      ) : null}

      <RevealGroup reveal={revealContent} style={styles.actions}>
        {continueOffer !== null ? (
          <View style={styles.continueGroup}>
            <Button
              label={
                continueOffer.status === 'loading'
                  ? t('endless.result.adLoading')
                  : t('endless.result.continue')
              }
              onPress={continueOffer.onContinue}
              disabled={continueOffer.status === 'loading'}
              variant="primary"
              accessibilityLabel={t('endless.result.continueA11y')}
              accessibilityHint={t('endless.result.continueHint')}
              leadingIcon={<AdBadge label={t('endless.result.adBadge')} />}
              style={styles.actionButton}
              testID="endless-result-continue"
            />
            <Text style={styles.continueNote} testID="endless-result-continues-left">
              {t('endless.result.continuesLeft', { count: continueOffer.remaining })}
            </Text>
            {continueOffer.status === 'unavailable' || continueOffer.status === 'dismissed' ? (
              <Text
                style={[styles.status, styles.errorStatus]}
                accessibilityLiveRegion="polite"
                testID="endless-result-ad-error"
              >
                {t(
                  continueOffer.status === 'dismissed'
                    ? 'endless.result.adDismissed'
                    : 'endless.result.adUnavailable',
                )}
              </Text>
            ) : null}
          </View>
        ) : null}
        <Button
          label={t('endless.result.playAgain')}
          onPress={onPlayAgain}
          variant={continueOffer !== null ? 'secondary' : 'primary'}
          style={styles.actionButton}
          testID="endless-result-play-again"
        />
        <Button
          label={t('common.modes')}
          onPress={onExitToModes}
          variant="secondary"
          style={styles.actionButton}
          testID="endless-result-modes"
        />
      </RevealGroup>
    </View>
  );
}

/** Small "AD" pill that marks the Continue button as ad-supported. */
function AdBadge({ label }: { readonly label: string }) {
  return (
    <View style={styles.adBadge} testID="endless-result-ad-badge">
      <Text style={styles.adBadgeIcon}>▶</Text>
      <Text style={styles.adBadgeLabel}>{label}</Text>
    </View>
  );
}

interface StatProps {
  readonly label: string;
  readonly value: string | number;
}

function Stat({ label, value }: StatProps) {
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: twilightColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
    gap: spacing.md,
  },
  title: {
    ...typography.title,
    color: twilightColors.text,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.label,
    color: twilightColors.textTertiary,
    textAlign: 'center',
  },
  scoreGroup: {
    alignItems: 'center',
  },
  scoreBlock: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  scoreLabel: {
    ...typography.label,
    color: twilightColors.textSecondary,
  },
  scoreValue: {
    ...typography.hero,
    color: twilightColors.text,
    textAlign: 'center',
  },
  statsRowOuter: {
    width: '100%',
    maxWidth: scaled(460),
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
    color: twilightColors.textTertiary,
    fontSize: scaled(11),
    lineHeight: scaled(14),
    letterSpacing: scaled(1),
  },
  statValue: {
    ...typography.heading,
    color: twilightColors.text,
    fontVariant: ['tabular-nums'],
  },
  status: {
    ...typography.caption,
    color: twilightColors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorStatus: {
    color: twilightColors.error,
  },
  actions: {
    width: '100%',
    maxWidth: scaled(320),
    gap: spacing.md,
  },
  actionButton: {
    alignSelf: 'stretch',
  },
  continueGroup: {
    gap: spacing.xs,
    alignItems: 'stretch',
  },
  continueNote: {
    ...typography.caption,
    color: twilightColors.textTertiary,
    textAlign: 'center',
  },
  adBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scaled(3),
    paddingHorizontal: scaled(6),
    paddingVertical: scaled(2),
    borderRadius: scaled(6),
    backgroundColor: '#141024',
  },
  adBadgeIcon: {
    color: '#FFC53D',
    fontSize: scaled(9),
    lineHeight: scaled(12),
  },
  adBadgeLabel: {
    color: '#FFC53D',
    fontSize: scaled(11),
    lineHeight: scaled(14),
    fontWeight: '800',
    letterSpacing: scaled(0.6),
  },
});
