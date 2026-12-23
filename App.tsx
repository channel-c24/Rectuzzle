import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';

import { ADS_SUPPORTED, initializeAds, streakRescueRewardedAd } from './src/ads';
import { PUZZLES } from './src/data';
import { useTranslation } from './src/i18n';
import { LanguageBridge } from './src/settings/LanguageBridge';
import { SettingsProvider, useSettings } from './src/settings/SettingsProvider';
import { isLevelUnlocked } from './src/state/progress';
import { resetGameProgress } from './src/state/resetGameProgress';
import type { StarRating } from './src/state/starRating';
import { useClassicProgress, type ClassicProgressApi } from './src/state/useClassicProgress';
import type { KeyValueStorage } from './src/storage/keyValue';
import { asyncStorageAdapter } from './src/storage/asyncStorageAdapter';
import { hintWalletFor } from './src/state/hintWallet';
import { newStarsForSolve } from './src/state/dailyStreak';
import { dailyStreakFor, useDailyStreak } from './src/state/useDailyStreak';
import type { RescueStatus } from './src/ui/components/DailyStreak';
import { reviewPrompterFor } from './src/review/reviewPrompt';
import { shouldOfferNotifications } from './src/notifications/notificationCenter';
import { nextUnsolvedLevel } from './src/notifications/notificationPlan';
import {
  notificationCenterFor,
  useNotificationCenter,
  useStreakNotificationSync,
} from './src/notifications/useStreakNotifications';
import { NotificationPrompt } from './src/ui/components/NotificationPrompt';
import {
  resolveClassicEntry,
  resolveEndlessEntry,
  resolvePendingClassicEntry,
} from './src/tutorial/tutorialFlow';
import { EndlessScreen } from './src/ui/EndlessScreen';
import { GameScreen } from './src/ui/GameScreen';
import { LevelSelectScreen } from './src/ui/LevelSelectScreen';
import { ModeIntroScreen } from './src/ui/ModeIntroScreen';
import { ModeSelectScreen } from './src/ui/ModeSelectScreen';
import { ScreenIntro } from './src/ui/ScreenIntro';
import { SettingsScreen } from './src/ui/SettingsScreen';
import { StatsScreen } from './src/ui/StatsScreen';
import { enqueueClassicBestTimeRecord } from './src/storage/classicBestTimes';
import { TutorialScreen, type TutorialMode } from './src/ui/TutorialScreen';
import { useWidgetSync } from './src/widget/useWidgetSync';
import { levelNumberFromWidgetUrl } from './src/widget/widgetSnapshot';
import { Button } from './src/ui/components/Button';
import { FONT_ASSETS } from './src/ui/fonts';
import {
  LEVEL_INTRO_MS,
  LIST_SCREEN_START_SCALE,
  modeIntroTiming,
} from './src/ui/screenTransitions';
import { spacing, typography, type ThemeColors } from './src/ui/theme';
import { ThemeProvider, useTheme, useThemeColors, useThemedStyles } from './src/ui/ThemeProvider';

type Screen =
  | 'modes'
  | 'levels'
  | 'game'
  | 'endless'
  | 'settings'
  | 'stats'
  | 'tutorial'
  | 'classic-entry'
  | 'mode-intro';

interface AppNavigatorProps {
  readonly progress: ClassicProgressApi['progress'];
  readonly completePuzzle: ClassicProgressApi['completePuzzle'];
  readonly classicLoadStatus: ClassicProgressApi['loadStatus'];
  readonly onResetProgress: () => Promise<void>;
  readonly storage: KeyValueStorage;
}

