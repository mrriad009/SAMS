import { useEffect } from 'react';
import { Feather } from '@expo/vector-icons';
import Reanimated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from './theme';
import { ease, tap } from './ui';

type Icon = keyof typeof Feather.glyphMap;

/** Active tab sits on a soft pill, the way the website's nav marks the current page. Tabs switch hundreds of times a day, so the pill only eases in quickly and the screens do not slide. */
function TabIcon({ icon, color, focused }: { icon: Icon; color: string; focused: boolean }) {
  const c = useTheme();
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(focused ? 1 : 0, { duration: 180, easing: ease });
  }, [focused, on]);
  const pill = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scaleX: 0.85 + on.value * 0.15 }] }));
  return (
    <Reanimated.View style={{ width: 56, height: 30, alignItems: 'center', justifyContent: 'center' }}>
      <Reanimated.View style={[{ position: 'absolute', inset: 0, borderRadius: 15, backgroundColor: c.primarySoft }, pill]} />
      <Feather name={icon} size={20} color={color} />
    </Reanimated.View>
  );
}

export const tab = (title: string, icon: Icon, badge?: number) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => <TabIcon icon={icon} color={color} focused={focused} />,
  tabBarBadge: badge || undefined,
});

export function useTabStyle() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  // explicit height so labels never sit under the system nav bar (edge-to-edge)
  const bottom = Math.max(insets.bottom, 8);
  return {
    headerShown: false,
    tabBarActiveTintColor: c.primary,
    tabBarInactiveTintColor: c.muted,
    tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11, marginTop: 2 },
    tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, elevation: 0, height: 60 + bottom, paddingBottom: bottom },
    tabBarItemStyle: { paddingTop: 6 },
    tabBarBadgeStyle: { backgroundColor: c.danger, fontFamily: fonts.bold, fontSize: 10 },
    sceneStyle: { backgroundColor: c.bg },
  };
}

export const tabListeners = { tabPress: () => tap() };
