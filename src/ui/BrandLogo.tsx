import { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';

import fredokaBold from '../../assets/fonts/Fredoka_700Bold.ttf';
import { useReducedMotion } from './useReducedMotion';
import { twilightColors } from './theme';
import { scaled } from './tabletScale';

export const LOGO_FONT_FAMILY = 'Fredoka-Bold';
export const LOGO_TILE_STAGGER_MS = 55;
export const LOGO_TILE_DURATION_MS = 420;

/**
 * One rectangle of the logo. The word is split into rectangles the same way a
 * solved board is split, so the title itself reads like a finished puzzle.
 */
interface LogoPiece {
  readonly letters: string;
  readonly color: string;
  /** Small tilt in degrees so the pieces look hand-placed. */
  readonly tilt: number;
}

/**
 * Splits the brand word into pieces. "Rectuzzle" becomes REC · TUZ · ZLE;
 * any other text falls back to groups of three letters so the component keeps
 * working if the brand name is ever localized.
 */
export function splitLogoWord(word: string): readonly string[] {
  const letters = Array.from(word.toUpperCase());
  const pieces: string[] = [];
  for (let index = 0; index < letters.length; index += 3) {
    pieces.push(letters.slice(index, index + 3).join(''));
  }
  return pieces;
}

const PIECE_COLORS = [
  // The logo keeps its original colors on purpose: it is the brand mark and
  // stays exactly as approved, even though the board palette was refreshed.
  '#5BC0FF', // sky blue
  '#FF9E5E', // orange
  '#58DFA6', // mint
  '#F7A6D8', // pink
] as const;
const PIECE_TILTS = [-3, 2, -2, 3] as const;

/** Darkens a #RRGGBB color; used for the tile's lower "thickness" edge. */
export function shadeHex(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  const channel = (offset: number) => {
    const raw = parseInt(value.slice(offset, offset + 2), 16);
    const next = Math.max(0, Math.min(255, Math.round(raw * (1 - amount))));
    return next.toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(2)}${channel(4)}`.toUpperCase();
}

export function buildLogoPieces(word: string): readonly LogoPiece[] {
  return splitLogoWord(word).map((letters, index) => ({
    letters,
    color: PIECE_COLORS[index % PIECE_COLORS.length],
    tilt: PIECE_TILTS[index % PIECE_TILTS.length],
  }));
}

interface BrandLogoProps {
  readonly name: string;
}

/**
 * Playful game logo: the name is drawn as colored puzzle rectangles, each
 * split into faint cells like the board, with a little clue corner showing
 * the piece's area. Pieces drop in one after another; Reduce Motion shows the
 * final state immediately.
 */
export function BrandLogo({ name }: BrandLogoProps) {
  const [fontLoaded] = useFonts({ [LOGO_FONT_FAMILY]: fredokaBold });
  const reduceMotion = useReducedMotion();
  const pieces = useMemo(() => buildLogoPieces(name), [name]);
  const progress = useMemo(
    () => pieces.map(() => new Animated.Value(0)),
    [pieces],
  );

  useEffect(() => {
    if (reduceMotion) {
      for (const value of progress) {
        value.setValue(1);
      }
      return;
    }
    const animations = progress.map((value, index) =>
      Animated.timing(value, {
        toValue: 1,
        duration: LOGO_TILE_DURATION_MS,
        delay: index * LOGO_TILE_STAGGER_MS,
        easing: Easing.out(Easing.back(1.8)),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    for (const value of progress) {
      value.setValue(0);
    }
    for (const animation of animations) {
      animation.start();
    }
    return () => {
      for (const animation of animations) {
        animation.stop();
      }
    };
  }, [progress, reduceMotion]);

  const letterFont = fontLoaded ? { fontFamily: LOGO_FONT_FAMILY } : styles.letterFallback;

  return (
    <View
      accessible
      accessibilityLabel={name}
      accessibilityRole="header"
      style={styles.logo}
      testID="brand-logo"
    >
      {pieces.map((piece, index) => {
        const value = progress[index];
        const animatedStyle = {
          opacity: value.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
            { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
            { rotate: `${piece.tilt}deg` },
          ],
        };
        return (
          <Animated.View key={`${piece.letters}-${index}`} style={animatedStyle}>
            <View
              style={[
                styles.piece,
                { backgroundColor: piece.color, borderBottomColor: shadeHex(piece.color, 0.35) },
              ]}
              testID="brand-logo-piece"
            >
              <Text style={[styles.clue, { color: shadeHex(piece.color, 0.6) }]}>
                {piece.letters.length}
              </Text>
              {Array.from(piece.letters).map((letter, letterIndex) => (
                <View
                  key={`${letter}-${letterIndex}`}
                  style={[styles.cell, letterIndex > 0 ? styles.cellDivider : null]}
                >
                  <Text style={[styles.letter, letterFont]}>{letter}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

const CELL_WIDTH = scaled(30);

const styles = StyleSheet.create({
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scaled(6),
    paddingVertical: scaled(6),
  },
  piece: {
    flexDirection: 'row',
    borderRadius: scaled(10),
    borderBottomWidth: 5,
    paddingLeft: scaled(6),
    paddingRight: scaled(3),
    paddingTop: scaled(6),
    paddingBottom: scaled(2),
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  clue: {
    position: 'absolute',
    top: scaled(2),
    left: scaled(4),
    fontSize: scaled(9),
    lineHeight: scaled(10),
    fontWeight: '800',
  },
  cell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellDivider: {
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(26, 16, 36, 0.14)',
  },
  letter: {
    fontSize: scaled(30),
    lineHeight: scaled(38),
    color: twilightColors.textOnAccent,
    textAlign: 'center',
    includeFontPadding: false,
  },
  letterFallback: {
    fontWeight: '900',
  },
});
