import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';

import type { Puzzle } from '../domain/types';
import { useTranslation } from '../i18n';
import type { StarRating } from '../state/starRating';
import { Button } from './components/Button';
import { StarRating as StarRatingView } from './components/StarRating';
import { StaggerGroup } from './StaggerGroup';
import { radii, spacing, typography, type ThemeColors } from './theme';
import { fontFamilies } from './fonts';
import { useThemedStyles } from './ThemeProvider';
import { scaled } from './tabletScale';

interface LevelSelectScreenProps {
  readonly levels: readonly Puzzle[];
  readonly unlockedCount: number;
  readonly completedIndices: readonly number[];
  readonly bestStarsByPuzzleId: Readonly<Record<string, StarRating>>;
  readonly onSelectLevel: (index: number) => void;
  readonly onBackToModes: () => void;
}

export const LEVEL_TILE_STAGGER_MS = 12;
export const LEVEL_TILE_FADE_MS = 140;
export const LEVEL_TILE_MAX_DELAY_MS = 120;

/**
 * The grid always lays out three tiles per row so the viewport can show exactly
 * three complete rows (nine tiles). A flexible wrap would expose a different
 * number of tiles per device and leave partial rows after a row-based snap.
 */
export const LEVEL_GRID_COLUMNS = 3;
export const LEVEL_GRID_VISIBLE_ROWS = 3;
/** Full tile size on typical phone screens, about 11% larger than 64. */
export const LEVEL_TILE_SIZE = scaled(71);
export const LEVEL_TILE_GAP = scaled(12);

const SCREEN_HORIZONTAL_PADDING = scaled(16);
const SCREEN_VERTICAL_PADDING = scaled(24);
/**
 * Vertical space reserved for the fixed header, progress bar, Modes button,
 * the two 20px gaps and the screen padding. It only decides whether a tile can
 * reach its full size on very short windows.
 */
const LEVEL_GRID_CHROME_HEIGHT = scaled(208);

/** Visual state of one Classic level tile. */
export type LevelTileState = 'completed' | 'current' | 'available' | 'locked';

/**
 * The current level is the frontier of progression: the first unlocked level
 * that has not been completed yet. Completed levels stay completed even when
 * they are the frontier, so finishing the last level never produces a current
 * tile.
 */
export function levelTileState(
  index: number,
  unlockedCount: number,
  completedIndices: ReadonlySet<number>,
): LevelTileState {
  if (completedIndices.has(index)) {
    return 'completed';
  }
  if (!Number.isInteger(index) || index < 0 || index >= unlockedCount) {
    return 'locked';
  }
  return index === unlockedCount - 1 ? 'current' : 'available';
}

/**
 * One-based number of the next playable level.
 *
 * The runtime frontier is `unlockedCount` (the existing current tile is
 * `unlockedCount - 1`). Persisted progress can hydrate a non-contiguous set of
 * completed levels, so if the frontier itself is already completed this falls
 * back to the first incomplete unlocked level. When every unlocked level is
 * complete it returns the last unlocked level, which puts all-completed
 * progress on the final catalog level. Invalid input safely reports level 1.
 */
export function nextPlayableLevelNumber(
  unlockedCount: number,
  completedIndices: ReadonlySet<number>,
  levelCount: number,
): number {
  const total = Number.isInteger(levelCount) && levelCount >= 0 ? levelCount : 0;
  if (total === 0) {
    return 0;
  }

  const unlocked =
    Number.isInteger(unlockedCount) && unlockedCount > 0
      ? Math.min(unlockedCount, total)
      : 1;

  const frontierIndex = unlocked - 1;
  if (!completedIndices.has(frontierIndex)) {
    return unlocked;
  }

  for (let index = 0; index < unlocked; index += 1) {
    if (!completedIndices.has(index)) {
      return index + 1;
    }
  }

  return unlocked;
}

/**
 * Display-only normalization for a persisted best rating. It never awards or
 * recalculates stars; anything other than an earned 1-3 is hidden.
 */
export function normalizeBestStars(value: unknown): StarRating | null {
  return value === 1 || value === 2 || value === 3 ? value : null;
}

/**
 * Smallest tile that still fits the numeral plus the 10 px star row below it.
 * Below this the visual row is suppressed; the tile's accessibility label
 * keeps announcing the saved rating.
 */
export const LEVEL_STAR_ROW_MIN_TILE_SIZE = scaled(45);

export function shouldShowBestStarRow(
  state: LevelTileState,
  stars: StarRating | null,
  tileSize: number,
): stars is StarRating {
  return (
    state === 'completed' &&
    stars !== null &&
    Number.isFinite(tileSize) &&
    tileSize >= LEVEL_STAR_ROW_MIN_TILE_SIZE
  );
}

