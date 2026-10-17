import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Coord, Puzzle, Rect } from '../domain/types';
import { rectCells } from '../domain/geometry';
import { colors, rectPalette } from './theme';

interface BoardProps {
  readonly puzzle: Puzzle;
  readonly placed: readonly Rect[];
  readonly pending: Coord | null;
  readonly boardSize: number;
  readonly onPressCell: (coord: Coord) => void;
}

function cellKey(coord: Coord): string {
  return `${coord.row}:${coord.col}`;
}

export function Board({ puzzle, placed, pending, boardSize, onPressCell }: BoardProps) {
  const cellSize = boardSize / puzzle.size;

  const owners = useMemo(() => {
    const map = new Map<string, number>();
    placed.forEach((rect, index) => {
      for (const cell of rectCells(rect)) {
        map.set(cellKey(cell), index);
      }
    });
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
      {indices.map((row) => (
        <View key={row} style={styles.row}>
          {indices.map((col) => {
            const coord: Coord = { row, col };
            const key = cellKey(coord);
            const owner = owners.get(key);
            const clue = clueValues.get(key);
            const isPending = pending !== null && pending.row === row && pending.col === col;
            const backgroundColor =
              owner !== undefined
                ? rectPalette[owner % rectPalette.length]!
                : clue !== undefined
                  ? colors.clueCell
                  : colors.emptyCell;

            return (
              <Pressable
                key={col}
                accessibilityRole="button"
                accessibilityLabel={clue !== undefined ? `Clue ${clue}` : `Cell ${row}, ${col}`}
                onPress={() => onPressCell(coord)}
                style={[
                  styles.cell,
                  {
                    width: cellSize,
                    height: cellSize,
                    backgroundColor,
                    borderColor: isPending ? colors.pending : colors.cellBorder,
                    borderWidth: isPending ? 3 : StyleSheet.hairlineWidth,
                  },
                ]}
              >
                {clue !== undefined ? (
                  <Text style={[styles.clueText, { color: owner !== undefined ? '#0b1220' : '#f8fafc' }]}>
                    {clue}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundColor: colors.boardBackground,
    borderColor: colors.cellBorder,
    borderWidth: 2,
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
});
