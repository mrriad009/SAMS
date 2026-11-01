import { Redirect, Tabs } from 'expo-router';
import { homeFor, useAuth } from '../../src/auth';
import { usePending } from '../../src/offline';
import { tab, useTabStyle } from '../../src/tabs';

export default function StaffTabs() {
  const screenOptions = useTabStyle();
  const pending = usePending();
  const { user, emailSkipped } = useAuth();
  if (!user) return <Redirect href="/welcome" />;
  const home = homeFor(user, emailSkipped);
  if (home !== '/(staff)/attendance') return <Redirect href={home} />;

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen name="attendance" options={tab('Attendance', 'check-square')} />
      <Tabs.Screen name="reports" options={tab('Reports', 'bar-chart-2')} />
      <Tabs.Screen name="account" options={tab('Account', 'user', pending.length)} />
    </Tabs>
  );
}
