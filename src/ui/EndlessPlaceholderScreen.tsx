import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

interface EndlessPlaceholderScreenProps {
  readonly onBackToModes: () => void;
}

export function EndlessPlaceholderScreen({ onBackToModes }: EndlessPlaceholderScreenProps) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Endless Series</Text>
      <Text style={styles.message}>Endless Series is coming soon.</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onBackToModes}
        style={({ pressed }) => [styles.button, pressed ? styles.buttonPressed : null]}
      >
        <Text style={styles.buttonText}>Modes</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
    gap: 16,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  message: {
    color: colors.subtitle,
    fontSize: 15,
    textAlign: 'center',
  },
  button: {
    backgroundColor: colors.button,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  buttonText: {
    color: colors.buttonText,
    fontSize: 16,
    fontWeight: '700',
  },
});
