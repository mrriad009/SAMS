import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, get } from '../src/api';
import { shortDate, todayKey } from '../src/dates';
import { useOnline } from '../src/offline';
import { fonts, useTheme } from '../src/theme';
import { Badge, Button, Card, Empty, Field, H2, Muted, Screen, radius } from '../src/ui';

interface Course { id: string; courseCode: string; courseName: string }
interface Leave { id: string; dateFrom: string; dateTo: string; reason: string; status: 'pending' | 'approved' | 'rejected'; reviewNote?: string | null; courses?: Array<{ courseCode?: string }> }

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime());

export default function LeaveScreen() {
  const router = useRouter();
  const c = useTheme();
  const online = useOnline();
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ['courses'], queryFn: get<Course[]>('/student/courses') });
  const leaves = useQuery({ queryKey: ['leaves'], queryFn: get<Leave[]>('/student/leave') });

  const [from, setFrom] = useState(todayKey());
  const [to, setTo] = useState(todayKey());
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const send = useMutation({
    mutationFn: () => api.post('/student/leave', { dateFrom: from, dateTo: to, courseIds: picked, reason: reason.trim() }),
    onSuccess: () => {
      setPicked([]);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['leaves'] });
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = () => {
    setError('');
    if (!isDate(from) || !isDate(to)) return setError('Use dates like 2026-11-05');
    if (to < from) return setError('The end date is before the start date');
    if (!picked.length) return setError('Choose at least one course');
    if (reason.trim().length < 3) return setError('Add a short reason');
    send.mutate();
  };

  const toneOf = { pending: c.warning, approved: c.success, rejected: c.danger };

  return (
    <Screen
      title="Leave"
      right={
        <Pressable accessibilityLabel="Close" onPress={() => router.back()} hitSlop={10}>
          <Feather name="x" size={24} color={c.text} />
        </Pressable>
      }
    >
      <Muted style={{ marginTop: -8 }}>If staff approve it, those classes are marked excused.</Muted>
      <Card style={{ gap: 14 }}>
        <H2>New request</H2>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="From" value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" autoCapitalize="none" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="To" value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" autoCapitalize="none" />
          </View>
        </View>
        <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>Courses</Text>
        {courses.data?.length === 0 && <Muted>You are not enrolled in any course yet.</Muted>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(courses.data ?? []).map((k) => {
            const on = picked.includes(k.id);
            return (
              <Pressable
                key={k.id}
                onPress={() => setPicked(on ? picked.filter((x) => x !== k.id) : [...picked, k.id])}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.md, borderWidth: 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.surface, paddingHorizontal: 12, paddingVertical: 9 }}
              >
                <Feather name={on ? 'check-square' : 'square'} size={15} color={on ? c.primary : c.faint} />
                <Text style={{ fontFamily: fonts.medium, color: c.text }}>{k.courseCode}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field label="Reason" value={reason} onChangeText={setReason} placeholder="Illness, family event…" />
        {!!error && <Text style={{ fontFamily: fonts.regular, color: c.danger }}>{error}</Text>}
        <Button label={online ? 'Send request' : 'Needs internet'} onPress={submit} loading={send.isPending} disabled={!online} />
      </Card>

      <H2>Your requests</H2>
      {!leaves.data?.length ? (
        <Empty icon="inbox" text="No leave requests yet" />
      ) : (
        leaves.data.map((l) => (
          <Card key={l.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: fonts.semibold, color: c.text }}>
                {shortDate(l.dateFrom)} → {shortDate(l.dateTo)}
              </Text>
              <Badge label={l.status} color={toneOf[l.status]} />
            </View>
            <Muted>{l.reason}</Muted>
            {!!l.courses?.length && <Muted style={{ fontSize: 12 }}>{l.courses.map((k) => k.courseCode).filter(Boolean).join(', ')}</Muted>}
            {!!l.reviewNote && <Muted style={{ fontSize: 12 }}>Note: {l.reviewNote}</Muted>}
          </Card>
        ))
      )}
    </Screen>
  );
}
