import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { Coord, Puzzle, Rect } from '../domain/types';
import { normalizeRect, rectCells, rectsEqual } from '../domain/geometry';
import type { PlacedRect } from '../state/gameReducer';
import {
  BOARD_CORNER_RADIUS,
  TRAY_PADDING,
  cellGap,
  insetRectFrame,
  tileEdgeWidth,
  tileRadius,
  wellRadius,
} from './boardCorners';
import { tileEdgeColor, tileHighlightColor, tileInkColor } from './colorShade';
import { fontFamilies } from './fonts';
import {
  REMOVAL_REDUCED_MOTION_MS,
  removalFeedbackDurationMs,
  type RemovalEffect,
} from './endlessRemoval';
import { cellFromPoint, resolveGesture } from './gesture';
import {
  REJECTION_ANIMATION_MS,
  SUCCESS_ANIMATION_MS,
  type PlacementEffect,
} from './placementFeedback';
import { rectPalette, type ThemeColors } from './theme';
import { useThemeColors, useThemedStyles } from './ThemeProvider';

interface BoardProps {
  readonly puzzle: Puzzle;
  readonly placed: readonly PlacedRect[];
  readonly boardSize: number;
  readonly onPlaceRect: (rect: Rect) => void;
  readonly onTapCell: (coord: Coord) => void;
  readonly placementEffects?: readonly PlacementEffect[];
  readonly onPlacementEffectFinished?: (id: number) => void;
  /**
   * Endless-only removal feedback. Classic callers leave this undefined, so the
   * extra overlay and interaction guard stay completely inert.
   */
  readonly removalEffect?: RemovalEffect | null;
  readonly onRemovalEffectFinished?: (id: number) => void;
  readonly interactionDisabled?: boolean;
  /**
   * Optional static tutorial hint. Normal Classic and Endless callers leave
   * this undefined, so the outline is not rendered at all.
   */
  readonly hintRect?: Rect | null;
  /**
   * Optional identity for the entrance animation. Changing it replays the
   * entrance without remounting the board or disturbing game state. Classic
   * leaves it undefined, so its entrance runs once per Board mount.
   */
  readonly entranceKey?: string | number;
}

const BORDER = 1;
const DRAG_THRESHOLD_RATIO = 0.25;
const PREVIEW_SNAP_MS = 100;
const CLUE_FONT_RATIO = 0.44;
const MIN_CLUE_FONT_SIZE = 10;
const MAX_CLUE_FONT_SIZE = 28;

const BOARD_ENTRANCE_MS = 220;
const BOARD_ENTRANCE_START_SCALE = 0.98;
const BOARD_ENTRANCE_ROW_STAGGER_MS = 18;
const BOARD_ENTRANCE_MAX_STAGGER_MS = 120;
const BOARD_ENTRANCE_ROW_FADE_MS = 120;
const BOARD_ENTRANCE_EASING = Easing.out(Easing.quad);

/**
 * Converts a wall-clock fraction into the shared value's eased progress. This
 * keeps the row delays at their intended millisecond offsets even though the
 * board animation itself uses an ease-out curve.
 */
function boardEntranceProgressAt(timeFraction: number): number {
  const clamped = Math.max(0, Math.min(1, timeFraction));
  return BOARD_ENTRANCE_EASING(clamped);
}

/**
 * Delay before a row starts revealing. The cap keeps a future larger board from
 * turning the entrance into a long sequence.
 */
export function boardEntranceRowDelayMs(rowIndex: number): number {
  const safeIndex = Math.max(0, Math.floor(rowIndex));
  return Math.min(safeIndex * BOARD_ENTRANCE_ROW_STAGGER_MS, BOARD_ENTRANCE_MAX_STAGGER_MS);
}

export function shouldAnimateBoardEntrance(reduceMotion: boolean): boolean {
  return !reduceMotion;
}

/**
 * Total timeline length. The board fade always gets its full duration; a tall
 * board may extend the timeline just enough for the final row to finish fading.
 */
export function boardEntranceDurationMs(rowCount: number): number {
  const safeRows = Math.max(1, Math.floor(rowCount));
  const lastRowDelay = boardEntranceRowDelayMs(safeRows - 1);
  return Math.max(BOARD_ENTRANCE_MS, lastRowDelay + BOARD_ENTRANCE_ROW_FADE_MS);
}

