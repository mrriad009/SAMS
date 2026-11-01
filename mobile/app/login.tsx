import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorMessage } from '../src/api';
import { homeFor, useAuth } from '../src/auth';
import { Backdrop, BrandMark, Button, Card, Field, Muted, OfflineBanner } from '../src/ui';
import { fonts, useTheme } from '../src/theme';

export default function Login() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const { signIn, emailSkipped } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!login.trim() || !password) return setError('Enter your student ID and password');
    setLoading(true);
    setError('');
    try {
      const user = await signIn(login, password);
      router.replace(homeFor(user, emailSkipped));
    } catch (e) {
      setError(errorMessage(e, 'Could not sign in'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Backdrop>
      <OfflineBanner top={insets.top} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: insets.top + 18, gap: 28 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <BrandMark />
            {router.canGoBack() && (
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={12} style={{ padding: 6 }}>
                <Feather name="x" size={24} color={c.text} />
              </Pressable>
            )}
          </View>
          <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
            <View style={{ gap: 6 }}>
              <Text style={[s.title, { color: c.text }]}>Sign in</Text>
              <Muted>Use your student ID or email to continue to your classes.</Muted>
            </View>
            <Card style={{ gap: 16 }}>
              <Field
                label="Student ID or email"
                icon="mail"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="username"
                returnKeyType="next"
                value={login}
                onChangeText={setLogin}
                placeholder="e.g. 11220321018"
              />
              <Field
                  label="Password"
                  icon="lock"
                  secureTextEntry={!show}
                  textContentType="password"
                  autoComplete="password"
                  returnKeyType="go"
                  value={password}
                  onChangeText={setPassword}
                  onSubmitEditing={submit}
                  placeholder="Your password"
                  right={
                    <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow(!show)} hitSlop={12} style={{ padding: 4 }}>
                      <Feather name={show ? 'eye-off' : 'eye'} size={18} color={c.muted} />
                    </Pressable>
                  }
                />
              {!!error && <Text style={{ fontFamily: fonts.regular, color: c.danger }}>{error}</Text>}
              <Button label="Sign in" onPress={submit} loading={loading} />
              <Pressable onPress={() => router.push('/forgot')} style={{ alignSelf: 'center' }} hitSlop={8}>
                <Text style={{ fontFamily: fonts.medium, color: c.primary }}>Forgot password?</Text>
              </Pressable>
            </Card>
            <Muted style={{ textAlign: 'center', fontSize: 13 }}>
              First time here? Your student ID is both your username and your first password.
            </Muted>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Backdrop>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 36, letterSpacing: -1 },
});
