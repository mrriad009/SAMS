import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { InterTight_600SemiBold, InterTight_700Bold } from '@expo-google-fonts/inter-tight';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/auth';
import { flushPending, useAutoSync } from '../src/offline';
import { usePush } from '../src/push';
import { queryClient, WEEK } from '../src/query';
import { useTheme } from '../src/theme';

void SplashScreen.preventAutoHideAsync();

// Every screen's data is saved on the phone, so the app still shows the last known state offline.
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'sams-query-cache' });

function Sync() {
  useAutoSync();
  usePush();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void flushPending());
    return () => sub.remove();
  }, []);
  return null;
}

export default function RootLayout() {
  const c = useTheme();
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, InterTight_600SemiBold, InterTight_700Bold });

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: WEEK }}>
        <AuthProvider>
          <Sync />
          <StatusBar style={c.dark ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
            <Stack.Screen name="check-in" options={{ presentation: 'modal' }} />
          </Stack>
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
