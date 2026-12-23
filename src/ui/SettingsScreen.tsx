import { useEffect, useState, type ReactNode } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { isAdPrivacyOptionsRequired, showAdPrivacyOptions } from '../ads';
import { APP_VERSION } from '../appInfo';
import { useTranslation } from '../i18n';
import { useSettings } from '../settings/SettingsProvider';
import type { ClassicProgressLoadStatus } from '../state/useClassicProgress';
import type { NotificationCenter } from '../notifications/notificationCenter';
import { useNotificationCenter } from '../notifications/useStreakNotifications';
import { Button } from './components/Button';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LanguageSelector } from './components/LanguageSelector';
import { ThemeSelector } from './components/ThemeSelector';
import { SettingRow } from './components/SettingRow';
import { EXTERNAL_LINKS, localizedPrivacyPolicyUrl } from './externalLinks';
import { spacing, typography, type ThemeColors } from './theme';
import {
  LIST_SECTION_FADE_MS,
  LIST_SECTION_MAX_DELAY_MS,
  LIST_SECTION_STAGGER_MS,
} from './screenTransitions';
import { StaggerGroup } from './StaggerGroup';
import { useTheme, useThemeColors, useThemedStyles } from './ThemeProvider';
import { useReducedMotion } from './useReducedMotion';
import { scaled } from './tabletScale';

interface SettingsScreenProps {
  readonly onBack: () => void;
  readonly classicLoadStatus: ClassicProgressLoadStatus;
  readonly onResetProgress: () => Promise<void>;
  /** Streak reminders; the row is hidden without it (and on the web). */
  readonly notificationCenter?: NotificationCenter | null;
}

interface SettingsSectionProps {
  readonly title: string;
  readonly children: ReactNode;
}

type ResetStatus = 'idle' | 'resetting' | 'success' | 'error';

function SettingsSection({ title, children }: SettingsSectionProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={styles.sectionRows}>{children}</View>
    </View>
  );
}

interface NotificationsRowProps {
  readonly center: NotificationCenter;
  readonly disabled: boolean;
}

function NotificationsRow({ center, disabled }: NotificationsRowProps) {
  const colors = useThemeColors();
  const { name: themeName } = useTheme();
  const { t } = useTranslation();
  const state = useNotificationCenter(center);
  const blocked = state.loaded && state.prefs.enabled && state.permission === 'denied';
  const on = state.prefs.enabled && state.permission === 'granted';

  return (
    <SettingRow
      label={t('settings.notifications.label')}
      description={t(blocked ? 'settings.notifications.blocked' : 'settings.notifications.description')}
      testID="settings-notifications-row"
      onPress={blocked ? () => void center.openSystemSettings() : undefined}
      control={
        <Switch
          accessibilityLabel={t('settings.notifications.label')}
          disabled={disabled || !state.loaded}
          hitSlop={8}
          onValueChange={(value) => void center.setEnabled(value)}
          testID="settings-notifications-switch"
          trackColor={{
            false: colors.borderStrong,
            true: colors.primary,
          }}
          thumbColor={themeName === 'light' ? colors.surface : colors.text}
          ios_backgroundColor={colors.borderStrong}
          value={on}
        />
      }
    />
  );
}

