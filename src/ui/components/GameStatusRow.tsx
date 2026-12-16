import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type DimensionValue } from 'react-native';

import { useTranslation } from '../../i18n';
import { spacing, typography, type ThemeColors } from '../theme';
import { fontFamilies } from '../fonts';
import { useThemedStyles } from '../ThemeProvider';
import { HudPanel } from './HudPanel';
import { scaled } from '../tabletScale';

export type HudTone = 'info' | 'success' | 'error';

export interface GameStatusRowProps {
  readonly placedCount: number;
  /**
   * Optional status text. When omitted, the row renders only the placed count
   * and accessory, with no empty feedback container.
   */
  readonly message?: string;
  readonly tone?: HudTone;
  readonly width: DimensionValue;
  readonly maxWidth?: number;
  readonly overlayLabel?: string;
  readonly accessory?: ReactNode;
  readonly testID?: string;
}

const toneColorsFor = (c: ThemeColors): Record<HudTone, string> => ({
  info: c.textSecondary,
  success: c.success,
  error: c.error,
});

/**
 * Shared Classic/Endless status row above the board. Presentation only; the
 * parents keep all placement, removal, penalty, and solved-state behavior.
 */
export function GameStatusRow({
  placedCount,
  message,
  tone = 'info',
  width,
  maxWidth,
  overlayLabel,
  accessory,
  testID,
}: GameStatusRowProps) {
  const styles = useThemedStyles(createStyles);
  const toneColors = useThemedStyles(toneColorsFor);
  const { t } = useTranslation();
  const showOverlay = overlayLabel !== undefined;

  return (
    <HudPanel
      style={[styles.row, { width }, maxWidth === undefined ? null : { maxWidth }]}
      testID={testID}
    >
      <Text style={styles.placedCount}>{t('common.placed', { count: placedCount })}</Text>
      {message === undefined || message === '' ? null : (
        <Text
          style={[
            styles.feedback,
            { color: toneColors[tone], opacity: showOverlay ? 0 : 1 },
          ]}
          numberOfLines={2}
        >
          {message}
        </Text>
      )}
      {accessory}
      {showOverlay ? (
        <View style={styles.penaltyOverlay} pointerEvents="none">
          <Text style={styles.penaltyNotice} accessibilityLiveRegion="polite">
            {overlayLabel}
          </Text>
        </View>
      ) : null}
    </HudPanel>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  placedCount: {
    ...typography.label,
    fontSize: scaled(14),
    color: c.textSecondary,
  },
  feedback: {
    flex: 1,
    ...typography.label,
    textAlign: 'right',
  },
  penaltyOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  penaltyNotice: {
    color: c.error,
    fontSize: scaled(16),
    fontFamily: fontFamilies.display,
  },
});