export function AppNavigator({
  progress,
  completePuzzle,
  classicLoadStatus,
  onResetProgress,
  storage,
}: AppNavigatorProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const { t } = useTranslation();
  const {
    settings,
    tutorialEligibility,
    loadStatus,
    completeClassicTutorial,
    markModeIntroSeen,
  } = useSettings();
  const [screen, setScreen] = useState<Screen>('modes');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [modesVisitCount, setModesVisitCount] = useState(0);
  // Which mode opens after the first-run tutorial. Both modes share one
  // completion flag, so the tutorial appears only once, whichever mode the
  // player opens first.
  const [tutorialMode, setTutorialMode] = useState<TutorialMode>('classic');
  // The mode whose explanation screen is open. The tutorial ends with the
  // explanation of the mode it was started from; the other mode shows its own
  // explanation the first time the player opens it.
  const [introMode, setIntroMode] = useState<TutorialMode>('classic');

  // Shown only once settings are read, so an unresolved read never shows the
  // explanation to a player who has already seen it.
  const shouldShowModeIntro = useCallback(
    (mode: TutorialMode) => loadStatus === 'ready' && !settings.seenModeIntros[mode],
    [loadStatus, settings.seenModeIntros],
  );

  const openModeOrIntro = useCallback(
    (mode: TutorialMode) => {
      if (shouldShowModeIntro(mode)) {
        setIntroMode(mode);
        setScreen('mode-intro');
        return;
      }
      setScreen(mode === 'endless' ? 'endless' : 'levels');
    },
    [shouldShowModeIntro],
  );

  const selectedPuzzle = PUZZLES[selectedIndex] ?? PUZZLES[0]!;

  const handleSelectClassic = useCallback(() => {
    const destination = resolveClassicEntry(tutorialEligibility);
    if (destination === 'tutorial') {
      setTutorialMode('classic');
      setScreen('tutorial');
    } else if (destination === 'levels') {
      openModeOrIntro('classic');
    } else {
      setScreen('classic-entry');
    }
  }, [openModeOrIntro, tutorialEligibility]);

  useEffect(() => {
    if (screen !== 'classic-entry') {
      return;
    }

    const destination = resolvePendingClassicEntry(tutorialEligibility, loadStatus);
    if (destination === 'tutorial') {
      setTutorialMode('classic');
      setScreen('tutorial');
    } else if (destination === 'levels') {
      openModeOrIntro('classic');
    }
  }, [loadStatus, openModeOrIntro, screen, tutorialEligibility]);

  const handleSelectEndless = useCallback(() => {
    // Only a confirmed first run shows the tutorial. An unresolved settings
    // read goes straight to Endless rather than risk showing it to an
    // existing player.
    if (resolveEndlessEntry(tutorialEligibility) === 'tutorial') {
      setTutorialMode('endless');
      setScreen('tutorial');
      return;
    }
    openModeOrIntro('endless');
  }, [openModeOrIntro, tutorialEligibility]);

  const handleOpenSettings = useCallback(() => {
    setScreen('settings');
  }, []);

  const handleOpenStats = useCallback(() => {
    setScreen('stats');
  }, []);

  const handleBackToModes = useCallback(() => {
    setModesVisitCount((count) => count + 1);
    setScreen('modes');
  }, []);

  const handleSelectLevel = useCallback(
    (index: number) => {
      if (!isLevelUnlocked(progress, index)) {
        return;
      }
      setSelectedIndex(index);
      setScreen('game');
    },
    [progress],
  );

  const handleExit = useCallback(() => {
    setScreen('levels');
  }, []);

  const handleTutorialCompleted = useCallback(() => {
    completeClassicTutorial();
    // The completion card is this mode's explanation screen.
    markModeIntroSeen(tutorialMode);
  }, [completeClassicTutorial, markModeIntroSeen, tutorialMode]);

  const tutorialDestination: Screen = tutorialMode === 'endless' ? 'endless' : 'levels';

  const handleTutorialSkipped = useCallback(() => {
    completeClassicTutorial();
    // Skipping the tutorial also skips this mode's explanation. The other
    // mode still shows its own the first time it is opened.
    markModeIntroSeen(tutorialMode);
    setScreen(tutorialDestination);
  }, [completeClassicTutorial, markModeIntroSeen, tutorialDestination, tutorialMode]);

  const handleModeIntroContinue = useCallback(() => {
    markModeIntroSeen(introMode);
    setScreen(introMode === 'endless' ? 'endless' : 'levels');
  }, [introMode, markModeIntroSeen]);

  const handleTutorialExit = useCallback(() => {
    setScreen(tutorialDestination);
  }, [tutorialDestination]);

  const hasNextLevel = selectedIndex < PUZZLES.length - 1;

  const handleNextLevel = useCallback(() => {
    setSelectedIndex((index) => (index + 1 < PUZZLES.length ? index + 1 : index));
  }, []);

  const dailyStreak = dailyStreakFor(storage);
  const dailyStreakView = useDailyStreak(dailyStreak);

  useWidgetSync({
    streakStore: dailyStreak,
    progress,
    progressReady: classicLoadStatus === 'ready',
    puzzles: PUZZLES,
    theme: settings.theme,
  });

  // The medium widget opens its level with rectuzzle://level/<number>.
  const [widgetLevel, setWidgetLevel] = useState<number | null>(null);
  useEffect(() => {
    const open = (url: string | null | undefined) => {
      const number = levelNumberFromWidgetUrl(url);
      if (number !== null) {
        setWidgetLevel(number);
      }
    };
    Linking.getInitialURL().then(open, () => {});
    const subscription = Linking.addEventListener('url', ({ url }) => open(url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (widgetLevel === null || loadStatus === 'loading' || classicLoadStatus === 'loading') {
      return;
    }
    setWidgetLevel(null);
    const index = widgetLevel - 1;
    // A first-time player still sees the tutorial and the Classic intro first.
    if (
      resolveClassicEntry(tutorialEligibility) !== 'levels' ||
      shouldShowModeIntro('classic') ||
      !isLevelUnlocked(progress, index) ||
      index >= PUZZLES.length
    ) {
      handleSelectClassic();
      return;
    }
    setSelectedIndex(index);
    setScreen('game');
  }, [
    classicLoadStatus,
    handleSelectClassic,
    loadStatus,
    progress,
    shouldShowModeIntro,
    tutorialEligibility,
    widgetLevel,
  ]);
  // Read at call time so the daily count always compares with the stars the
  // level had just before this solve.
  const bestStarsRef = useRef(progress.bestStarsByPuzzleId);
  bestStarsRef.current = progress.bestStarsByPuzzleId;

  const handleSolved = useCallback(
    (puzzleId: string, stars: StarRating | null) => {
      if (puzzleId !== selectedPuzzle.id) {
        return;
      }
      // Only stars the level did not already have count toward today's goal
      // (a level skipped with an ad counts its one star the same way).
      const newStars = newStarsForSolve(bestStarsRef.current[puzzleId], stars);
      bestStarsRef.current = {
        ...bestStarsRef.current,
        [puzzleId]: Math.max(bestStarsRef.current[puzzleId] ?? 0, stars ?? 0) as StarRating,
      };
      completePuzzle(puzzleId, stars);
      if (newStars > 0) {
        dailyStreak.addStars(newStars).catch(() => {});
      }
    },
    [completePuzzle, dailyStreak, selectedPuzzle.id],
  );

  const [rescueStatus, setRescueStatus] = useState<RescueStatus>('idle');
  const rescueInFlightRef = useRef(false);
  const canOfferRescue = ADS_SUPPORTED && dailyStreakView !== null && dailyStreakView.canRescue;

  useEffect(() => {
    if (canOfferRescue && screen === 'modes') {
      streakRescueRewardedAd.preload();
    }
  }, [canOfferRescue, screen]);

  const handleRescueStreak = useCallback(() => {
    if (rescueInFlightRef.current || !dailyStreak.canRescue()) {
      return;
    }
    rescueInFlightRef.current = true;
    setRescueStatus('loading');
    streakRescueRewardedAd.show().then(
      (outcome) => {
        rescueInFlightRef.current = false;
        if (outcome === 'rewarded') {
          dailyStreak.rescue();
          setRescueStatus('idle');
          return;
        }
        setRescueStatus(outcome === 'dismissed' ? 'dismissed' : 'unavailable');
      },
      () => {
        rescueInFlightRef.current = false;
        setRescueStatus('unavailable');
      },
    );
  }, [dailyStreak]);

  // Streak reminders. The "Shall I remind you?" card appears once, on the
  // menus, the first time the daily goal is reached.
  const notificationCenter = notificationCenterFor(storage);
  const notificationState = useNotificationCenter(notificationCenter);
  const nextLevel = nextUnsolvedLevel(progress.completedIndices, PUZZLES.length);
  useStreakNotificationSync(notificationCenter, dailyStreak, nextLevel, t);
  const offerNotifications =
    (screen === 'modes' || screen === 'levels') &&
    dailyStreakView !== null &&
    shouldOfferNotifications(notificationState, dailyStreakView.goalMetToday);
  const handleNotificationPrompt = useCallback(
    (yes: boolean) => {
      void notificationCenter.answerPrompt(yes);
    },
    [notificationCenter],
  );

  const handleSolveTime = useCallback(
    (puzzleId: string, solveMs: number) => {
      // A statistic only: a failed write never affects play or progress.
      enqueueClassicBestTimeRecord(storage, puzzleId, solveMs).catch(() => {});
    },
    [storage],
  );

  let content: ReactNode = null;
  switch (screen) {
    case 'modes': {
      const intro = modeIntroTiming(modesVisitCount);
      content = (
        <ScreenIntro key="modes" durationMs={intro.durationMs} initialScale={intro.initialScale}>
          <ModeSelectScreen
            onSelectClassic={handleSelectClassic}
            onSelectEndless={handleSelectEndless}
            onOpenSettings={handleOpenSettings}
            onOpenStats={handleOpenStats}
            dailyStreak={dailyStreakView}
            onRescueStreak={canOfferRescue ? handleRescueStreak : undefined}
            rescueStatus={rescueStatus}
          />
        </ScreenIntro>
      );
      break;
    }
    case 'levels':
      content = (
        <ScreenIntro key="levels" durationMs={LEVEL_INTRO_MS} initialScale={1}>
          <LevelSelectScreen
            levels={PUZZLES}
            unlockedCount={progress.unlockedCount}
            completedIndices={progress.completedIndices}
            bestStarsByPuzzleId={progress.bestStarsByPuzzleId}
            onSelectLevel={handleSelectLevel}
            onBackToModes={handleBackToModes}
          />
        </ScreenIntro>
      );
      break;
    case 'endless':
      content = <EndlessScreen onExitToModes={handleBackToModes} storage={storage} />;
      break;
    case 'settings':
      content = (
        <ScreenIntro
          key="settings"
          durationMs={LEVEL_INTRO_MS}
          initialScale={LIST_SCREEN_START_SCALE}
        >
          <SettingsScreen
            onBack={handleBackToModes}
            classicLoadStatus={classicLoadStatus}
            onResetProgress={onResetProgress}
            notificationCenter={notificationCenter}
          />
        </ScreenIntro>
      );
      break;
    case 'stats':
      content = (
        <ScreenIntro
          key="stats"
          durationMs={LEVEL_INTRO_MS}
          initialScale={LIST_SCREEN_START_SCALE}
        >
          <StatsScreen
            puzzles={PUZZLES}
            progress={progress}
            storage={storage}
            dailyStreak={dailyStreakView}
            onBack={handleBackToModes}
          />
        </ScreenIntro>
      );
      break;
    case 'mode-intro':
      content = (
        <ScreenIntro key="mode-intro" durationMs={LEVEL_INTRO_MS} initialScale={1}>
          <ModeIntroScreen mode={introMode} onContinue={handleModeIntroContinue} />
        </ScreenIntro>
      );
      break;
    case 'tutorial':
      content = (
        <ScreenIntro key="tutorial" durationMs={LEVEL_INTRO_MS} initialScale={1}>
          <TutorialScreen
            mode={tutorialMode}
            onCompleted={handleTutorialCompleted}
            onExit={handleTutorialExit}
            onSkip={handleTutorialSkipped}
          />
        </ScreenIntro>
      );
      break;
    case 'classic-entry':
      content = (
        <View style={styles.classicEntry} testID="classic-entry-gate">
          <ActivityIndicator color={colors.primary} />
          <Text accessibilityLiveRegion="polite" style={styles.classicEntryText}>
            {t('app.loadingClassic')}
          </Text>
          <Button
            label={t('common.back')}
            onPress={handleBackToModes}
            testID="classic-entry-back-button"
            variant="secondary"
          />
        </View>
      );
      break;
    case 'game':
      content = (
        <GameScreen
          key={selectedPuzzle.id}
          puzzle={selectedPuzzle}
          levelNumber={PUZZLES.indexOf(selectedPuzzle) + 1}
          onExit={handleExit}
          onSolved={handleSolved}
          onSolveTime={handleSolveTime}
          hasNextLevel={hasNextLevel}
          onNextLevel={handleNextLevel}
          hintWallet={hintWalletFor(storage)}
          reviewPrompter={reviewPrompterFor(storage)}
          dailyStreak={dailyStreakView}
        />
      );
      break;
  }

  return (
    <>
      {content}
      <NotificationPrompt
        visible={offerNotifications}
        streak={dailyStreakView?.streak ?? 1}
        onAnswer={handleNotificationPrompt}
      />
    </>
  );
}

interface AppRootProps {
  /**
   * Defaults to the production AsyncStorage adapter. Tests inject an in-memory
   * adapter without changing the app's runtime wiring.
   */
  readonly storage?: KeyValueStorage;
}

/**
 * Provider shell. Settings must finish hydrating before Classic progress is
 * initialized, because a brand-new install must not look like a returning
 * player just because progress persisted its initial record.
 */
export function AppRoot({ storage = asyncStorageAdapter }: AppRootProps) {
  return (
    <SettingsProvider storage={storage}>
      <ThemeProvider>
        <ThemedStatusBar />
        <LanguageBridge>
          <AppShell storage={storage} />
        </LanguageBridge>
      </ThemeProvider>
    </SettingsProvider>
  );
}

function ThemedStatusBar() {
  const { name } = useTheme();
  return <StatusBar style={name === 'light' ? 'dark' : 'light'} />;
}

interface AppShellProps {
  readonly storage: KeyValueStorage;
}

function AppShell({ storage }: AppShellProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const { t } = useTranslation();
  const { loadStatus } = useSettings();
  // Bundled fonts load in a few milliseconds. A font error must never block
  // the game, so it falls back to the system font instead of waiting forever.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const fontsReady = fontsLoaded || fontError !== null;

  if (loadStatus === 'loading' || !fontsReady) {
    return (
      <View style={styles.classicEntry} testID="app-loading-gate">
        <ActivityIndicator color={colors.primary} />
        <Text accessibilityLiveRegion="polite" style={styles.classicEntryText}>
          {t('common.loading')}
        </Text>
      </View>
    );
  }

  return <ClassicApp storage={storage} />;
}


interface ClassicAppProps {
  readonly storage: KeyValueStorage;
}

function ClassicApp({ storage }: ClassicAppProps) {
  const { progress, completePuzzle, loadStatus, resetProgress } = useClassicProgress(
    PUZZLES,
    storage,
  );
  const { resetTutorialCompletion } = useSettings();

  const handleResetProgress = useCallback(
    () =>
      resetGameProgress({
        storage,
        resetTutorialCompletion,
        resetClassicProgress: resetProgress,
      }),
    [resetProgress, resetTutorialCompletion, storage],
  );

  return (
    <AppNavigator
      progress={progress}
      completePuzzle={completePuzzle}
      classicLoadStatus={loadStatus}
      onResetProgress={handleResetProgress}
      storage={storage}
    />
  );
}

export default function App() {
  // Ask for ad consent (EU/UK form, iOS tracking prompt) once at launch, so
  // the Endless "Continue" ad never interrupts a puzzle with a permission box.
  useEffect(() => {
    void initializeAds().catch(() => {});
  }, []);

  return <AppRoot />;
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  classicEntry: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xxl,
  },
  classicEntryText: {
    ...typography.body,
    color: c.textSecondary,
    textAlign: 'center',
  },
});
