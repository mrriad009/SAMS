import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorMessage } from '../src/api';
import { Backdrop, Button, Card, Field, Muted, OfflineBanner } from '../src/ui';
import { fonts, useTheme } from '../src/theme';

export default function Forgot() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const [login, setLogin] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/auth/forgot-password', { email: login.trim() });
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Backdrop>
      <OfflineBanner top={insets.top} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: insets.top + 18, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="arrow-left" size={18} color={c.text} />
          <Text style={{ fontFamily: fonts.medium, color: c.text }}>Back to sign in</Text>
        </Pressable>
        <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8, color: c.text }}>Forgot password</Text>
            <Muted>We send a reset link to the verified email saved on your account.</Muted>
          </View>
          <Card style={{ gap: 16 }}>
            {sent ? (
              <Muted>If the account has a verified email, the reset link is on its way. It works for one hour and opens in your browser.</Muted>
            ) : (
              <>
                <Field label="Student ID or login email" icon="user" autoCapitalize="none" value={login} onChangeText={setLogin} />
                {!!error && <Text style={{ fontFamily: fonts.regular, color: c.danger }}>{error}</Text>}
                <Button label="Send reset link" onPress={submit} loading={busy} disabled={!login.trim()} />
              </>
            )}
          </Card>
          <Muted style={{ textAlign: 'center', fontSize: 13 }}>No verified email yet? Ask your admin to reset your password.</Muted>
        </View>
      </ScrollView>
    </Backdrop>
  );
}
