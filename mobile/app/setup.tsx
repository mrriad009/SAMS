import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorMessage, saveTokens } from '../src/api';
import { homeFor, useAuth } from '../src/auth';
import { Backdrop, Button, Card, Field, Muted, OfflineBanner, radius } from '../src/ui';
import { fonts, useTheme } from '../src/theme';

const RESEND_SECONDS = 45;

/** First sign-in: replace the starting password, then add and verify a real email (same rules as the web app). */
export default function Setup() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const { change } = useLocalSearchParams<{ change?: string }>();
  const { user, ready, patchUser, skipEmail, emailSkipped, signOut } = useAuth();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string>();
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!ready) return null;
  if (!user) return <Redirect href="/welcome" />;
  const needsPassword = !!user.mustChangePassword;
  const changingEmail = change === 'email';
  if (!needsPassword && !changingEmail && (user.emailVerifiedAt || emailSkipped)) return <Redirect href={homeFor(user, emailSkipped)} />;

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const savePassword = () =>
    run(async () => {
      const { data } = await api.patch('/auth/change-password', { currentPassword: current, newPassword: next });
      await saveTokens(data.data.accessToken); // the old token still says "must change password"
      patchUser({ mustChangePassword: false });
    });

  const sendCode = () =>
    run(async () => {
      const { data } = await api.post('/auth/email/request-code', { email: email.trim() });
      setCodeSent(true);
      setDevCode(data.data?.devCode);
      setWait(RESEND_SECONDS);
    });

  const verify = () =>
    run(async () => {
      const { data } = await api.post('/auth/email/verify', { code });
      const verifiedAt = new Date().toISOString();
      patchUser({ contactEmail: data.data.email, emailVerifiedAt: verifiedAt });
      if (changingEmail) router.back();
      else router.replace(homeFor({ ...user, mustChangePassword: false, emailVerifiedAt: verifiedAt }, emailSkipped));
    });

  const later = () => {
    if (changingEmail) return router.back();
    skipEmail();
    router.replace(homeFor({ ...user, mustChangePassword: false }, true));
  };

  const problem = next && next.length < 8 ? 'Use at least 8 characters' : confirm && next !== confirm ? 'The two passwords do not match' : '';
  const canSave = !!current && next.length >= 8 && next === confirm;

  return (
    <Backdrop>
      <OfflineBanner top={insets.top} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 22, paddingTop: insets.top + 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={needsPassword ? 'shield' : 'mail'} size={24} color={c.primary} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.8, color: c.text }}>
              {needsPassword ? 'Choose your own password' : 'Verify your email'}
            </Text>
            <Muted>
              {needsPassword
                ? 'You signed in with the password you were given. Pick a new one before you continue.'
                : 'Class alerts, leave updates and password resets are sent here. Without a verified email you cannot reset a forgotten password yourself.'}
            </Muted>
          </View>

          <Card style={{ gap: 16 }}>
            {needsPassword ? (
              <>
                <Field label="Current password" icon="lock" secureTextEntry value={current} onChangeText={setCurrent} />
                <Field label="New password" icon="key" secureTextEntry value={next} onChangeText={setNext} />
                <Field label="Repeat new password" icon="key" secureTextEntry value={confirm} onChangeText={setConfirm} error={problem} />
                <Button label="Save password" onPress={savePassword} loading={busy} disabled={!canSave} />
              </>
            ) : !codeSent ? (
              <>
                <Field label="Your email" icon="mail" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="you@example.com" />
                <Button label="Send code" onPress={sendCode} loading={busy} disabled={!email.trim()} />
              </>
            ) : (
              <>
                <Field
                  label={`6-digit code sent to ${email.trim()}`}
                  icon="hash"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={code}
                  onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
                />
                {!!devCode && <Muted style={{ fontSize: 12 }}>Mail is not configured on this server. Code for testing: {devCode}</Muted>}
                <Button label="Verify email" onPress={verify} loading={busy} disabled={code.length !== 6} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Pressable onPress={() => { setCodeSent(false); setCode(''); }} hitSlop={8}>
                    <Text style={{ fontFamily: fonts.medium, color: c.muted }}>Change email</Text>
                  </Pressable>
                  <Pressable disabled={wait > 0 || busy} onPress={sendCode} hitSlop={8}>
                    <Text style={{ fontFamily: fonts.medium, color: wait > 0 ? c.faint : c.primary }}>{wait > 0 ? `Resend in ${wait}s` : 'Resend code'}</Text>
                  </Pressable>
                </View>
              </>
            )}
            {!!error && <Text style={{ fontFamily: fonts.regular, color: c.danger }}>{error}</Text>}
          </Card>

          {needsPassword ? (
            <Pressable onPress={() => void signOut().then(() => router.replace('/welcome'))} style={{ alignSelf: 'center' }} hitSlop={8}>
              <Text style={{ fontFamily: fonts.medium, color: c.muted }}>Sign out</Text>
            </Pressable>
          ) : (
            <Pressable onPress={later} style={{ alignSelf: 'center' }} hitSlop={8}>
              <Text style={{ fontFamily: fonts.medium, color: c.muted }}>{changingEmail ? 'Cancel' : 'Do this later'}</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Backdrop>
  );
}