/**
 * Local copy of the reduced-motion preference. `placementFeedback.ts` keeps its
 * own private hook and is intentionally left untouched, so the board reads the
 * same signal without editing that module.
 */
function useReducedMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    const update = (enabled: boolean) => {
      if (mounted) {
        setReduceMotion(enabled);
      }
    };

    AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

function clueFontSizeFor(cellSize: number): number {
  const scaled = cellSize * CLUE_FONT_RATIO;
  return Math.max(MIN_CLUE_FONT_SIZE, Math.min(MAX_CLUE_FONT_SIZE, scaled));
}

function isEffectRect(effect: RemovalEffect | null, rect: Rect): boolean {
  return (
    effect !== null &&
    (rectsEqual(rect, effect.rect) || (effect.alsoRects ?? []).some((other) => rectsEqual(rect, other)))
  );
}

function cellKey(coord: Coord): string {
  return `${coord.row}:${coord.col}`;
}

interface DragState {
  start: Coord | null;
  current: Coord | null;
  moved: boolean;
  startX: number;
  startY: number;
}

const IDLE_DRAG: DragState = { start: null, current: null, moved: false, startX: 0, startY: 0 };

export function Board({ puzzle, placed, boardSize, onPlaceRect, onTapCell, placementEffects = [], onPlacementEffectFinished, removalEffect = null, onRemovalEffectFinished, interactionDisabled = false, hintRect = null, entranceKey }: BoardProps) {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const innerSize = boardSize - (BORDER + TRAY_PADDING) * 2;
  // P1 keeps the existing square board container. P3 owns the true
  // rectangular aspect-ratio layout, centering and responsive measurements.
  const cellSize = innerSize / Math.max(puzzle.width, puzzle.height);
  const clueFontSize = clueFontSizeFor(cellSize);
  const gap = cellGap(cellSize);
  const edgeWidth = tileEdgeWidth(cellSize);
  const tileCorner = tileRadius(cellSize);
  const wellCorner = wellRadius(cellSize);
  const [preview, setPreview] = useState<Rect | null>(null);

  const previewLeft = useRef(new Animated.Value(0)).current;
  const previewTop = useRef(new Animated.Value(0)).current;
  const previewWidth = useRef(new Animated.Value(0)).current;
  const previewHeight = useRef(new Animated.Value(0)).current;
  const previewTargetRef = useRef<Rect | null>(null);

  const stopPreviewAnimations = useCallback(() => {
    previewLeft.stopAnimation();
    previewTop.stopAnimation();
    previewWidth.stopAnimation();
    previewHeight.stopAnimation();
  }, [previewLeft, previewTop, previewWidth, previewHeight]);

  const reduceMotion = useReducedMotion();
  const clearing = removalEffect !== null && removalEffect.kind === 'clear';
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  // A new entrance identity gets a fresh value, so the first render after an
  // Endless popup clears is already at opacity 0 instead of flashing the board.
  const entrance = useMemo(
    () => new Animated.Value(reduceMotion ? 1 : 0),
    // entranceKey is intentionally a dependency: it forces a fresh value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entranceKey, reduceMotion],
  );

  useEffect(() => {
    if (!shouldAnimateBoardEntrance(reduceMotion)) {
      entrance.setValue(1);
      return;
    }

    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: boardEntranceDurationMs(puzzle.height),
      easing: BOARD_ENTRANCE_EASING,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();

    return () => {
      animation.stop();
    };
  }, [entrance, puzzle.height, reduceMotion]);

  const entranceScale = useMemo(
    () =>
      entrance.interpolate({
        inputRange: [0, 1],
        outputRange: [BOARD_ENTRANCE_START_SCALE, 1],
      }),
    [entrance],
  );

  const animatePreviewTo = useCallback(
    (target: Rect, cs: number, animate: boolean) => {
      const frame = insetRectFrame(target, cs, 1);
      const entries: readonly (readonly [Animated.Value, number])[] = [
        [previewLeft, frame.left],
        [previewTop, frame.top],
        [previewWidth, frame.width],
        [previewHeight, frame.height],
      ];

      if (!animate || reduceMotionRef.current) {
        for (const [value, toValue] of entries) {
          value.setValue(toValue);
        }
        return;
      }

      for (const [value, toValue] of entries) {
        Animated.timing(value, {
          toValue,
          duration: PREVIEW_SNAP_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }).start();
      }
    },
    [previewLeft, previewTop, previewWidth, previewHeight],
  );

  const drag = useRef<DragState>(IDLE_DRAG);
  const callbacks = useRef({
    onPlaceRect,
    onTapCell,
    cellSize,
    width: puzzle.width,
    height: puzzle.height,
    interactionDisabled,
  });
  callbacks.current = {
    onPlaceRect,
    onTapCell,
    cellSize,
    width: puzzle.width,
    height: puzzle.height,
    interactionDisabled,
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !callbacks.current.interactionDisabled,
        onMoveShouldSetPanResponder: () => !callbacks.current.interactionDisabled,
        onPanResponderGrant: (event) => {
          if (callbacks.current.interactionDisabled) {
            drag.current = IDLE_DRAG;
            return;
          }
          const { cellSize: cs, width, height } = callbacks.current;
          const x = event.nativeEvent.locationX;
          const y = event.nativeEvent.locationY;
          const cell = cellFromPoint(x, y, cs, width, height);
          const target = normalizeRect(cell, cell);
          drag.current = { start: cell, current: cell, moved: false, startX: x, startY: y };
          previewTargetRef.current = target;
          animatePreviewTo(target, cs, false);
          setPreview(target);
        },
        onPanResponderMove: (_event, state) => {
          const active = drag.current;
          if (!active.start) {
            return;
          }
          const { cellSize: cs, width, height } = callbacks.current;
          const cell = cellFromPoint(active.startX + state.dx, active.startY + state.dy, cs, width, height);
          const threshold = cs * DRAG_THRESHOLD_RATIO;
          const moved =
            active.moved ||
            cell.row !== active.start.row ||
            cell.col !== active.start.col ||
            Math.hypot(state.dx, state.dy) > threshold;
          drag.current = { ...active, current: cell, moved };

          const target = normalizeRect(active.start, cell);
          if (previewTargetRef.current !== null && rectsEqual(previewTargetRef.current, target)) {
            return;
          }
          previewTargetRef.current = target;
          animatePreviewTo(target, cs, true);
          setPreview(target);
        },
        onPanResponderRelease: () => {
          const active = drag.current;
          drag.current = IDLE_DRAG;
          previewTargetRef.current = null;
          stopPreviewAnimations();
          setPreview(null);
          if (callbacks.current.interactionDisabled) {
            return;
          }
          if (!active.start || !active.current) {
            return;
          }
          const result = resolveGesture(active.start, active.current, active.moved);
          if (result.kind === 'tap') {
            callbacks.current.onTapCell(result.coord);
          } else {
            callbacks.current.onPlaceRect(result.rect);
          }
        },
        onPanResponderTerminate: () => {
          drag.current = IDLE_DRAG;
          previewTargetRef.current = null;
          stopPreviewAnimations();
          setPreview(null);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [animatePreviewTo, stopPreviewAnimations],
  );

  useEffect(
    () => () => {
      stopPreviewAnimations();
    },
    [stopPreviewAnimations],
  );

  const owners = useMemo(() => {
    const map = new Map<string, { colorIndex: number; rect: Rect }>();
    for (const { rect, colorIndex } of placed) {
      for (const cell of rectCells(rect)) {
        map.set(cellKey(cell), { colorIndex, rect });
      }
    }
    return map;
  }, [placed]);

  const clueValues = useMemo(() => {
    const map = new Map<string, number>();
    for (const clue of puzzle.clues) {
      map.set(cellKey(clue), clue.value);
    }
    return map;
  }, [puzzle]);

  const rowOpacities = useMemo(() => {
    const duration = boardEntranceDurationMs(puzzle.height);
    return Array.from({ length: puzzle.height }, (_, row) => {
      const startMs = boardEntranceRowDelayMs(row);
      const start = boardEntranceProgressAt(startMs / duration);
      const end = boardEntranceProgressAt(
        Math.min(1, (startMs + BOARD_ENTRANCE_ROW_FADE_MS) / duration),
      );
      return entrance.interpolate({
        inputRange: [start, end],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      });
    });
  }, [entrance, puzzle.height]);

  const rowIndices = Array.from({ length: puzzle.height }, (_, index) => index);
  const colIndices = Array.from({ length: puzzle.width }, (_, index) => index);

  return (
    <Animated.View
      testID="board-root"
      style={[
        styles.board,
        {
          width: boardSize,
          height: boardSize,
          opacity: entrance,
          transform: [{ scale: entranceScale }],
        },
      ]}
    >
      <View
        testID="board-surface"
        style={{ width: innerSize, height: innerSize }}
        {...panResponder.panHandlers}
      >
        {placed.map(({ rect, colorIndex }) => {
          const removing =
            removalEffect !== null &&
            (rectsEqual(rect, removalEffect.rect) ||
              (removalEffect.alsoRects ?? []).some((other) => rectsEqual(rect, other)));
          if (removing) {
            // The removal overlay draws this tile in red while it shakes.
            return null;
          }
          return (
            <PlacedTile
              key={`tile:${rect.row}:${rect.col}:${rect.width}:${rect.height}`}
              rect={rect}
              color={rectPalette[colorIndex % rectPalette.length]!}
              cellSize={cellSize}
              reduceMotion={reduceMotion}
            />
          );
        })}

        {rowIndices.map((row) => (
          <Animated.View
            key={row}
            style={[styles.row, { opacity: rowOpacities[row] ?? 1 }]}
            pointerEvents="none"
          >
            {colIndices.map((col) => {
              const coord: Coord = { row, col };
              const key = cellKey(coord);
              const ownedBy = owners.get(key);
              // While the board clears, the tiles are drawn by the clear
              // overlay above, so their cells already show the empty wells
              // the restart leaves behind.
              const owner =
                clearing && ownedBy !== undefined && isEffectRect(removalEffect, ownedBy.rect)
                  ? undefined
                  : ownedBy;
              const clue = clueValues.get(key);
              const ownerColor =
                owner !== undefined ? rectPalette[owner.colorIndex % rectPalette.length]! : null;
              const removing =
                removalEffect !== null &&
                owner !== undefined &&
                (rectsEqual(owner.rect, removalEffect.rect) ||
                  (removalEffect.alsoRects ?? []).some((rect) => rectsEqual(owner.rect, rect)));

              return (
                <View
                  key={col}
                  testID={`board-cell-${row}-${col}`}
                  style={[styles.cell, { width: cellSize, height: cellSize, padding: gap / 2 }]}
                >
                  {owner === undefined ? (
                    <View
                      testID={`board-well-${row}-${col}`}
                      style={[
                        styles.well,
                        { borderRadius: wellCorner },
                        clue !== undefined ? styles.clueWell : styles.emptyWell,
                      ]}
                    >
                      {clue !== undefined ? (
                        <Text
                          allowFontScaling={false}
                          style={[
                            styles.clueText,
                            {
                              fontSize: clueFontSize,
                              lineHeight: clueFontSize * 1.2,
                              color: colors.clueTextOnCell,
                            },
                          ]}
                        >
                          {clue}
                        </Text>
                      ) : null}
                    </View>
                  ) : clue !== undefined ? (
                    <Text
                      allowFontScaling={false}
                      style={[
                        styles.clueText,
                        {
                          fontSize: clueFontSize,
                          lineHeight: clueFontSize * 1.2,
                          color: removing
                            ? colors.clueTextOnFill
                            : tileInkColor(ownerColor!),
                          // Sit centred on the tile's face, above its edge.
                          marginBottom: removing ? 0 : edgeWidth,
                        },
                      ]}
                    >
                      {clue}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </Animated.View>
        ))}


        {hintRect !== null ? (
          <View
            testID="board-hint"
            pointerEvents="none"
            style={[
              styles.hint,
              insetRectFrame(hintRect, cellSize),
              { borderRadius: tileCorner },
            ]}
          />
        ) : null}

        {preview !== null ? (
          <Animated.View
            testID="board-preview"
            pointerEvents="none"
            style={[
              styles.preview,
              {
                borderRadius: tileCorner + 1,
                left: previewLeft,
                top: previewTop,
                width: previewWidth,
                height: previewHeight,
              },
            ]}
          />
        ) : null}

        {placementEffects.map((effect) => (
          <PlacementEffectOverlay
            key={effect.id}
            effect={effect}
            cellSize={cellSize}
            onFinished={onPlacementEffectFinished}
          />
        ))}

        {removalEffect !== null && clearing ? (
          <ClearBoardOverlay
            key={removalEffect.id}
            effect={removalEffect}
            placed={placed}
            clueValues={clueValues}
            cellSize={cellSize}
            reduceMotion={reduceMotion}
            onFinished={onRemovalEffectFinished}
          />
        ) : null}
        {removalEffect !== null && !clearing ? (
          <RemovalEffectOverlay
            key={removalEffect.id}
            effect={removalEffect}
            cellSize={cellSize}
            reduceMotion={reduceMotion}
            onFinished={onRemovalEffectFinished}
          />
        ) : null}
        {removalEffect !== null && !clearing
          ? (removalEffect.alsoRects ?? []).map((rect, index) => (
              <RemovalEffectOverlay
                key={`${removalEffect.id}-also-${index}`}
                effect={{ id: removalEffect.id, rect }}
                testIDSuffix={`-also-${index}`}
                cellSize={cellSize}
                reduceMotion={reduceMotion}
                onFinished={undefined}
              />
            ))
          : null}
      </View>
    </Animated.View>
  );
}

interface PlacedTileProps {
  readonly rect: Rect;
  readonly color: string;
  readonly cellSize: number;
  readonly reduceMotion: boolean;
}

const TILE_SETTLE_MS = 140;

/**
 * A placed rectangle drawn as a raised tile, like the logo pieces: flat face,
 * a light line along the top and a darker "thickness" edge below. It settles
 * in with a tiny press so placing feels physical.
 */
function PlacedTile({ rect, color, cellSize, reduceMotion }: PlacedTileProps) {
  const styles = useThemedStyles(createStyles);
  const settle = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      settle.setValue(1);
      return;
    }
    const animation = Animated.timing(settle, {
      toValue: 1,
      duration: TILE_SETTLE_MS,
      easing: Easing.out(Easing.back(2)),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [reduceMotion, settle]);

  const corner = tileRadius(cellSize);
  const scale = settle.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return (
    <Animated.View
      testID={`board-tile-${rect.row}-${rect.col}-${rect.width}x${rect.height}`}
      pointerEvents="none"
      style={[
        styles.tile,
        insetRectFrame(rect, cellSize),
        {
          backgroundColor: color,
          borderRadius: corner,
          borderBottomWidth: tileEdgeWidth(cellSize),
          borderBottomColor: tileEdgeColor(color),
          transform: [{ scale }],
        },
      ]}
    >
      <View
        style={[
          styles.tileHighlight,
          {
            borderTopLeftRadius: corner,
            borderTopRightRadius: corner,
            borderTopColor: tileHighlightColor(color),
          },
        ]}
      />
    </Animated.View>
  );
}

interface PlacementEffectOverlayProps {
  readonly effect: PlacementEffect;
  readonly cellSize: number;
  readonly onFinished: ((id: number) => void) | undefined;
}

function PlacementEffectOverlay({ effect, cellSize, onFinished }: PlacementEffectOverlayProps) {
  const styles = useThemedStyles(createStyles);
  const progress = useRef(new Animated.Value(0)).current;
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    const duration =
      effect.kind === 'accepted' ? SUCCESS_ANIMATION_MS : REJECTION_ANIMATION_MS;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });

    animation.start(({ finished }) => {
      if (!finished || finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      onFinished?.(effect.id);
    });

    return () => {
      animation.stop();
    };
  }, [effect.id, effect.kind, onFinished, progress]);

  const opacity =
    effect.kind === 'accepted'
      ? progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.5, 0.3, 0] })
      : progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  const scale =
    effect.kind === 'accepted'
      ? progress.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] })
      : progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] });

  return (
    <Animated.View
      testID={`board-effect-${effect.id}`}
      pointerEvents="none"
      style={[
        styles.effect,
        effect.kind === 'accepted' ? styles.effectAccepted : styles.effectRejected,
        insetRectFrame(effect.rect, cellSize),
        {
          borderRadius: tileRadius(cellSize),
          opacity,
          transform: [{ scale }],
        },
      ]}
    />
  );
}

