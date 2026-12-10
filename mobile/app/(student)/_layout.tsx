import { Redirect, Tabs } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { homeFor, useAuth } from '../../src/auth';
import { tab, tabListeners, useTabStyle } from '../../src/tabs';

export default function StudentTabs() {
  const screenOptions = useTabStyle();
  const { user, ready, emailSkipped } = useAuth();
  const { data: unread } = useQuery({
    queryKey: ['unread'],
    queryFn: get<{ count: number }>('/student/notifications/unread-count'),
    enabled: user?.role === 'student',
    refetchInterval: 60_000,
  });

  if (!ready) return null; // saved session still loading (cold start from a deep link or notification)
  if (!user) return <Redirect href="/welcome" />;
  const home = homeFor(user, emailSkipped);
  if (home !== '/(student)/home') return <Redirect href={home} />;

  return (
    <Tabs screenOptions={screenOptions} screenListeners={tabListeners}>
      <Tabs.Screen name="home" options={tab('Home', 'grid')} />
      <Tabs.Screen name="attendance" options={tab('Attendance', 'check-square')} />
      <Tabs.Screen name="routine" options={tab('Routine', 'calendar')} />
      <Tabs.Screen name="inbox" options={tab('Inbox', 'bell', unread?.count)} />
      <Tabs.Screen name="profile" options={tab('Profile', 'user')} />
    </Tabs>
  );
}