function safeTileSize(tileSize: number): number {
  return Number.isFinite(tileSize) && tileSize > 0 ? tileSize : LEVEL_TILE_SIZE;
}

/**
 * Largest tile that keeps three columns and three rows fully inside the
 * available space. Roomy screens cap at LEVEL_TILE_SIZE; short or narrow
 * windows shrink to the largest complete-tile layout instead of clipping.
 */
export function levelGridTileSize(availableWidth: number, availableHeight: number): number {
  const usableWidth = Number.isFinite(availableWidth) ? Math.max(0, availableWidth) : 0;
  const usableHeight = Number.isFinite(availableHeight) ? Math.max(0, availableHeight) : 0;
  const columnGaps = (LEVEL_GRID_COLUMNS - 1) * LEVEL_TILE_GAP;
  const rowGaps = (LEVEL_GRID_VISIBLE_ROWS - 1) * LEVEL_TILE_GAP;
  const widthFit = Math.floor((usableWidth - columnGaps) / LEVEL_GRID_COLUMNS);
  const heightFit = Math.floor((usableHeight - rowGaps) / LEVEL_GRID_VISIBLE_ROWS);
  const fit = Math.min(widthFit, heightFit);

  if (fit <= 0) {
    return 0;
  }

  return Math.min(LEVEL_TILE_SIZE, fit);
}

/** Distance between the top edges of two consecutive rows. */
export function levelGridRowStep(tileSize: number = LEVEL_TILE_SIZE): number {
  return safeTileSize(tileSize) + LEVEL_TILE_GAP;
}

/** Width of a full three-column row, used to size the scroller exactly. */
export function levelGridWidth(tileSize: number = LEVEL_TILE_SIZE): number {
  const size = safeTileSize(tileSize);
  return LEVEL_GRID_COLUMNS * size + (LEVEL_GRID_COLUMNS - 1) * LEVEL_TILE_GAP;
}

/** Number of rendered rows for a level count, including a partial last row. */
export function levelGridRowCount(levelCount: number): number {
  if (!Number.isFinite(levelCount) || levelCount <= 0) {
    return 0;
  }

  return Math.ceil(levelCount / LEVEL_GRID_COLUMNS);
}

/** Height of `rowCount` rows, or zero when there is nothing to show. */
export function levelGridContentHeight(
  rowCount: number,
  tileSize: number = LEVEL_TILE_SIZE,
): number {
  const rows = Number.isFinite(rowCount) ? Math.max(0, Math.floor(rowCount)) : 0;
  if (rows === 0) {
    return 0;
  }

  return rows * safeTileSize(tileSize) + (rows - 1) * LEVEL_TILE_GAP;
}

/**
 * Viewport height for the grid. It is driven by the tile metrics instead of a
 * device-specific pixel value and never grows past the content, so levels that
 * fit within three rows render without blank space or scrolling.
 */
export function levelGridViewportHeight(
  rowCount: number,
  tileSize: number = LEVEL_TILE_SIZE,
): number {
  const rows = Number.isFinite(rowCount) ? Math.max(0, Math.floor(rowCount)) : 0;
  return levelGridContentHeight(Math.min(LEVEL_GRID_VISIBLE_ROWS, rows), tileSize);
}

/**
 * Largest reachable scroll offset. Because content height minus viewport height
 * is always a whole number of row steps, the final row lands exactly on the
 * bottom edge.
 */
export function levelGridMaxScrollOffset(
  rowCount: number,
  tileSize: number = LEVEL_TILE_SIZE,
): number {
  return Math.max(
    0,
    levelGridContentHeight(rowCount, tileSize) - levelGridViewportHeight(rowCount, tileSize),
  );
}

/**
 * Zero-based row that should become the top visible row so the next playable
 * level is in view. The final window is clamped to the last complete three-row
 * window, so near the end of the catalog the next level appears in a lower row
 * rather than leaving blank space below the last real row.
 */
export function levelGridStartRow(nextLevel: number, levelCount: number): number {
  const total = Number.isInteger(levelCount) && levelCount >= 0 ? levelCount : 0;
  if (total === 0) {
    return 0;
  }

  const rawLevel = Number.isFinite(nextLevel) ? Math.floor(nextLevel) : 1;
  const level = Math.min(Math.max(rawLevel, 1), total);
  const desiredRow = Math.floor((level - 1) / LEVEL_GRID_COLUMNS);
  const rowCount = levelGridRowCount(total);
  const maxStartRow = Math.max(0, rowCount - LEVEL_GRID_VISIBLE_ROWS);

  return Math.min(desiredRow, maxStartRow);
}

