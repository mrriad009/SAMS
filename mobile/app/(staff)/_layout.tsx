import { Redirect, Tabs } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { homeFor, useAuth } from '../../src/auth';
import { usePending } from '../../src/offline';
import { tab, tabListeners, useTabStyle } from '../../src/tabs';

export default function StaffTabs() {
  const screenOptions = useTabStyle();
  const pending = usePending();
  const { user, ready, emailSkipped } = useAuth();
  const leave = useQuery({ queryKey: ['leave-inbox', 'pending'], queryFn: get<unknown[]>('/admin/leave', { status: 'pending' }), enabled: !!user && user.role !== 'student', refetchInterval: 60_000 });
  if (!ready) return null; // saved session still loading (cold start from a deep link or notification)
  if (!user) return <Redirect href="/welcome" />;
  const home = homeFor(user, emailSkipped);
  if (home !== '/(staff)/today') return <Redirect href={home} />;

  return (
    <Tabs screenOptions={screenOptions} screenListeners={tabListeners}>
      <Tabs.Screen name="today" options={tab('Today', 'sun', leave.data?.length)} />
      <Tabs.Screen name="attendance" options={tab('Attendance', 'check-square')} />
      <Tabs.Screen name="account" options={tab('Account', 'user', pending.length)} />
    </Tabs>
  );
}
