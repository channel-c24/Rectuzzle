import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radii, spacing, type ThemeColors } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { Surface } from './Surface';

export interface HudPanelProps {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

/**
 * Adds a subtle Twilight backdrop behind existing HUD content.
 *
 * The backdrop is absolutely positioned, so it does not add padding, margin,
 * gap, width, or height to the content. It only extends into the surrounding
 * HUD gaps.
 */
export function HudPanel({ children, style, testID }: HudPanelProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.root, style]} testID={testID}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.backdropSlot}
        testID={testID === undefined ? undefined : `${testID}-backdrop-slot`}
      >
        <Surface
          padding={0}
          radius={radii.md}
          style={styles.backdrop}
          testID={testID === undefined ? undefined : `${testID}-backdrop`}
        >
          {null}
        </Surface>
      </View>
      {children}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: {
    position: 'relative',
  },
  backdropSlot: {
    position: 'absolute',
    top: -spacing.xs,
    right: -spacing.sm,
    bottom: -spacing.xs,
    left: -spacing.sm,
  },
  backdrop: {
    flex: 1,
    backgroundColor: c.surfaceSunken,
    borderColor: c.borderSubtle,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
