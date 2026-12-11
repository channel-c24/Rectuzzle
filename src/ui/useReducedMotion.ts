import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Reads the platform's Reduce Motion preference and keeps it up to date.
 * Existing animation modules keep their own local copies; this shared version is
 * used by the screen entrance and the stagger primitive so new transitions do
 * not add more duplicated listeners.
 */
export function useReducedMotion(): boolean {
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
