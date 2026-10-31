import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { api, clearTokens } from '../src/api';
import { colors } from '../src/theme';

export default function Home() {
  const router = useRouter();
  const { data, isLoading, error } = useQuery({
    queryKey: ['summary'],
    queryFn: async () => (await api.get('/student/attendance/summary')).data.data,
  });

  const signOut = async () => {
    await clearTokens();
    router.replace('/login');
  };

  const pct = data?.overall?.percentage ?? 0;

  return (
    <View style={s.screen}>
      <View style={s.hero}>
        <Text style={s.heroSub}>Overall attendance</Text>
        <Text style={s.heroValue}>{isLoading ? '…' : `${pct}%`}</Text>
      </View>
      {!!error && <Text style={s.error}>Could not load attendance. Pull to retry later.</Text>}
      <Pressable onPress={signOut}>
        <Text style={s.link}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, padding: 24, paddingTop: 72, gap: 16, backgroundColor: colors.bg },
  hero: { backgroundColor: colors.primary, borderRadius: 20, padding: 24 },
  heroSub: { color: 'rgba(255,255,255,0.75)' },
  heroValue: { color: '#fff', fontSize: 44, fontWeight: '800' },
  error: { color: colors.danger },
  link: { color: colors.primary, fontWeight: '600' },
});
