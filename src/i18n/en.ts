/**
 * English dictionary: the source of truth for the translation key contract.
 *
 * Every other language dictionary must implement exactly these keys, which the
 * `TranslationDictionary` type enforces at compile time.
 */
export const en = {
  'common.loading': 'Loading…',
  'common.back': 'Back',
  'common.modes': 'Modes',
  'common.levels': 'Levels',
  'common.next': 'Next',
  'common.home': 'Home',
  'common.cancel': 'Cancel',
  'common.restart': 'Restart',
  'common.stars': '{stars} / 3 stars',
  'common.placed': '{count} placed',
  'common.progress': '{current} of {total}',

  'app.name': 'Rectuzzle',
  'app.loadingClassic': 'Loading Classic…',
  'game.levelTitle': 'Level {number}',
  'game.skip': 'Skip Level',
  'game.skipA11y': 'Skip this level by watching an ad',
  'game.skipHint': 'Watch a short ad to complete this level with one star.',
  'game.skipLoading': 'Loading ad…',
  'game.skipUnavailable': 'Couldn\u2019t load the video. Check your internet connection and try again.',
  'ads.videoNote': '\u25B6 plays a short sponsored video',
  'game.skipDismissed': 'Watch the whole ad to skip this level.',
  'game.hint': 'Hint',
  'game.hintCount': 'Hint ({count})',
  'game.hintGet': '+{count} Hints',
  'game.hintA11y': 'Use a hint. {count} left.',
  'game.hintGetA11y': 'Watch an ad to get {count} hints',
  'game.hintHint': 'Places one rectangle in its correct spot.',
  'game.hintDismissed': 'Watch the whole ad to get hints.',
  'brand.subtitle': 'Rectangle Puzzle',

  'mode.title': 'Choose a mode',
  'mode.settings.a11yLabel': 'Settings',
  'mode.settings.a11yHint': 'Opens feedback, accessibility and tutorial settings.',
  'mode.stats.a11yLabel': 'Statistics',
  'mode.stats.a11yHint': 'Opens your solved levels, stars and best times.',
  'mode.classic.title': 'Classic',
  'mode.classic.badge': 'No timer',
  'mode.classic.description': '{count} Levels · No Timer',
  'mode.classic.meta': 'Take your time',
  'mode.classic.cta': 'Play →',
  'mode.classic.a11yLabel': 'Classic. {count} levels, no timer.',
  'mode.classic.a11yHint': 'Starts the untimed Classic mode.',
  'mode.endless.title': 'Endless Series',
  'mode.endless.badge': 'Timed',
  'mode.endless.description': 'Solve puzzles before time runs out.',
  'mode.endless.meta': 'Beat the clock',
  'mode.endless.cta': 'Play →',
  'mode.endless.a11yLabel':
    'Endless Series. Solve as many puzzles as you can before time runs out.',
  'mode.endless.a11yHint': 'Starts a timed Endless run.',

  'levelSelect.title': 'Select a Level',
  'levelSelect.progress': '{solved} / {total} solved',
  'levelSelect.status.completed': 'completed',
  'levelSelect.status.unlocked': 'unlocked',
  'levelSelect.status.locked': 'locked',
  'levelSelect.a11yLabel': 'Level {number}, {status}',
  'levelSelect.a11yLabelBest': 'Level {number}, {status}, best rating {stars} of 3 stars',

  'classic.solved': 'Solved! Every cell is covered.',

  'endless.unavailable': 'Endless mode is unavailable.',
  'endless.puzzleMeta': 'Puzzle {number} · {width}×{height}',
  'endless.bestLabel': 'Best:',
  'endless.stat.time': 'Time',
  'endless.stat.score': 'Score',
  'endless.stat.solved': 'Solved',
  'endless.quit': 'Quit Run',
  'endless.solved': 'Solved!',
  'endless.result.timeUp': "Time's Up!",
  'endless.result.runEnded': 'Run Ended',
  'endless.result.newBest': 'New Personal Best',
  'endless.result.finalScore': 'Final score',
  'endless.result.puzzlesSolved': 'Puzzles solved',
  'endless.result.personalBest': 'Personal best',
  'endless.result.saving': 'Saving best…',
  'endless.result.saveError': 'Best score could not be saved',
  'endless.result.playAgain': 'Play Again',
  'endless.result.continue': 'Continue',
  'endless.result.continueA11y': 'Continue by watching an ad',
  'endless.result.continueHint': 'Watch a short ad to keep this run going with the next puzzle.',
  'endless.result.continuesLeft': 'Continues left: {count}',
  'endless.result.adLoading': 'Loading ad…',
  'endless.result.adUnavailable': 'Couldn\u2019t load the video. Check your internet connection and try again.',
  'endless.result.adDismissed': 'Watch the whole ad to continue.',
  'endless.best.unavailable': 'Unavailable',

  'endless.popup.title': 'Puzzle {number} Complete!',
  'endless.popup.basePoints': 'Base points',
  'endless.popup.speedBonus': 'Speed bonus',
  'endless.popup.removals': 'Removals',
  'endless.popup.removalPenalty': 'Removal penalty',
  'endless.popup.capNote': 'Maximum removal penalty applied',
  'endless.popup.puzzleScore': 'Puzzle Score',
  'endless.popup.totalRunScore': 'Total Run Score',
  'endless.popup.homeSaveError': 'Run could not be saved. Try Home again.',
  'endless.popup.puzzlesSolved': 'Puzzles Solved',
  'endless.popup.personalBest': 'Personal Best',

  'tutorial.welcome.title': 'Welcome to Classic',
  'tutorial.welcome.body':
    "Draw a rectangle around one clue. Its area must equal the clue, and rectangles cannot overlap. Let's try a 4×4 warm-up.",
  'tutorial.start': 'Start',
  'tutorial.startHint': 'Starts the five-step Classic tutorial.',
  'tutorial.skip': 'Skip tutorial',
  'tutorial.skipHint': 'Marks the tutorial complete and goes to Level Select.',
  'tutorial.complete.lead': 'You placed all five rectangles.',
  'modeIntro.classic.title': 'Classic Mode',
  'modeIntro.classic.body':
    'Solve the levels at your own pace; there is no timer. Each level gives up to 3 stars. Every rectangle you remove after placing it lowers your stars, so think before you draw. Finishing a level always earns at least 1 star.',
  'modeIntro.endless.title': 'Endless Mode',
  'modeIntro.endless.body':
    'Every puzzle has a timer: solve it before time runs out. The faster you solve, the more points you earn. Each rectangle you remove costs you -100 points.',
  'tutorial.goToLevels': 'Go to levels',
  'tutorial.goToLevelsHint': 'Leaves the tutorial and opens Level Select.',
  'tutorial.playing.title': 'Classic tutorial',
  'tutorial.step': 'Step {number} of {total}',
  'tutorial.exit': 'Exit',
  'tutorial.exitHint':
    'Leaves without completing. The tutorial will start again next time you enter Classic.',
  'tutorial.restartHint': 'Clears the tutorial board and starts this warm-up again.',
  'tutorial.skipPlayingHint':
    'Marks the tutorial complete so it will not start automatically again.',
  'tutorial.instruction.done': 'Every rectangle is placed.',
  'tutorial.instruction.1':
    'Drag around the highlighted {shape}. Its {area} is the area to cover.',
  'tutorial.instruction.2': 'Nice. Now cover the highlighted {shape}.',
  'tutorial.instruction.3': 'This {area} is a {shape}. Fit it without catching another clue.',
  'tutorial.instruction.4': 'Cover the remaining {area}.',
  'tutorial.instruction.5': 'Last one: cover the remaining {area}.',
  'tutorial.shape.square': '{width}×{height} square',
  'tutorial.shape.row': '{width}×1 row',
  'tutorial.shape.strip': '1×{height} strip',
  'tutorial.shape.rectangle': '{width}×{height} rectangle',
  'tutorial.endless.welcome.title': 'Welcome to Endless Series',
  'tutorial.endless.welcome.body':
    "Draw a rectangle around one clue. Its area must equal the clue, and rectangles cannot overlap. Let's try a 4×4 warm-up first. There is no timer here.",
  'tutorial.endless.startHint': 'Starts the five-step tutorial before Endless Series.',
  'tutorial.endless.skipHint': 'Marks the tutorial complete and starts Endless Series.',
  'tutorial.endless.goToGame': 'Start playing',
  'tutorial.endless.goToGameHint': 'Leaves the tutorial and starts Endless Series.',
  'tutorial.endless.playing.title': 'Endless Series tutorial',
  'tutorial.endless.exitHint':
    'Leaves without completing and starts Endless Series. The tutorial will appear again next time.',

  'completion.title': 'Level Complete!',
  'completion.nextLevel': 'Next Level',
  'completion.nextMessage': 'You can move on to the next level.',
  'completion.allMessage': 'All levels complete!',

  'stats.title': 'Statistics',
  'stats.solved': 'Levels solved',
  'stats.solved.a11y': '{count} of {total} levels solved',
  'stats.stars': 'Total stars',
  'stats.stars.a11y': '{count} of {total} stars',
  'stats.threeStars': '3-star levels',
  'stats.threeStars.a11y': '{count} levels with 3 stars',
  'stats.bestTimes': 'Best times',
  'stats.bestTimes.empty': 'Solve a level to record your first time. Skipped levels don\u2019t count.',
  'stats.boardSize': '{width}×{height}',
  'stats.bestTime.a11y': '{size}: {time}, level {level}',
  'stats.bestTime.noneA11y': '{size}: no time yet',
  'streak.chip.a11y': 'Daily streak: {count} days. Today {stars} of {goal} stars.',
  'streak.today': 'Today {stars}/{goal}',
  'streak.today.a11y': 'Daily goal: {stars} of {goal} stars today',
  'streak.goalDone': 'Daily goal done!',
  'streak.goalDone.a11y': 'Daily goal done. Streak {count} days.',
  'streak.dayCount': 'Day {count}',
  'streak.days': '{count} days',
  'streak.completion': 'Daily goal done! {count}-day streak',
  'streak.rescue.title': 'Your {count}-day streak is about to break',
  'streak.rescue.message': 'You missed the daily goal yesterday. Watch a short sponsored video to keep your streak.',
  'streak.rescue.button': 'Save Streak',
  'streak.rescue.a11y': 'Watch an ad to save your {count}-day streak',
  'streak.rescue.dismissed': 'Watch to the end to save your streak.',
  'streak.rescue.done': 'Streak saved! Collect {goal} stars today to grow it.',
  'stats.streak': 'Daily streak',
  'stats.streak.current': 'Current streak',
  'stats.streak.longest': 'Longest streak',
  'stats.streak.a11y': '{label}: {count} days',
  'stats.streak.note': 'Collect your daily Classic stars: 10 on days 1-3, 15 on days 4-7, then 20. A broken streak starts again at 10.',
  'stats.endlessBest': 'Best score',

  'settings.title': 'Settings',
  'settings.section.gameplay': 'Game Experience',
  'settings.section.language': 'Language',
  'settings.section.tutorial': 'Tutorial',
  'settings.section.app': 'App',
  'settings.section.data': 'Data Management',
  'language.label': 'Language',
  'language.system': 'System',
  'language.english': 'English',
  'language.turkish': 'Türkçe',
  'settings.language.label': 'App Language',
  'settings.language.description': 'Chooses the app language.',
  'settings.section.appearance': 'Appearance',
  'settings.theme.label': 'Theme',
  'settings.theme.description': 'Dark, light, or match your device.',
  'theme.system': 'System',
  'theme.dark': 'Dark',
  'theme.light': 'Light',
  'settings.haptics.label': 'Haptics',
  'settings.haptics.description': 'Turns touch feedback on or off.',
  'settings.reducedMotion.label': 'Reduce Motion',
  'settings.reducedMotion.description': 'Follows the device accessibility setting.',
  'settings.reducedMotion.on': 'On',
  'settings.reducedMotion.off': 'Off',
  'settings.reducedMotion.a11y': 'Reduce Motion, {value}',
  'settings.replayTutorial': 'Replay Tutorial',
  'settings.tutorialConfirmation':
    'The tutorial will start the next time you open Classic or Endless Series. Both mode explanations will show again too.',
  'settings.adPrivacy': 'Ad privacy options',
  'settings.adPrivacy.description': 'Change your ad personalization choices.',
  'settings.privacy': 'Privacy Policy',
  'settings.privacy.description': 'Opens the privacy policy in your browser.',
  'settings.privacy.hint': 'Opens the privacy policy in an external browser.',
  'settings.feedback': 'Send Feedback',
  'settings.feedback.description': 'Questions or bug reports: rectuzzle@gmail.com',
  'settings.feedback.hint': 'Opens your mail app to write to rectuzzle@gmail.com.',
  'settings.version': 'Version',
  'settings.version.description': 'App version',
  'settings.linkError': 'Could not open the link.',
  'settings.storageUnavailable':
    'Settings could not be verified; changes apply only to this session.',
  'settings.saveError': 'Changes could not be saved; they apply only to this session.',
  'settings.reset.button': 'Reset Progress',
  'settings.reset.hint':
    'Resets Classic progress, stars, best times, the daily streak, the Endless Series best score, and tutorial status.',
  'settings.reset.description':
    'Classic progress, stars, best times, the daily streak, the Endless Series best score, and tutorial status are deleted. Haptics and other settings are preserved.',
  'settings.reset.unavailable': 'Progress reset is currently unavailable.',
  'settings.reset.success': 'Progress reset.',
  'settings.reset.error': 'Progress could not be reset. Please try again.',
  'settings.reset.dialogTitle': 'Reset progress?',
  'settings.reset.dialogMessage':
    'Your Classic progress, all stars, best times, daily streak, Endless Series best score, and tutorial completion will be deleted. Haptics and other settings will be preserved. This cannot be undone.',
  'settings.reset.busy': 'Resetting…',

  'feedback.dragHint': 'Drag to draw a rectangle around a single clue.',
  'feedback.placed': 'Placed.',
  'feedback.removed': 'Rectangle removed.',
  'feedback.hintPlaced': 'Hint placed.',
  'feedback.solved': 'Solved! Every cell is covered.',
  'validation.emptyRect': 'Rectangle must cover at least one cell.',
  'validation.outOfBounds': 'Rectangle is outside the board.',
  'validation.noClue': 'Rectangle must contain exactly one clue.',
  'validation.multipleClues': 'Rectangle must contain exactly one clue (found {count}).',
  'validation.areaMismatch': 'Rectangle area must equal its clue value ({value}).',
  'validation.overlap': 'Rectangle overlaps an existing one.',
  'validation.invalidPlacement': 'That rectangle cannot be placed.',
} as const;

/** Every translatable key, derived from the English dictionary. */
export type TranslationKey = keyof typeof en;

/**
 * The exact key contract every language dictionary must satisfy. A missing or
 * misspelled key fails type checking instead of reaching the UI.
 */
export type TranslationDictionary = {
  readonly [Key in TranslationKey]: string;
};

/**
 * Registers a dictionary behind the strict key contract.
 *
 * Every language must be registered through this helper (rather than being
 * placed directly into `DICTIONARIES`, whose values allow partial records for
 * English fallback). That keeps missing or misspelled keys a compile error when
 * new dictionaries such as Turkish are added.
 */
export function defineDictionary(dictionary: TranslationDictionary): TranslationDictionary {
  return dictionary;
}