export function SettingsScreen({
  onBack,
  classicLoadStatus,
  onResetProgress,
  notificationCenter = null,
}: SettingsScreenProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const { name: themeName } = useTheme();
  const { t, language } = useTranslation();
  const {
    settings,
    loadStatus,
    saveStatus,
    setHapticsEnabled,
    setLanguage,
    setTheme,
    resetClassicTutorial,
  } = useSettings();
  const reduceMotion = useReducedMotion();
  const [showTutorialConfirmation, setShowTutorialConfirmation] = useState(false);
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [resetStatus, setResetStatus] = useState<ResetStatus>('idle');
  // Store a status, not localized text, so a visible error re-renders in the
  // active language when the preference changes.
  const [hasLinkError, setHasLinkError] = useState(false);
  // Only regions that legally require it (EU/UK etc.) get the ad consent row.
  const [showAdPrivacyRow, setShowAdPrivacyRow] = useState(false);

  useEffect(() => {
    let active = true;
    void isAdPrivacyOptionsRequired().then(
      (required) => {
        if (active) {
          setShowAdPrivacyRow(required);
        }
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);

  const reducedMotionLabel = t(
    reduceMotion ? 'settings.reducedMotion.on' : 'settings.reducedMotion.off',
  );
  const isResetting = resetStatus === 'resetting';
  const resetReady = loadStatus === 'ready' && classicLoadStatus === 'ready';
  const privacyPolicyUrl = localizedPrivacyPolicyUrl(
    EXTERNAL_LINKS.privacyPolicyUrl,
    language,
  );
  const feedbackUrl = EXTERNAL_LINKS.feedbackUrl;

  function handleReplayTutorial(): void {
    resetClassicTutorial();
    setShowTutorialConfirmation(true);
  }

  function handleOpenResetDialog(): void {
    if (!resetReady || isResetting) {
      return;
    }
    setResetStatus('idle');
    setShowResetDialog(true);
  }

  function handleCancelReset(): void {
    if (isResetting) {
      return;
    }
    setShowResetDialog(false);
  }

  async function handleConfirmReset(): Promise<void> {
    if (!resetReady || isResetting) {
      return;
    }

    setResetStatus('resetting');
    try {
      await onResetProgress();
      setShowResetDialog(false);
      setShowTutorialConfirmation(false);
      setResetStatus('success');
    } catch {
      setShowResetDialog(false);
      setResetStatus('error');
    }
  }

  async function openExternalLink(url: string | null): Promise<void> {
    if (url === null) {
      return;
    }
    try {
      await Linking.openURL(url);
      setHasLinkError(false);
    } catch {
      setHasLinkError(true);
    }
  }

  return (
    <View style={styles.screen} testID="settings-screen">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('settings.title')}
        </Text>
      </View>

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
          {loadStatus === 'unavailable' ? (
            <Text
              accessibilityLiveRegion="polite"
              style={styles.storageWarning}
              testID="settings-storage-warning"
            >
              {t('settings.storageUnavailable')}
            </Text>
          ) : saveStatus === 'error' ? (
            <Text
              accessibilityLiveRegion="polite"
              style={styles.storageWarning}
              testID="settings-save-warning"
            >
              {t('settings.saveError')}
            </Text>
          ) : null}

          <SettingsSection title={t('settings.section.gameplay')}>
            <SettingRow
              label={t('settings.haptics.label')}
              description={t('settings.haptics.description')}
              testID="settings-haptics-row"
              control={
                <Switch
                  accessibilityLabel={t('settings.haptics.label')}
                  disabled={isResetting}
                  hitSlop={8}
                  onValueChange={setHapticsEnabled}
                  testID="settings-haptics-switch"
                  trackColor={{
                    false: colors.borderStrong,
                    true: colors.primary,
                  }}
                  thumbColor={themeName === 'light' ? colors.surface : colors.text}
                  ios_backgroundColor={colors.borderStrong}
                  value={settings.hapticsEnabled}
                />
              }
            />
            {notificationCenter !== null && notificationCenter.get().supported ? (
              <NotificationsRow center={notificationCenter} disabled={isResetting} />
            ) : null}
            <SettingRow
              label={t('settings.reducedMotion.label')}
              description={t('settings.reducedMotion.description')}
              testID="settings-reduced-motion-row"
              control={
                <Text
                  accessibilityLabel={t('settings.reducedMotion.a11y', {
                    value: reducedMotionLabel,
                  })}
                  style={styles.valueText}
                  testID="settings-reduced-motion-value"
                >
                  {reducedMotionLabel}
                </Text>
              }
            />
          </SettingsSection>

          <SettingsSection title={t('settings.section.language')}>
            <SettingRow
              label={t('settings.language.label')}
              description={t('settings.language.description')}
              testID="settings-language-row"
              control={
                <LanguageSelector
                  value={settings.language}
                  onChange={setLanguage}
                  disabled={isResetting}
                />
              }
            />
          </SettingsSection>

          <SettingsSection title={t('settings.section.appearance')}>
            <SettingRow
              label={t('settings.theme.label')}
              description={t('settings.theme.description')}
              testID="settings-theme-row"
              control={
                <ThemeSelector
                  value={settings.theme}
                  onChange={setTheme}
                  disabled={isResetting}
                />
              }
            />
          </SettingsSection>

          <SettingsSection title={t('settings.section.tutorial')}>
            <Button
              label={t('settings.replayTutorial')}
              onPress={handleReplayTutorial}
              disabled={isResetting}
              variant="secondary"
              style={styles.tutorialButton}
              testID="settings-replay-tutorial-button"
            />
            {showTutorialConfirmation ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.confirmation}
                testID="settings-tutorial-confirmation"
              >
                {t('settings.tutorialConfirmation')}
              </Text>
            ) : null}
          </SettingsSection>

          <SettingsSection title={t('settings.section.app')}>
            {showAdPrivacyRow ? (
              <SettingRow
                label={t('settings.adPrivacy')}
                description={t('settings.adPrivacy.description')}
                testID="settings-ad-privacy-row"
                onPress={() => {
                  void showAdPrivacyOptions().catch(() => {});
                }}
                control={<Text style={styles.linkChevron}>›</Text>}
              />
            ) : null}
            {privacyPolicyUrl === null ? null : (
              <SettingRow
                label={t('settings.privacy')}
                description={t('settings.privacy.description')}
                testID="settings-privacy-row"
                onPress={() => {
                  void openExternalLink(privacyPolicyUrl);
                }}
                accessibilityHint={t('settings.privacy.hint')}
                control={<Text style={styles.linkChevron}>›</Text>}
              />
            )}
            {feedbackUrl === null ? null : (
              <SettingRow
                label={t('settings.feedback')}
                description={t('settings.feedback.description')}
                testID="settings-feedback-row"
                onPress={() => {
                  void openExternalLink(feedbackUrl);
                }}
                accessibilityHint={t('settings.feedback.hint')}
                control={<Text style={styles.linkChevron}>›</Text>}
              />
            )}
            <SettingRow
              label={t('settings.version')}
              description={t('settings.version.description')}
              testID="settings-version-row"
              control={
                <Text style={styles.valueText} testID="settings-version-value">
                  {APP_VERSION}
                </Text>
              }
            />
            {hasLinkError ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.statusError}
                testID="settings-link-error"
              >
                {t('settings.linkError')}
              </Text>
            ) : null}
          </SettingsSection>

          <SettingsSection title={t('settings.section.data')}>
            <Button
              label={t('settings.reset.button')}
              onPress={handleOpenResetDialog}
              disabled={!resetReady || isResetting}
              variant="destructive"
              style={styles.resetButton}
              accessibilityHint={t('settings.reset.hint')}
              testID="settings-reset-button"
            />
            <Text style={styles.resetDescription}>{t('settings.reset.description')}</Text>
            {!resetReady ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.resetUnavailable}
                testID="settings-reset-unavailable"
              >
                {t('settings.reset.unavailable')}
              </Text>
            ) : null}
            {resetStatus === 'success' ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.statusSuccess}
                testID="settings-reset-success"
              >
                {t('settings.reset.success')}
              </Text>
            ) : null}
            {resetStatus === 'error' ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.statusError}
                testID="settings-reset-error"
              >
                {t('settings.reset.error')}
              </Text>
            ) : null}
          </SettingsSection>
        </StaggerGroup>
      </ScrollView>

      <Button
        label={t('common.back')}
        onPress={onBack}
        variant="secondary"
        style={styles.backButton}
        testID="settings-back-button"
      />

      <ConfirmDialog
        visible={showResetDialog}
        title={t('settings.reset.dialogTitle')}
        message={t('settings.reset.dialogMessage')}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('settings.reset.button')}
        busyLabel={t('settings.reset.busy')}
        busy={isResetting}
        destructive
        onCancel={handleCancelReset}
        onConfirm={() => {
          void handleConfirmReset();
        }}
        testID="settings-reset-dialog"
        cancelTestID="settings-reset-cancel-button"
        confirmTestID="settings-reset-confirm-button"
      />
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg + spacing.xxxl,
    paddingBottom: spacing.xxxl + spacing.lg,
    gap: spacing.lg,
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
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
  storageWarning: {
    ...typography.caption,
    color: c.error,
    textAlign: 'center',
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
  sectionRows: {
    gap: spacing.sm,
  },
  valueText: {
    ...typography.bodyStrong,
    color: c.textSecondary,
  },
  linkChevron: {
    ...typography.heading,
    color: c.textTertiary,
  },
  tutorialButton: {
    alignSelf: 'stretch',
  },
  confirmation: {
    ...typography.caption,
    color: c.success,
    textAlign: 'center',
  },
  resetButton: {
    alignSelf: 'stretch',
  },
  resetDescription: {
    ...typography.caption,
    color: c.textTertiary,
    textAlign: 'center',
  },
  resetUnavailable: {
    ...typography.caption,
    color: c.warning,
    textAlign: 'center',
  },
  statusSuccess: {
    ...typography.caption,
    color: c.success,
    textAlign: 'center',
  },
  statusError: {
    ...typography.caption,
    color: c.error,
    textAlign: 'center',
  },
  backButton: {
    minWidth: scaled(160),
  },
});
