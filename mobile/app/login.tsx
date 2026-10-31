import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, saveTokens } from '../src/api';
import { colors } from '../src/theme';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      await saveTokens(data.data.accessToken, data.data.refreshToken);
      router.replace('/home');
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Could not sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={s.screen}>
      <Text style={s.title}>Welcome back</Text>
      <Text style={s.sub}>Sign in with your student ID or email</Text>
      <TextInput style={s.input} placeholder="Student ID or email" autoCapitalize="none" value={email} onChangeText={setEmail} />
      <TextInput style={s.input} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Pressable style={[s.button, loading && { opacity: 0.6 }]} disabled={loading} onPress={submit}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Sign in</Text>}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.bg },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, backgroundColor: '#fff' },
  error: { color: colors.danger },
  button: { backgroundColor: colors.primary, borderRadius: 12, padding: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
});
