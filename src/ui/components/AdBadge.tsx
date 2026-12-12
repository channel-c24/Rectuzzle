import { StyleSheet, Text, View } from 'react-native';

import { scaled } from '../tabletScale';

/**
 * Small video-ad emblem (a play mark in a dark pill) that marks a button as
 * ad-supported without any wording. Screen readers get the button's own
 * label (for example "Continue by watching an ad") instead.
 */
export function AdBadge({ testID }: { readonly testID?: string }) {
  return (
    <View
      style={styles.adBadge}
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Text style={styles.adBadgeIcon}>▶</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  adBadge: {
    width: scaled(26),
    height: scaled(20),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: scaled(6),
    backgroundColor: '#141024',
  },
  adBadgeIcon: {
    color: '#FFC53D',
    fontSize: scaled(11),
    lineHeight: scaled(14),
  },
});
