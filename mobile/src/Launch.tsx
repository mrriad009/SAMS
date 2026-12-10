import { useEffect } from 'react';
import { AccessibilityInfo, Image, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import Reanimated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { fonts, useTheme } from './theme';
import { ease, easeInOut } from './ui';

const ICON = 120; // same size and place as the native splash in app.json, so the handover is invisible

/**
 * Plays once per cold start, on top of the first screen: the splash icon settles, the name rises in
 * under it, then the whole layer lifts away. Under a second; skipped with reduced motion.
 */
export function Launch({ onDone }: { onDone: () => void }) {
  const c = useTheme();
  const icon = useSharedValue(1);
  const word = useSharedValue(0);
  const layer = useSharedValue(1);

  const start = () => {
    void SplashScreen.hideAsync();
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return onDone();
      icon.value = withSequence(withTiming(0.92, { duration: 180, easing: easeInOut }), withTiming(1, { duration: 260, easing: ease }));
      word.value = withDelay(180, withTiming(1, { duration: 280, easing: ease }));
      layer.value = withDelay(
        720,
        withTiming(0, { duration: 260, easing: ease }, (finished) => {
          if (finished) scheduleOnRN(onDone);
        })
      );
    });
  };

  useEffect(() => {
    // never leave the user stuck behind the intro
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [onDone]);

  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.value }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - layer.value) * -12 }, { scale: icon.value * (1 + (1 - layer.value) * 0.06) }] }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: word.value, transform: [{ translateY: (1 - word.value) * 8 }] }));

  return (
    <Reanimated.View pointerEvents="none" onLayout={start} style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }, layerStyle]}>
      <Reanimated.View style={iconStyle}>
        <Image source={require('../assets/splash-icon.png')} style={{ width: ICON, height: ICON }} />
      </Reanimated.View>
      <View style={{ position: 'absolute', top: '50%', marginTop: ICON / 2 + 20 }}>
        <Reanimated.View style={[{ alignItems: 'center', gap: 4 }, wordStyle]}>
          <Text style={{ fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.6, color: c.text }}>SAMS</Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>Student Attendance Management</Text>
        </Reanimated.View>
      </View>
    </Reanimated.View>
  );
}
