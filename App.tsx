import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { initializeAds } from './src/ads';
import { PUZZLES } from './src/data';
import { useTranslation } from './src/i18n';
import { LanguageBridge } from './src/settings/LanguageBridge';
import { SettingsProvider, useSettings } from './src/settings/SettingsProvider';
import { isLevelUnlocked } from './src/state/progress';
import { resetGameProgress } from './src/state/resetGameProgress';
import type { StarRating } from './src/state/starRating';
import { UNLOCK_ALL_LEVELS } from './src/devFlags';
import { useClassicProgress, type ClassicProgressApi } from './src/state/useClassicProgress';
import type { KeyValueStorage } from './src/storage/keyValue';
import { asyncStorageAdapter } from './src/storage/asyncStorageAdapter';
import {
  resolveClassicEntry,
  resolveEndlessEntry,
  resolvePendingClassicEntry,
} from './src/tutorial/tutorialFlow';
import { EndlessScreen } from './src/ui/EndlessScreen';
import { GameScreen } from './src/ui/GameScreen';
import { LevelSelectScreen } from './src/ui/LevelSelectScreen';
import { ModeSelectScreen } from './src/ui/ModeSelectScreen';
import { ScreenIntro } from './src/ui/ScreenIntro';
import { SettingsScreen } from './src/ui/SettingsScreen';
import { TutorialScreen, type TutorialMode } from './src/ui/TutorialScreen';
import { Button } from './src/ui/components/Button';
import { LEVEL_INTRO_MS, modeIntroTiming } from './src/ui/screenTransitions';
import { spacing, typography, type ThemeColors } from './src/ui/theme';
import { ThemeProvider, useTheme, useThemeColors, useThemedStyles } from './src/ui/ThemeProvider';

type Screen = 'modes' | 'levels' | 'game' | 'endless' | 'settings' | 'tutorial' | 'classic-entry';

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
  const { tutorialEligibility, loadStatus, completeClassicTutorial } = useSettings();
  const [screen, setScreen] = useState<Screen>('modes');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [modesVisitCount, setModesVisitCount] = useState(0);
  // Which mode opens after the first-run tutorial. Both modes share one
  // completion flag, so the tutorial appears only once, whichever mode the
  // player opens first.
  const [tutorialMode, setTutorialMode] = useState<TutorialMode>('classic');

  const selectedPuzzle = PUZZLES[selectedIndex] ?? PUZZLES[0]!;

  const handleSelectClassic = useCallback(() => {
    const destination = resolveClassicEntry(tutorialEligibility);
    if (destination === 'tutorial') {
      setTutorialMode('classic');
      setScreen('tutorial');
    } else if (destination === 'levels') {
      setScreen('levels');
    } else {
      setScreen('classic-entry');
    }
  }, [tutorialEligibility]);

  useEffect(() => {
    if (screen !== 'classic-entry') {
      return;
    }

    const destination = resolvePendingClassicEntry(tutorialEligibility, loadStatus);
    if (destination === 'tutorial') {
      setTutorialMode('classic');
      setScreen('tutorial');
    } else if (destination === 'levels') {
      setScreen('levels');
    }
  }, [loadStatus, screen, tutorialEligibility]);

  const handleSelectEndless = useCallback(() => {
    // Only a confirmed first run shows the tutorial. An unresolved settings
    // read goes straight to Endless rather than risk showing it to an
    // existing player.
    if (resolveEndlessEntry(tutorialEligibility) === 'tutorial') {
      setTutorialMode('endless');
      setScreen('tutorial');
      return;
    }
    setScreen('endless');
  }, [tutorialEligibility]);

  const handleOpenSettings = useCallback(() => {
    setScreen('settings');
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
  }, [completeClassicTutorial]);

  const tutorialDestination: Screen = tutorialMode === 'endless' ? 'endless' : 'levels';

  const handleTutorialSkipped = useCallback(() => {
    completeClassicTutorial();
    setScreen(tutorialDestination);
  }, [completeClassicTutorial, tutorialDestination]);

  const handleTutorialExit = useCallback(() => {
    setScreen(tutorialDestination);
  }, [tutorialDestination]);

  const hasNextLevel = selectedIndex < PUZZLES.length - 1;

  const handleNextLevel = useCallback(() => {
    setSelectedIndex((index) => (index + 1 < PUZZLES.length ? index + 1 : index));
  }, []);

  const handleSolved = useCallback(
    (puzzleId: string, stars: StarRating | null) => {
      if (puzzleId !== selectedPuzzle.id) {
        return;
      }
      completePuzzle(puzzleId, stars);
    },
    [completePuzzle, selectedPuzzle.id],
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
        <ScreenIntro key="settings" durationMs={LEVEL_INTRO_MS} initialScale={1}>
          <SettingsScreen
            onBack={handleBackToModes}
            classicLoadStatus={classicLoadStatus}
            onResetProgress={onResetProgress}
          />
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
          hasNextLevel={hasNextLevel}
          onNextLevel={handleNextLevel}
        />
      );
      break;
  }

  return <>{content}</>;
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

  if (loadStatus === 'loading') {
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

const CLASSIC_PROGRESS_OPTIONS = { unlockAll: UNLOCK_ALL_LEVELS };

interface ClassicAppProps {
  readonly storage: KeyValueStorage;
}

function ClassicApp({ storage }: ClassicAppProps) {
  const { progress, completePuzzle, loadStatus, resetProgress } = useClassicProgress(
    PUZZLES,
    storage,
    CLASSIC_PROGRESS_OPTIONS,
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