/** How long one tile takes to pop away when the board clears. */
export const CLEAR_TILE_MS = 220;
/** Largest delay between two tiles' pops; many tiles share a shorter one. */
const CLEAR_STAGGER_MS = 45;
/** The whole sweep stays short however many tiles are on the board. */
const CLEAR_SWEEP_MS = 200;

/** Total length of the restart clear for `count` tiles. */
export function clearBoardDurationMs(count: number, reduceMotion: boolean): number {
  if (reduceMotion) {
    return REMOVAL_REDUCED_MOTION_MS;
  }
  return CLEAR_TILE_MS + clearStaggerMs(count) * Math.max(0, count - 1);
}

function clearStaggerMs(count: number): number {
  return count > 1 ? Math.min(CLEAR_STAGGER_MS, CLEAR_SWEEP_MS / (count - 1)) : 0;
}

interface ClearBoardOverlayProps {
  readonly effect: RemovalEffect;
  readonly placed: readonly PlacedRect[];
  readonly clueValues: ReadonlyMap<string, number>;
  readonly cellSize: number;
  readonly reduceMotion: boolean;
  readonly onFinished: ((id: number) => void) | undefined;
}

/**
 * Classic restart feedback: the placed tiles keep their colours, swell a
 * touch and shrink away in a top-left to bottom-right sweep, uncovering the
 * empty wells underneath. Reduced motion fades them together instead.
 */
