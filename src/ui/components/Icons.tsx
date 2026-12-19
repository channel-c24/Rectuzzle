import { StyleSheet, View } from 'react-native';

import { scaled } from '../tabletScale';

/**
 * Small line icons drawn with plain views, so the game needs no icon font or
 * image files and nothing can turn into an emoji. Each icon fits a square of
 * `size` points and takes its color from the caller.
 */
interface IconProps {
  readonly color: string;
  readonly size?: number;
}

/** Four rounded squares: the level list. */
export function GridIcon({ color, size = scaled(18) }: IconProps) {
  const cell = size * 0.42;
  const gap = size - cell * 2;
  const square = { width: cell, height: cell, borderRadius: cell * 0.28, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      <View style={square} />
      <View style={square} />
      <View style={square} />
      <View style={square} />
    </View>
  );
}

/** An open circle with an arrowhead: start the level again. */
export function RestartIcon({ color, size = scaled(18) }: IconProps) {
  const stroke = Math.max(2, size * 0.13);
  const head = size * 0.26;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          ...StyleSheet.absoluteFill,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderColor: color,
          borderTopColor: 'transparent',
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: -head * 0.05,
          right: size * 0.02,
          width: 0,
          height: 0,
          borderLeftWidth: head,
          borderTopWidth: head * 0.75,
          borderBottomWidth: head * 0.75,
          borderLeftColor: color,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          transform: [{ rotate: '20deg' }],
        }}
      />
    </View>
  );
}

/**
 * A cog wheel: settings. Eight square teeth around a ring. The hole is drawn
 * in `holeColor`, which should match whatever the icon sits on.
 */
export function SettingsIcon({
  color,
  holeColor,
  size = scaled(22),
}: IconProps & { readonly holeColor: string }) {
  const tooth = size * 0.2;
  const body = size * 0.74;
  const hole = size * 0.3;
  const centered = (diameter: number) => ({
    position: 'absolute' as const,
    left: (size - diameter) / 2,
    top: (size - diameter) / 2,
    width: diameter,
    height: diameter,
    borderRadius: diameter / 2,
  });
  return (
    <View style={{ width: size, height: size }}>
      {[0, 45, 90, 135].map((angle) => (
        <View
          key={angle}
          style={{
            position: 'absolute',
            left: (size - tooth) / 2,
            top: 0,
            width: tooth,
            height: size,
            borderRadius: tooth * 0.25,
            backgroundColor: color,
            transform: [{ rotate: `${angle}deg` }],
          }}
        />
      ))}
      <View style={[centered(body), { backgroundColor: color }]} />
      <View style={[centered(hole), { backgroundColor: holeColor }]} />
    </View>
  );
}

/** A left-pointing chevron: go back. */
export function BackIcon({ color, size = scaled(18) }: IconProps) {
  const stroke = Math.max(2, size * 0.14);
  const arm = size * 0.5;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: arm,
          height: arm,
          marginLeft: arm * 0.4,
          borderLeftWidth: stroke,
          borderBottomWidth: stroke,
          borderColor: color,
          borderBottomLeftRadius: stroke / 2,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

/** Three bars rising left to right: statistics. */
export function StatsIcon({ color, size = scaled(20) }: IconProps) {
  const bar = Math.max(3, size * 0.22);
  const column = (height: number) => ({
    width: bar,
    height: size * height,
    borderRadius: bar / 2.5,
    backgroundColor: color,
  });
  return (
    <View
      style={{
        width: size,
        height: size,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        paddingHorizontal: size * 0.06,
      }}
    >
      <View style={column(0.45)} />
      <View style={column(0.72)} />
      <View style={column(1)} />
    </View>
  );
}
