import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

const preference = '(prefers-reduced-motion: reduce)';

export function useReducedMotion() {
  const [reduce, setReduce] = useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(preference).matches
      : true,
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const media = window.matchMedia(preference);
      const onChange = (event: MediaQueryListEvent) => setReduce(event.matches);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    let subscribed = true;
    let receivedChange = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      receivedChange = true;
      setReduce(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (subscribed && !receivedChange) setReduce(enabled);
    }).catch(() => {});
    return () => {
      subscribed = false;
      subscription.remove();
    };
  }, []);

  return reduce;
}
