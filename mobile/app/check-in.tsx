import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorMessage } from '../src/api';
import { useOnline } from '../src/offline';
import { fonts, useTheme } from '../src/theme';
import { Button, Muted } from '../src/ui';

/** The QR shown in class holds a link like https://…/student/check-in?token=…; a bare token also works. */
export function tokenFrom(scanned: string) {
  const match = scanned.match(/[?&]token=([^&#]+)/);
  return match ? decodeURIComponent(match[1]) : scanned.trim();
}

type Result = { ok: true; message: string } | { ok: false; message: string };

export default function CheckIn() {
  const router = useRouter();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const qc = useQueryClient();
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<Result | null>(null);
  const busy = useRef(false);

  const onScan = async ({ data }: { data: string }) => {
    if (busy.current || result) return;
    busy.current = true;
    try {
      const res = await api.post('/student/attendance/check-in', { token: tokenFrom(data) });
      setResult({ ok: true, message: res.data.message ?? 'You are marked present.' });
      void qc.invalidateQueries({ queryKey: ['summary'] });
      void qc.invalidateQueries({ queryKey: ['records'] });
    } catch (e) {
      setResult({ ok: false, message: errorMessage(e, 'This code did not work.') });
    } finally {
      busy.current = false;
    }
  };

  const close = (
    <Pressable accessibilityLabel="Close" onPress={() => router.back()} style={[s.close, { top: insets.top + 12 }]} hitSlop={10}>
      <Feather name="x" size={22} color="#fff" />
    </Pressable>
  );

  if (!online || !permission?.granted || result) {
    const icon = result ? (result.ok ? 'check-circle' : 'x-circle') : !online ? 'wifi-off' : 'camera';
    const color = result ? (result.ok ? c.success : c.danger) : c.primary;
    return (
      <View style={[s.center, { backgroundColor: c.bg, paddingTop: insets.top }]}>
        <Pressable accessibilityLabel="Close" onPress={() => router.back()} style={[s.close, { top: insets.top + 12, backgroundColor: c.surfaceAlt }]} hitSlop={10}>
          <Feather name="x" size={22} color={c.text} />
        </Pressable>
        <Feather name={icon} size={56} color={color} />
        <Text style={[s.title, { color: c.text }]}>
          {result ? (result.ok ? "You're present" : 'Not checked in') : !online ? 'You are offline' : 'Camera needed'}
        </Text>
        <Muted style={{ textAlign: 'center' }}>
          {result
            ? result.message
            : !online
              ? 'QR check-in needs a connection, because each code only works for a few minutes. Connect and try again.'
              : 'Allow the camera to scan the attendance QR code your teacher shows in class.'}
        </Muted>
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
          {result ? (
            <>
              {!result.ok && <Button label="Scan again" icon="maximize" onPress={() => setResult(null)} />}
              <Button label="Done" variant={result.ok ? 'primary' : 'outline'} onPress={() => router.back()} />
            </>
          ) : online && permission && !permission.granted ? (
            <Button label="Allow camera" icon="camera" onPress={() => void requestPermission()} />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
      {close}
      <View style={s.frameWrap} pointerEvents="none">
        <View style={s.frame} />
        <Text style={s.hint}>Point at the QR code on the board</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  title: { fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.5, textAlign: 'center' },
  close: { position: 'absolute', right: 18, zIndex: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  frameWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 20 },
  frame: { width: 250, height: 250, borderRadius: 28, borderWidth: 3, borderColor: '#fff' },
  hint: { color: '#fff', fontFamily: fonts.medium, fontSize: 15 },
});
