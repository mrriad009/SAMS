import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import QRCode from 'react-native-qrcode-svg';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage, get } from '../src/api';
import { todayKey } from '../src/dates';
import { startSession, useOnline } from '../src/offline';
import { fonts, useTheme } from '../src/theme';
import { Avatar, Button, Card, enter, HeaderButton, Muted, Screen, settle, space, success, useCountUp } from '../src/ui';

const WINDOW_MIN = 15;
// the website's check-in page; the app's scanner reads the token out of the same link
const CHECK_IN_URL = 'https://samsbd.online/student/check-in?token=';

interface Row { studentDbId: string; studentId: string; name: string; attendance: { status: string; markSource?: string; markedAt?: string } | null }

export default function SessionQr() {
  useKeepAwake(); // the code is shown on the projector or held up for a while
  const c = useTheme();
  const router = useRouter();
  const online = useOnline();
  const { courseId, courseCode } = useLocalSearchParams<{ courseId: string; courseCode?: string }>();
  const date = todayKey();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [qr, setQr] = useState<{ token: string; expiresAt: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const drain = useSharedValue(1);

  const generate = useCallback(async () => {
    if (!courseId) return;
    setBusy(true);
    setError('');
    try {
      let id = sessionId;
      if (!id) {
        const existing = await get<{ id: string }[]>('/admin/sessions', { courseId, dateFrom: date, dateTo: date })();
        id = existing[0]?.id ?? (await startSession(courseId, date));
        setSessionId(id);
      }
      const { data } = await api.post(`/admin/sessions/${id}/qr`, { minutes: WINDOW_MIN });
      setQr({ token: data.data.token, expiresAt: data.data.expiresAt });
      success();
    } catch (e) {
      setError(errorMessage(e, 'Could not create a QR code for this class.'));
    } finally {
      setBusy(false);
    }
  }, [courseId, date, sessionId]);

  useEffect(() => {
    if (online) void generate();
    // only once on open; "New code" makes the next one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // countdown text and a bar that drains to zero as the code expires
  useEffect(() => {
    if (!qr) return;
    const end = new Date(qr.expiresAt).getTime();
    const ms = Math.max(0, end - Date.now());
    drain.value = ms / (WINDOW_MIN * 60_000);
    drain.value = withTiming(0, { duration: ms, easing: Easing.linear });
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [qr, drain]);
  const bar = useAnimatedStyle(() => ({ width: `${drain.value * 100}%` }));

  const sheet = useQuery({
    queryKey: ['sheet', sessionId],
    queryFn: get<{ sheet: Row[] }>(`/admin/sessions/${sessionId}/attendance`),
    enabled: !!sessionId,
    refetchInterval: online ? 3000 : false,
  });
  const scanned = (sheet.data?.sheet ?? [])
    .filter((r) => r.attendance?.markSource === 'qr')
    .sort((a, b) => (b.attendance?.markedAt ?? '').localeCompare(a.attendance?.markedAt ?? ''));
  const count = useCountUp(scanned.length, 500);
  const expired = !!qr && left === 0;

  return (
    <Screen
      title={courseCode ?? 'Class QR'}
      eyebrow="Check-in code"
      right={<HeaderButton icon="x" label="Close" onPress={() => router.back()} />}
    >
      <Card style={{ alignItems: 'center', gap: space.lg, paddingVertical: space.xxl }}>
        <View style={{ alignSelf: 'center', width: 252, height: 252, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#fff', opacity: expired ? 0.25 : 1 }}>
          {qr ? (
            <Reanimated.View key={qr.token} entering={enter(0)} style={{ width: 224, height: 224 }}>
              <QRCode value={CHECK_IN_URL + encodeURIComponent(qr.token)} size={224} color="#0B1020" backgroundColor="#fff" />
            </Reanimated.View>
          ) : (
            <Muted style={{ textAlign: 'center', paddingHorizontal: space.xl }}>{busy ? 'Making a code…' : online ? error || 'No code yet.' : 'Connect to the internet to show a code.'}</Muted>
          )}
        </View>
        {qr && (
          <View style={{ alignSelf: 'stretch', gap: space.sm }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: c.track, overflow: 'hidden' }}>
              <Reanimated.View style={[{ height: '100%', borderRadius: 2, backgroundColor: left < 60 ? c.warning : c.primary }, bar]} />
            </View>
            <Text style={{ textAlign: 'center', fontFamily: fonts.semibold, fontSize: 15, color: expired ? c.danger : c.text, fontVariant: ['tabular-nums'] }}>
              {expired ? 'Expired · make a new code' : `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
            </Text>
          </View>
        )}
        <Muted style={{ textAlign: 'center', fontSize: 13 }}>Students scan this from the SAMS app or the website. You can still mark anyone by hand.</Muted>
      </Card>

      <Button label={qr ? 'New code' : 'Make a code'} icon="refresh-cw" variant={expired || !qr ? 'primary' : 'outline'} onPress={() => void generate()} loading={busy} disabled={!online} />

      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 32, letterSpacing: -1, color: c.text, fontVariant: ['tabular-nums'] }}>{count}</Text>
          <Muted>checked in by QR</Muted>
        </View>
        {scanned.length === 0 ? (
          <Muted style={{ fontSize: 13 }}>Names appear here as students scan.</Muted>
        ) : (
          scanned.slice(0, 30).map((r) => (
            <Reanimated.View key={r.studentDbId} entering={enter(0)} layout={settle} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar name={r.name} size={34} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 14, color: c.text }}>{r.name}</Text>
                <Muted style={{ fontSize: 12 }}>{r.studentId}</Muted>
              </View>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: r.attendance?.status === 'late' ? c.warning : c.success, textTransform: 'capitalize' }}>{r.attendance?.status}</Text>
            </Reanimated.View>
          ))
        )}
      </Card>
    </Screen>
  );
}
