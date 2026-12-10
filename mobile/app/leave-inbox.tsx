import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Reanimated, { FadeOutLeft } from 'react-native-reanimated';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, get } from '../src/api';
import { shortDate } from '../src/dates';
import { fonts, useTheme } from '../src/theme';
import { Avatar, Badge, Button, Card, Chip, Empty, HeaderButton, LoadError, Muted, Screen, settle, SkeletonCard, space, success } from '../src/ui';

type Status = 'pending' | 'approved' | 'rejected';
interface Leave {
  id: string;
  studentId: string;
  studentName: string;
  section?: string | null;
  dateFrom: string;
  dateTo: string;
  reason: string;
  note?: string | null;
  status: Status;
  reviewNote?: string | null;
  createdAt: string;
  courses: { courseId: string; courseCode: string }[];
}

const TABS: { key: Status; label: string }[] = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

export default function LeaveInbox() {
  const c = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['leave-inbox', status], queryFn: get<Leave[]>('/admin/leave', { status }) });

  const decide = async (l: Leave, decision: 'approved' | 'rejected') => {
    setBusy(l.id + decision);
    try {
      await api.patch(`/admin/leave/${l.id}`, { decision });
      success();
      // the card leaves the list on its own; the other tabs refresh when opened
      qc.setQueryData<Leave[]>(['leave-inbox', status], (rows) => rows?.filter((r) => r.id !== l.id));
      void qc.invalidateQueries({ queryKey: ['leave-inbox'] });
    } catch (e) {
      Alert.alert('Could not save', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const confirmReject = (l: Leave) =>
    Alert.alert('Reject this request?', `${l.studentName} will be told it was not approved.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject', style: 'destructive', onPress: () => void decide(l, 'rejected') },
    ]);

  return (
    <Screen
      title="Leave requests"
      right={<HeaderButton icon="x" label="Close" onPress={() => router.back()} />}
      refreshing={list.isRefetching}
      onRefresh={() => list.refetch()}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map((t) => (
          <Chip key={t.key} label={t.label} active={status === t.key} onPress={() => setStatus(t.key)} count={t.key === status ? list.data?.length : undefined} />
        ))}
      </ScrollView>

      {list.isLoading && !list.data ? (
        <SkeletonCard lines={3} />
      ) : list.isError && !list.data ? (
        <LoadError onRetry={() => list.refetch()} what="leave requests" />
      ) : !list.data?.length ? (
        <Empty icon="inbox" title={status === 'pending' ? 'All caught up' : undefined} text={status === 'pending' ? 'No leave requests are waiting for you.' : `No ${status} requests yet.`} />
      ) : (
        <View style={{ gap: space.md }}>
          {list.data.map((l) => {
            const days = Math.round((Date.parse(l.dateTo) - Date.parse(l.dateFrom)) / 86_400_000) + 1;
            return (
              <Reanimated.View key={l.id} layout={settle} exiting={FadeOutLeft.duration(260)}>
                <Card style={{ gap: space.md }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <Avatar name={l.studentName} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{l.studentName}</Text>
                      <Muted style={{ fontSize: 12 }}>
                        {l.studentId}
                        {l.section ? ` · Section ${l.section}` : ''}
                      </Muted>
                    </View>
                    {l.status !== 'pending' && <Badge label={l.status} color={l.status === 'approved' ? c.success : c.danger} />}
                  </View>
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.text }}>
                      {shortDate(l.dateFrom)}
                      {l.dateTo !== l.dateFrom ? ` – ${shortDate(l.dateTo)}` : ''} · {days} {days === 1 ? 'day' : 'days'}
                    </Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: c.text }}>{l.reason}</Text>
                    {!!l.note && <Muted style={{ fontSize: 13 }}>{l.note}</Muted>}
                  </View>
                  {l.courses.length > 0 && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {l.courses.map((k) => (
                        <Badge key={k.courseId} label={k.courseCode} color={c.muted} />
                      ))}
                    </View>
                  )}
                  {l.status === 'pending' && (
                    <View style={{ flexDirection: 'row', gap: space.sm }}>
                      <View style={{ flex: 1 }}>
                        <Button label="Reject" variant="outline" onPress={() => confirmReject(l)} loading={busy === l.id + 'rejected'} disabled={!!busy} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button label="Approve" icon="check" onPress={() => void decide(l, 'approved')} loading={busy === l.id + 'approved'} disabled={!!busy} />
                      </View>
                    </View>
                  )}
                </Card>
              </Reanimated.View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