function ClearBoardOverlay({
  effect,
  placed,
  clueValues,
  cellSize,
  reduceMotion,
  onFinished,
}: ClearBoardOverlayProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const finishedRef = useRef(false);

  const tiles = useMemo(
    () =>
      placed
        .filter(({ rect }) => isEffectRect(effect, rect))
        .sort((a, b) => a.rect.row + a.rect.col - (b.rect.row + b.rect.col) || a.rect.row - b.rect.row),
    [effect, placed],
  );
  const total = clearBoardDurationMs(tiles.length, reduceMotion);
  const stagger = clearStaggerMs(tiles.length);

  useEffect(() => {
    finishedRef.current = false;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: total,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => {
      if (!finished || finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      onFinished?.(effect.id);
    });
    return () => {
      animation.stop();
    };
    // The tile list is fixed for one effect id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effect.id, onFinished, progress]);

  return (
    <>
      {tiles.map(({ rect, colorIndex }, index) => {
        let opacity: Animated.AnimatedInterpolation<number> | number;
        let scale: Animated.AnimatedInterpolation<number> | number = 1;
        if (reduceMotion) {
          opacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
        } else {
          const start = (index * stagger) / total;
          const end = (index * stagger + CLEAR_TILE_MS) / total;
          const swell = start + (end - start) * 0.3;
          scale = progress.interpolate({
            inputRange: [start, swell, end],
            outputRange: [1, 1.06, 0.35],
            easing: Easing.inOut(Easing.quad),
            extrapolate: 'clamp',
          });
          opacity = progress.interpolate({
            inputRange: [start, swell, end],
            outputRange: [1, 1, 0],
            extrapolate: 'clamp',
          });
        }
        return (
          <ClearingTile
            key={`clear:${rect.row}:${rect.col}:${rect.width}:${rect.height}`}
            rect={rect}
            color={rectPalette[colorIndex % rectPalette.length]!}
            clueValues={clueValues}
            cellSize={cellSize}
            opacity={opacity}
            scale={scale}
          />
        );
      })}
    </>
  );
}

interface ClearingTileProps {
  readonly rect: Rect;
  readonly color: string;
  readonly clueValues: ReadonlyMap<string, number>;
  readonly cellSize: number;
  readonly opacity: Animated.AnimatedInterpolation<number> | number;
  readonly scale: Animated.AnimatedInterpolation<number> | number;
}

/** A placed tile, clue included, drawn above the board while it clears. */
function ClearingTile({ rect, color, clueValues, cellSize, opacity, scale }: ClearingTileProps) {
  const styles = useThemedStyles(createStyles);
  const corner = tileRadius(cellSize);
  const edgeWidth = tileEdgeWidth(cellSize);
  const half = cellGap(cellSize) / 2;
  const clueFontSize = clueFontSizeFor(cellSize);
  const clues = rectCells(rect).flatMap((cell) => {
    const value = clueValues.get(cellKey(cell));
    return value === undefined ? [] : [{ cell, value }];
  });

  return (
    <Animated.View
      testID={`board-clear-${rect.row}-${rect.col}-${rect.width}x${rect.height}`}
      pointerEvents="none"
      style={[
        styles.tile,
        insetRectFrame(rect, cellSize),
        {
          backgroundColor: color,
          borderRadius: corner,
          borderBottomWidth: edgeWidth,
          borderBottomColor: tileEdgeColor(color),
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <View
        style={[
          styles.tileHighlight,
          {
            borderTopLeftRadius: corner,
            borderTopRightRadius: corner,
            borderTopColor: tileHighlightColor(color),
          },
        ]}
      />
      {clues.map(({ cell, value }) => (
        <View
          key={cellKey(cell)}
          style={[
            styles.clearClue,
            {
              left: (cell.col - rect.col) * cellSize - half,
              top: (cell.row - rect.row) * cellSize - half,
              width: cellSize,
              height: cellSize,
            },
          ]}
        >
          <Text
            allowFontScaling={false}
            style={[
              styles.clueText,
              {
                fontSize: clueFontSize,
                lineHeight: clueFontSize * 1.2,
                color: tileInkColor(color),
                marginBottom: edgeWidth,
              },
            ]}
          >
            {value}
          </Text>
        </View>
      ))}
    </Animated.View>
  );
}

interface RemovalEffectOverlayProps {
  readonly effect: RemovalEffect;
  readonly cellSize: number;
  readonly reduceMotion: boolean;
  readonly onFinished: ((id: number) => void) | undefined;
  readonly testIDSuffix?: string;
}

/**
 * Endless/Classic removal feedback: solid red highlight plus a short horizontal shake.
 * Reduced motion keeps the red highlight but drops the shake. The callback is
 * guarded so a completed animation can only commit the removal once.
 *
 * When isClassic is true, the rectangle is removed immediately after the animation
 * (preserving Classic scoring). When false (Endless), the removal count and penalty
 * logic from the session is used.
 */
function RemovalEffectOverlay({
  effect,
  cellSize,
  reduceMotion,
  onFinished,
  testIDSuffix = '',
}: RemovalEffectOverlayProps) {
  const styles = useThemedStyles(createStyles);
  const progress = useRef(new Animated.Value(0)).current;
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: removalFeedbackDurationMs(reduceMotion),
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });

    animation.start(({ finished }) => {
      if (!finished || finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      onFinished?.(effect.id);
    });

    return () => {
      animation.stop();
    };
  }, [effect.id, onFinished, progress, reduceMotion]);

  const shakeDistance = Math.max(3, cellSize * 0.06);
  const translateX = progress.interpolate({
    inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
    outputRange: [0, -shakeDistance, shakeDistance * 0.8, -shakeDistance * 0.6, shakeDistance * 0.4, 0],
  });
  const opacity = reduceMotion
    ? 1
    : progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.9, 0.6] });

  return (
    <Animated.View
      testID={`board-removal-${effect.id}${testIDSuffix}`}
      pointerEvents="none"
      style={[
        styles.effect,
        styles.effectRemoval,
        insetRectFrame(effect.rect, cellSize),
        {
          borderRadius: tileRadius(cellSize),
          borderBottomWidth: tileEdgeWidth(cellSize),
          opacity,
          transform: reduceMotion ? [] : [{ translateX }],
        },
      ]}
    />
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  board: {
    backgroundColor: c.boardBackground,
    borderColor: c.boardFrame,
    borderWidth: BORDER,
    borderRadius: BOARD_CORNER_RADIUS,
    padding: TRAY_PADDING,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.38,
    shadowRadius: 22,
    elevation: 8,
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  well: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 2,
    borderTopColor: c.wellShade,
  },
  emptyWell: {
    backgroundColor: c.emptyCell,
  },
  clueWell: {
    backgroundColor: c.clueCell,
    borderWidth: 1,
    borderColor: c.clueRing,
    borderTopWidth: 2,
    borderTopColor: c.wellShade,
  },
  clueText: {
    fontFamily: fontFamilies.numeral,
    textAlign: 'center',
  },
  tile: {
    position: 'absolute',
    overflow: 'hidden',
  },
  clearClue: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileHighlight: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 6,
    borderTopWidth: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  hint: {
    position: 'absolute',
    borderColor: c.primary,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  preview: {
    position: 'absolute',
    backgroundColor: c.previewFill,
    borderColor: c.previewBorder,
    borderWidth: 2.5,
  },
  effect: {
    position: 'absolute',
    borderWidth: 2,
  },
  effectAccepted: {
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: 'rgba(255, 255, 255, 0.9)',
  },
  effectRejected: {
    backgroundColor: c.errorFill,
    borderColor: c.error,
  },
  effectRemoval: {
    backgroundColor: c.error,
    borderWidth: 0,
    borderBottomColor: '#A8414D',
  },
});
