import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { radii, type ThemeColors } from '../theme';
import { scaled } from '../tabletScale';
import { useThemedStyles } from '../ThemeProvider';

export interface IconButtonProps {
  readonly icon: ReactNode;
  readonly onPress: () => void;
  /** Required: an icon has no visible words, so this is what screen readers say. */
  readonly accessibilityLabel: string;
  readonly accessibilityHint?: string;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

const SIZE = scaled(46);
const PRESSED_SCALE = 0.94;

/** Square panel button holding a single icon, with the same raised edge as other buttons. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  style,
  testID,
}: IconButtonProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {icon}
    </Pressable>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  base: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  pressed: {
    backgroundColor: c.surfaceRaised,
    transform: [{ scale: PRESSED_SCALE }],
  },
  disabled: {
    opacity: 0.5,
  },
});
