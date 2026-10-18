import { useReducer } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { DEFAULT_PUZZLE } from '../data';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { Board } from './Board';
import { colors } from './theme';

export function GameScreen() {
  const [state, dispatch] = useReducer(gameReducer, DEFAULT_PUZZLE, createInitialState);
  const { width, height } = useWindowDimensions();
  const boardSize = Math.max(160, Math.min(width - 32, height * 0.6, 460));

  const feedbackColor =
    state.feedback?.kind === 'error'
      ? colors.error
      : state.feedback?.kind === 'success'
        ? colors.success
        : colors.info;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Rectangle Puzzle</Text>
      <Text style={styles.subtitle}>
        Drag across the grid to draw a rectangle around one clue. Its area must equal that clue, and
        rectangles cannot overlap. Tap a placed rectangle to remove it.
      </Text>

      <View style={styles.statusRow}>
        <Text style={styles.placedCount}>{state.placed.length} placed</Text>
        <Text style={[styles.feedback, { color: feedbackColor }]} numberOfLines={2}>
          {state.won ? 'Solved! Every cell is covered.' : state.feedback?.message ?? ''}
        </Text>
      </View>

      <Board
        puzzle={state.puzzle}
        placed={state.placed}
        boardSize={boardSize}
        onPlaceRect={(rect) => dispatch({ type: 'placeRect', rect })}
        onTapCell={(coord) => dispatch({ type: 'tapCell', coord })}
      />

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => dispatch({ type: 'restart' })}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Restart</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
    gap: 16,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.subtitle,
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 420,
  },
  statusRow: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  placedCount: {
    color: colors.subtitle,
    fontSize: 13,
    fontWeight: '600',
  },
  feedback: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    backgroundColor: colors.button,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: {
    color: colors.buttonText,
    fontSize: 16,
    fontWeight: '700',
  },
});
