import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import type { Coord, Puzzle, Rect } from '../domain/types';
import { normalizeRect, rectCells } from '../domain/geometry';
import type { PlacedRect } from '../state/gameReducer';
import { cellFromPoint, resolveGesture } from './gesture';
import { colors, rectPalette } from './theme';

interface BoardProps {
  readonly puzzle: Puzzle;
  readonly placed: readonly PlacedRect[];
  readonly boardSize: number;
  readonly onPlaceRect: (rect: Rect) => void;
  readonly onTapCell: (coord: Coord) => void;
}

const BORDER = 2;
const DRAG_THRESHOLD_RATIO = 0.25;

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

export function Board({ puzzle, placed, boardSize, onPlaceRect, onTapCell }: BoardProps) {
  const innerSize = boardSize - BORDER * 2;
  const cellSize = innerSize / puzzle.size;
  const [preview, setPreview] = useState<Rect | null>(null);

  const drag = useRef<DragState>(IDLE_DRAG);
  const callbacks = useRef({ onPlaceRect, onTapCell, cellSize, size: puzzle.size });
  callbacks.current = { onPlaceRect, onTapCell, cellSize, size: puzzle.size };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const { cellSize: cs, size } = callbacks.current;
          const x = event.nativeEvent.locationX;
          const y = event.nativeEvent.locationY;
          const cell = cellFromPoint(x, y, cs, size);
          drag.current = { start: cell, current: cell, moved: false, startX: x, startY: y };
          setPreview(normalizeRect(cell, cell));
        },
        onPanResponderMove: (_event, state) => {
          const active = drag.current;
          if (!active.start) {
            return;
          }
          const { cellSize: cs, size } = callbacks.current;
          const cell = cellFromPoint(active.startX + state.dx, active.startY + state.dy, cs, size);
          const threshold = cs * DRAG_THRESHOLD_RATIO;
          const moved =
            active.moved ||
            cell.row !== active.start.row ||
            cell.col !== active.start.col ||
            Math.hypot(state.dx, state.dy) > threshold;
          drag.current = { ...active, current: cell, moved };
          setPreview(normalizeRect(active.start, cell));
        },
        onPanResponderRelease: () => {
          const active = drag.current;
          drag.current = IDLE_DRAG;
          setPreview(null);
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
          setPreview(null);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );

  const owners = useMemo(() => {
    const map = new Map<string, number>();
    for (const { rect, colorIndex } of placed) {
      for (const cell of rectCells(rect)) {
        map.set(cellKey(cell), colorIndex);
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

  const indices = Array.from({ length: puzzle.size }, (_, index) => index);

  return (
    <View style={[styles.board, { width: boardSize, height: boardSize }]}>
      <View style={{ width: innerSize, height: innerSize }} {...panResponder.panHandlers}>
        {indices.map((row) => (
          <View key={row} style={styles.row} pointerEvents="none">
            {indices.map((col) => {
              const coord: Coord = { row, col };
              const key = cellKey(coord);
              const owner = owners.get(key);
              const clue = clueValues.get(key);
              const backgroundColor =
                owner !== undefined
                  ? rectPalette[owner % rectPalette.length]!
                  : clue !== undefined
                    ? colors.clueCell
                    : colors.emptyCell;

              return (
                <View
                  key={col}
                  style={[
                    styles.cell,
                    {
                      width: cellSize,
                      height: cellSize,
                      backgroundColor,
                      borderColor: colors.cellBorder,
                      borderWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  {clue !== undefined ? (
                    <Text style={[styles.clueText, { color: owner !== undefined ? '#0b1220' : '#f8fafc' }]}>
                      {clue}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}

        {preview !== null ? (
          <View
            pointerEvents="none"
            style={[
              styles.preview,
              {
                left: preview.col * cellSize,
                top: preview.row * cellSize,
                width: preview.width * cellSize,
                height: preview.height * cellSize,
              },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundColor: colors.boardBackground,
    borderColor: colors.cellBorder,
    borderWidth: BORDER,
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  clueText: {
    fontSize: 22,
    fontWeight: '700',
  },
  preview: {
    position: 'absolute',
    backgroundColor: 'rgba(251, 191, 36, 0.28)',
    borderColor: colors.pending,
    borderWidth: 2,
    borderRadius: 4,
  },
});
