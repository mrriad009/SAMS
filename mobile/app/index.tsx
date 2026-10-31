import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { hasSession } from '../src/api';

export default function Gate() {
  const router = useRouter();
  useEffect(() => {
    hasSession().then((ok) => router.replace(ok ? '/home' : '/login'));
  }, [router]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator />
    </View>
  );
}