/**
 * Initial scroll offset that places the next playable level's row at the top of
 * the three-row viewport. Never exceeds the reachable scroll range.
 */
export function levelGridInitialScrollOffset(
  nextLevel: number,
  levelCount: number,
  tileSize: number = LEVEL_TILE_SIZE,
): number {
  const startRow = levelGridStartRow(nextLevel, levelCount);
  const maxOffset = levelGridMaxScrollOffset(levelGridRowCount(levelCount), tileSize);

  return Math.min(startRow * levelGridRowStep(tileSize), maxOffset);
}

export interface LevelGridScrollHandle {
  readonly scrollTo?: (options: {
    readonly x?: number;
    readonly y?: number;
    readonly animated?: boolean;
  }) => void;
}

/**
 * Applies the initial row offset without animation.
 *
 * `contentOffset` positions the native view on mount; this covers
 * react-native-web (which ignores `contentOffset`) and later hydration. A
 * fresh scroll view already rests at 0, so the zero case is a no-op.
 */
export function scrollLevelGridToOffset(
  handle: LevelGridScrollHandle | null,
  offset: number,
): void {
  if (offset <= 0) {
    return;
  }

  handle?.scrollTo?.({ x: 0, y: offset, animated: false });
}

export interface LevelGridScrollProps {
  readonly snapToInterval: number;
  readonly snapToAlignment: 'start';
  readonly decelerationRate: 'fast';
  readonly scrollEnabled: boolean;
}

/**
 * Row-by-row snapping shared by iOS and Android. `snapToInterval` is a single
 * row pitch, so momentum can carry across several rows and settles on a row
 * boundary rather than jumping a whole viewport at a time.
 */
export function levelGridScrollProps(
  levelCount: number,
  tileSize: number = LEVEL_TILE_SIZE,
): LevelGridScrollProps {
  return {
    snapToInterval: levelGridRowStep(tileSize),
    snapToAlignment: 'start',
    decelerationRate: 'fast',
    scrollEnabled: levelGridMaxScrollOffset(levelGridRowCount(levelCount), tileSize) > 0,
  };
}

/**
 * Only a window of rows around the viewport is mounted, so a catalog of
 * hundreds of levels opens and scrolls as quickly as a short one. The window
 * moves in whole chunks to keep re-renders rare while scrolling.
 */
export const LEVEL_GRID_WINDOW_ROWS = 30;
export const LEVEL_GRID_WINDOW_CHUNK_ROWS = 10;

/** First mounted row for a given top visible row. */
export function levelGridWindowStartRow(topRow: number, rowCount: number): number {
  const rows = Number.isFinite(rowCount) ? Math.max(0, Math.floor(rowCount)) : 0;
  const top = Number.isFinite(topRow) ? Math.max(0, Math.floor(topRow)) : 0;
  const chunkStart =
    Math.floor(top / LEVEL_GRID_WINDOW_CHUNK_ROWS) * LEVEL_GRID_WINDOW_CHUNK_ROWS -
    LEVEL_GRID_WINDOW_CHUNK_ROWS;
  return Math.max(0, Math.min(chunkStart, rows - LEVEL_GRID_WINDOW_ROWS));
}

/** Top visible row for a vertical scroll offset. */
export function levelGridTopRowAt(offset: number, tileSize: number = LEVEL_TILE_SIZE): number {
  if (!Number.isFinite(offset) || offset <= 0) {
    return 0;
  }
  return Math.floor(offset / levelGridRowStep(tileSize));
}

/**
 * react-native-web does not map `snapToInterval`. CSS scroll snap provides the
 * same row snapping there: every tile shares its row's top edge, so aligning a
 * tile to the start also aligns the row.
 */
const webScrollSnapStyle =
  Platform.OS === 'web'
    ? ({ scrollSnapType: 'y mandatory' } as unknown as ViewStyle)
    : null;
const webTileSnapStyle =
  Platform.OS === 'web' ? ({ scrollSnapAlign: 'start' } as unknown as ViewStyle) : null;

