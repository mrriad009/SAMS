import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from './theme';

type Icon = keyof typeof Feather.glyphMap;
export const tab = (title: string, icon: Icon, badge?: number) => ({
  title,
  tabBarIcon: ({ color }: { color: string }) => <Feather name={icon} size={21} color={color} />,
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
    tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
    tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, elevation: 0, height: 52 + bottom, paddingBottom: bottom },
    tabBarItemStyle: { paddingTop: 4 },
  };
}
