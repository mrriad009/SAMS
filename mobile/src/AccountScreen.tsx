import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';
import { api, errorMessage } from './api';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './auth';
import { flushPending, listPending, useOnline, usePending } from './offline';
import { unregisterPush } from './push';
import { queryClient } from './query';
import { fonts, useTheme } from './theme';
import { Avatar, Badge, Card, ListGroup, ListRow, Muted, Pressy, Screen, space, success } from './ui';

export default function AccountScreen() {
  const router = useRouter();
  const c = useTheme();
  const online = useOnline();
  const pending = usePending();
  const { user, signOut, patchUser } = useAuth();
  const [uploading, setUploading] = useState(false);
  const p = user?.profile;
  const isStudent = user?.role === 'student';
  const role = isStudent ? 'Student' : user?.role === 'admin' ? 'Admin' : p?.staffType === 'cr' ? 'Class representative' : 'Teacher';
  // only students have a photo upload endpoint; staff keep their initials
  const changePhoto = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (picked.canceled) return;
    const asset = picked.assets[0];
    const form = new FormData();
    form.append('avatar', { uri: asset.uri, name: 'avatar.jpg', type: asset.mimeType ?? 'image/jpeg' } as unknown as Blob);
    setUploading(true);
    try {
      const { data } = await api.post('/student/profile/avatar', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      patchUser({ avatarUrl: data.data.avatarUrl });
      success();
    } catch (e) {
      Alert.alert('Could not update photo', errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const doSignOut = async () => {
    await unregisterPush();
    await signOut();
    queryClient.clear();
    await AsyncStorage.removeItem('sams-query-cache');
    router.replace('/welcome');
  };

  const confirmSignOut = async () => {
    // saves made offline belong to this account; signing out would drop them
    const waiting = (await listPending()).length;
    Alert.alert(
      waiting ? 'Attendance not synced yet' : 'Sign out?',
      waiting
        ? `${waiting} attendance save${waiting === 1 ? ' is' : 's are'} still on this phone. Sync first, or they will be lost.`
        : 'You will need your ID and password to sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: waiting ? 'Sign out anyway' : 'Sign out',
          style: 'destructive',
          onPress: () => void (waiting ? AsyncStorage.removeItem('sams-attendance-queue') : Promise.resolve()).then(doSignOut),
        },
      ]
    );
  };

  const sync = async () => {
    const { synced, left } = await flushPending();
    if (!left) success();
    Alert.alert(left ? 'Some saves are still waiting' : 'All synced', left ? `${synced} sent, ${left} could not be sent yet.` : `${synced} attendance save${synced === 1 ? '' : 's'} sent.`);
  };

  return (
    <Screen title={isStudent ? 'Profile' : 'Account'}>
      <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
        <Pressy
          disabled={!isStudent || !online || uploading}
          onPress={changePhoto}
          accessibilityRole="button"
          accessibilityLabel={isStudent ? 'Change profile photo' : 'Profile photo'}
        >
          <Avatar name={user?.name} url={user?.avatarUrl} size={92} />
          {isStudent && (
            <View style={{ position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: c.ink, borderWidth: 3, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              {uploading ? <ActivityIndicator size="small" color={c.onInk} /> : <Feather name="camera" size={14} color={c.onInk} />}
            </View>
          )}
        </Pressy>
        <View style={{ alignItems: 'center', gap: space.sm }}>
          <Text style={{ fontFamily: fonts.displaySemi, fontSize: 20, color: c.text, textAlign: 'center' }}>{user?.name}</Text>
          <Badge label={role} color={c.primary} style={{ alignSelf: 'center' }} />
        </View>
      </Card>

      <ListGroup title="Details">
        <ListRow icon="hash" label={isStudent ? 'Student ID' : 'Staff ID'} value={p?.studentId ?? p?.teacherId} />
        <ListRow icon="book" label="Department" value={p?.department} />
        {!!(p?.semester || p?.section) && <ListRow icon="layers" label="Class" value={[p?.semester && `Sem ${p.semester}`, p?.section && `Sec ${p.section}`].filter(Boolean).join(' · ')} />}
      </ListGroup>

      <ListGroup title="Account">
        <ListRow
          icon="mail"
          label={user?.emailVerifiedAt ? 'Email' : 'Verify your email'}
          value={user?.emailVerifiedAt ? user.contactEmail : 'Not verified'}
          tint={user?.emailVerifiedAt ? c.success : c.warning}
          onPress={online ? () => router.push({ pathname: '/setup', params: { change: 'email' } }) : undefined}
        />
        {isStudent && <ListRow icon="book-open" label="Courses" value="Add, drop, retake" onPress={() => router.push('/courses')} />}
        {isStudent && <ListRow icon="calendar" label="Leave requests" onPress={() => router.push('/leave')} />}
        <ListRow icon="globe" label="Open the website" value="samsbd.online" onPress={() => void Linking.openURL('https://samsbd.online')} />
        <ListRow icon="shield" label="Privacy policy" onPress={() => void Linking.openURL('https://samsbd.online/privacy')} />
      </ListGroup>
      {!user?.emailVerifiedAt && <Muted style={{ fontSize: 13, marginTop: -space.sm, marginLeft: space.xs }}>Without a verified email, alerts and password resets cannot reach you.</Muted>}

      {!isStudent && (
        <ListGroup title="Offline saves">
          <ListRow
            icon={pending.length ? 'upload-cloud' : 'check-circle'}
            tint={pending.length ? c.warning : c.success}
            label={pending.length ? `${pending.length} waiting to sync` : 'Everything is synced'}
            value={pending.length ? (online ? 'Sync now' : 'Offline') : undefined}
            onPress={pending.length && online ? sync : undefined}
          />
        </ListGroup>
      )}

      <ListGroup>
        <ListRow icon="log-out" label="Sign out" destructive onPress={confirmSignOut} />
      </ListGroup>
      <Muted style={{ textAlign: 'center', fontSize: 12 }}>SAMS {Constants.expoConfig?.version} · Student Attendance Management System</Muted>
    </Screen>
  );
}