export function LevelSelectScreen({
  levels,
  unlockedCount,
  completedIndices,
  bestStarsByPuzzleId,
  onSelectLevel,
  onBackToModes,
}: LevelSelectScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const completed = useMemo(() => new Set(completedIndices), [completedIndices]);
  const { width, height } = useWindowDimensions();
  const tileSize = levelGridTileSize(
    width - SCREEN_HORIZONTAL_PADDING * 2,
    height - LEVEL_GRID_CHROME_HEIGHT,
  );
  const rowCount = levelGridRowCount(levels.length);
  const viewportHeight = levelGridViewportHeight(rowCount, tileSize);
  const gridWidth = levelGridWidth(tileSize);
  const tileMetrics = { width: tileSize, height: tileSize };
  const progressPercent =
    levels.length === 0
      ? 0
      : Math.min(100, Math.max(0, Math.round((completed.size / levels.length) * 100)));
  const progressWidth: `${number}%` = `${progressPercent}%`;

  const nextLevel = nextPlayableLevelNumber(unlockedCount, completed, levels.length);
  const desiredOffset = levelGridInitialScrollOffset(nextLevel, levels.length, tileSize);
  const [frozenOffset, setFrozenOffset] = useState<number | null>(null);
  const effectiveOffset = frozenOffset ?? desiredOffset;
  const contentOffset = useMemo(() => ({ x: 0, y: effectiveOffset }), [effectiveOffset]);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [scrolledOffset, setScrolledOffset] = useState<number | null>(null);
  const windowStartRow = levelGridWindowStartRow(
    levelGridTopRowAt(scrolledOffset ?? effectiveOffset, tileSize),
    rowCount,
  );
  const windowStartIndex = windowStartRow * LEVEL_GRID_COLUMNS;
  const windowEndIndex = Math.min(
    levels.length,
    (windowStartRow + LEVEL_GRID_WINDOW_ROWS) * LEVEL_GRID_COLUMNS,
  );
  const windowLevels = levels.slice(windowStartIndex, windowEndIndex);
  // Empty space stands in for the rows that are not mounted, so the scroll
  // range and row positions match the full grid.
  const windowTopSpace = windowStartRow * levelGridRowStep(tileSize);
  const windowBottomSpace = Math.max(
    0,
    levelGridContentHeight(rowCount, tileSize) -
      windowTopSpace -
      levelGridContentHeight(levelGridRowCount(windowLevels.length), tileSize),
  );

  useEffect(() => {
    scrollLevelGridToOffset(scrollRef.current, effectiveOffset);
  }, [effectiveOffset]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = event.nativeEvent.contentOffset.y;
      const nextStart = levelGridWindowStartRow(levelGridTopRowAt(offset, tileSize), rowCount);
      setScrolledOffset((current) => {
        const currentStart =
          current === null
            ? null
            : levelGridWindowStartRow(levelGridTopRowAt(current, tileSize), rowCount);
        return currentStart === nextStart ? current : offset;
      });
    },
    [rowCount, tileSize],
  );

  const handleScrollBeginDrag = useCallback(() => {
    // Once the player browses manually, freeze the current position so later
    // progress or layout changes cannot yank the viewport to another row.
    setFrozenOffset((current) => current ?? desiredOffset);
  }, [desiredOffset]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('levelSelect.title')}</Text>
        <Text style={styles.subtitle}>
          {t('levelSelect.progress', { solved: completed.size, total: levels.length })}
        </Text>
        <View style={styles.progressTrack} testID="level-progress-track">
          <View
            style={[styles.progressFill, { width: progressWidth }]}
            testID="level-progress-fill"
          />
        </View>
      </View>

      <ScrollView
        {...levelGridScrollProps(levels.length, tileSize)}
        ref={scrollRef}
        contentOffset={contentOffset}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        testID="level-grid-scroller"
        style={[
          styles.scroller,
          { height: viewportHeight, width: gridWidth },
          webScrollSnapStyle,
        ]}
        contentContainerStyle={{ width: gridWidth }}
      >
        <View style={{ height: windowTopSpace }} testID="level-grid-top-space" />
        <StaggerGroup
          style={[styles.grid, { width: gridWidth }]}
          staggerMs={LEVEL_TILE_STAGGER_MS}
          durationMs={LEVEL_TILE_FADE_MS}
          maxDelayMs={LEVEL_TILE_MAX_DELAY_MS}
        >
          {windowLevels.map((puzzle, windowIndex) => {
            const index = windowStartIndex + windowIndex;
            const state = levelTileState(index, unlockedCount, completed);
            const isCompleted = state === 'completed';
            const isUnlocked = state !== 'locked';
            const status = isCompleted
              ? t('levelSelect.status.completed')
              : isUnlocked
                ? t('levelSelect.status.unlocked')
                : t('levelSelect.status.locked');
            const bestStars =
              state === 'completed'
                ? normalizeBestStars(bestStarsByPuzzleId[puzzle.id])
                : null;
            const accessibilityLabel =
              bestStars === null
                ? t('levelSelect.a11yLabel', { number: index + 1, status })
                : t('levelSelect.a11yLabelBest', {
                    number: index + 1,
                    status,
                    stars: bestStars,
                  });

            return (
              <Pressable
                key={puzzle.id}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                accessibilityState={{ disabled: !isUnlocked }}
                disabled={!isUnlocked}
                onPress={() => {
                  if (isUnlocked) {
                    onSelectLevel(index);
                  }
                }}
                testID={`level-tile-${index + 1}`}
                style={({ pressed }) => [
                  styles.tile,
                  tileMetrics,
                  state === 'completed'
                    ? styles.tileCompleted
                    : state === 'current'
                      ? styles.tileCurrent
                      : state === 'available'
                        ? styles.tileAvailable
                        : styles.tileLocked,
                  pressed && isUnlocked ? styles.tilePressed : null,
                  webTileSnapStyle,
                ]}
              >
                {state === 'current' ? (
                  <View style={styles.currentAccent} testID="level-current-accent" />
                ) : null}
                <View style={styles.tileContent}>
                  <Text
                    style={[
                      styles.tileText,
                      isCompleted ? styles.tileTextCompleted : null,
                      state === 'current' ? styles.tileTextCurrent : null,
                      state === 'locked' ? styles.tileTextLocked : null,
                    ]}
                  >
                    {index + 1}
                  </Text>
                  {shouldShowBestStarRow(state, bestStars, tileSize) ? (
                    <View
                      style={styles.tileStars}
                      testID={`level-stars-${index + 1}`}
                      accessible={false}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <StarRatingView stars={bestStars} size={scaled(10)} />
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </StaggerGroup>
        <View style={{ height: windowBottomSpace }} testID="level-grid-bottom-space" />
      </ScrollView>

      <Button
        label={t('common.modes')}
        onPress={onBackToModes}
        testID="level-modes-button"
        variant="secondary"
      />
    </View>
  );
}

const TILE_EDGE = 3;

const createStyles = (c: ThemeColors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SCREEN_HORIZONTAL_PADDING,
    paddingVertical: SCREEN_VERTICAL_PADDING,
    gap: spacing.xl,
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
  subtitle: {
    ...typography.body,
    color: c.textSecondary,
    textAlign: 'center',
  },
  progressTrack: {
    width: scaled(180),
    height: scaled(6),
    marginTop: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: c.surfaceSunken,
    borderTopWidth: 1,
    borderTopColor: c.wellShade,
    overflow: 'hidden',
  },
  progressFill: {
    height: scaled(6),
    borderRadius: radii.pill,
    backgroundColor: c.success,
  },
  scroller: {
    // ScrollView's base style grows and shrinks; pin it to the row metrics so
    // the viewport always shows exactly three rows.
    flexGrow: 0,
    flexShrink: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: LEVEL_TILE_GAP,
  },
  // Level tiles share the board's language: open levels are raised tiles
  // with a thickness edge, locked ones are recessed wells.
  tile: {
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileCompleted: {
    backgroundColor: c.surface,
    borderColor: c.borderSubtle,
    borderTopColor: c.borderStrong,
    borderBottomColor: c.surfaceEdge,
    borderBottomWidth: TILE_EDGE,
  },
  tileCurrent: {
    backgroundColor: c.primary,
    borderColor: c.primary,
    borderTopColor: c.primaryHighlight,
    borderBottomColor: c.primaryEdge,
    borderBottomWidth: TILE_EDGE + 1,
  },
  tileAvailable: {
    backgroundColor: c.surfaceRaised,
    borderColor: c.borderStrong,
    borderBottomColor: c.surfaceEdge,
    borderBottomWidth: TILE_EDGE,
  },
  tileLocked: {
    backgroundColor: c.surfaceSunken,
    borderColor: c.surfaceSunken,
    borderTopColor: c.wellShade,
    borderTopWidth: 2,
  },
  tilePressed: {
    borderBottomWidth: 1,
    transform: [{ translateY: TILE_EDGE - 1 }],
  },
  tileContent: {
    alignItems: 'center',
    gap: scaled(1),
  },
  tileStars: {
    alignItems: 'center',
  },
  currentAccent: {
    position: 'absolute',
    left: scaled(14),
    right: scaled(14),
    bottom: scaled(7),
    height: scaled(3),
    borderRadius: radii.pill,
    backgroundColor: c.primaryEdge,
  },
  tileText: {
    ...typography.heading,
    fontFamily: fontFamilies.numeral,
    color: c.text,
  },
  tileTextCompleted: {
    color: c.text,
  },
  tileTextCurrent: {
    color: c.textOnAccent,
  },
  tileTextLocked: {
    color: c.textTertiary,
  },
});
