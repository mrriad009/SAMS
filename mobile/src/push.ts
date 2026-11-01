import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { api } from './api';
import { useAuth } from './auth';
import { queryClient } from './query';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asks for permission and gives the server this phone's token. Fails quietly: alerts still reach the Inbox. */
async function register() {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('alerts', { name: 'Attendance alerts', importance: Notifications.AndroidImportance.HIGH });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;
    const { data } = await Notifications.getDevicePushTokenAsync();
    await api.post('/alerts/phone-token', { token: String(data) });
  } catch {
    // no Firebase config in this build, no Play services, or offline: try again next launch
  }
}

/** Call before signing out so the next person on this phone does not get this account's alerts. */
export async function unregisterPush() {
  try {
    const { data } = await Notifications.getDevicePushTokenAsync();
    await api.delete('/alerts/push-subscription', { data: { endpoint: `fcm:${data}` } });
  } catch {
    // best effort
  }
}

export function usePush() {
  const { user } = useAuth();
  const router = useRouter();
  const signedIn = !!user && !user.mustChangePassword;

  useEffect(() => {
    if (signedIn) void register();
  }, [signedIn]);

  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['unread'] });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(() => {
      if (user?.role === 'student') router.push('/(student)/inbox');
    });
    return () => (received.remove(), tapped.remove());
  }, [user?.role, router]);
}
