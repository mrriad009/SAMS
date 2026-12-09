import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { errorMessage, get } from '../../src/api';
import { useAuth } from '../../src/auth';
import { classNow, todayKey } from '../../src/dates';
import { enqueueAttendance, listPending, submitAttendance, useOnline, usePending } from '../../src/offline';
import { fonts, statusColor, useTheme } from '../../src/theme';
import { Avatar, Badge, Button, Card, Chip, Empty, Field, H2, Muted, Pressy, Screen, SkeletonCard, space, success, tap } from '../../src/ui';
import { useRouter } from 'expo-router';

type Status = 'absent' | 'present' | 'late' | 'excused';
const CYCLE: Status[] = ['absent', 'present', 'late', 'excused'];
const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface Config { currentSemester: number; termCount?: number; termLabel?: string }
interface Course { id: string; courseCode: string; courseName: string; enrolledCount?: number }
interface Session { id: string }
interface SheetRow { studentDbId: string; studentId: string; name: string; section: string; attendance: { status: Status; markSource?: string } | null }
interface Enrolled { id: string; studentId: string; name: string; section: string }

export default function TakeAttendance() {
  const c = useTheme();
  const qc = useQueryClient();
  const online = useOnline();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => (setFocused(true), () => setFocused(false)), []));
  const pending = usePending();
  const { user } = useAuth();
  const p = user?.profile;
  const date = todayKey(); // like the web app, staff mark today's class; other days are managed on the website

  const config = useQuery({ queryKey: ['config'], queryFn: get<Config>('/public/config') });
  const lockedSemester = p?.staffType === 'cr' ? p.semester ?? null : null;
  const lockedSection = p?.staffType === 'cr' ? p.section ?? null : null;
  const [semester, setSemester] = useState<number | null>(lockedSemester);
  const [section, setSection] = useState(lockedSection ?? 'A');
  const [course, setCourse] = useState<Course | null>(null);
  const [local, setLocal] = useState<Record<string, Status>>({});
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const router = useRouter();
  const term = config.data?.termLabel ?? 'Semester';

  useEffect(() => {
    if (semester == null && config.data) setSemester(config.data.currentSemester);
  }, [config.data, semester]);

  const courses = useQuery({
    queryKey: ['staff-courses', semester, p?.department],
    queryFn: get<Course[]>('/admin/courses', { semester, department: p?.department }),
    enabled: semester != null,
  });

  // Keep every course's class list on the phone so attendance can still be taken without a connection.
  useEffect(() => {
    if (!online) return;
    courses.data?.forEach((k) => void qc.prefetchQuery({ queryKey: ['enrolled', k.id], queryFn: get<Enrolled[]>(`/admin/courses/${k.id}/students`) }));
  }, [courses.data, online, qc]);

  // Open on the class that is on right now, so a CR in the classroom is one tap from marking.
  const routine = useQuery({
    queryKey: ['staff-routine', semester, p?.department],
    queryFn: get<{ courseId: string; semester: number; section: string | null; dayOfWeek: number; startTime: string; endTime: string }[]>('/admin/routine', { semester, department: p?.department }),
    enabled: semester != null,
  });
  useEffect(() => {
    if (course || !courses.data || !routine.data) return;
    // CRs often take the register right after class, so a class that ended in the last 30 minutes still counts
    const slot = classNow(routine.data.filter((s) => s.semester === semester && (!s.section || s.section === section)), new Date(), 15, 30);
    const match = slot && courses.data.find((k) => k.id === slot.courseId);
    if (match) setCourse(match);
  }, [course, courses.data, routine.data, semester, section]);

  const sessions = useQuery({
    queryKey: ['sessions', course?.id, date],
    queryFn: get<Session[]>('/admin/sessions', { courseId: course?.id, dateFrom: date, dateTo: date }),
    enabled: !!course,
  });
  const sessionId = sessions.data?.[0]?.id ?? null;

  // Refreshes while open so students who check in by QR appear without reloading.
  const sheet = useQuery({
    queryKey: ['sheet', sessionId],
    queryFn: get<{ sheet: SheetRow[] }>(`/admin/sessions/${sessionId}/attendance`),
    enabled: !!sessionId,
    refetchInterval: online && focused ? 5000 : false,
  });
  const enrolled = useQuery({
    queryKey: ['enrolled', course?.id],
    queryFn: get<Enrolled[]>(`/admin/courses/${course?.id}/students`),
    enabled: !!course,
  });

  // Marks saved offline for this class come back when the screen is reopened.
  useEffect(() => {
    setLocal({});
    if (!course) return;
    void listPending().then((rows) => {
      const saved = rows.find((r) => r.courseId === course.id && r.date === date);
      if (saved) setLocal(Object.fromEntries(saved.records.map((r) => [r.studentId, r.status as Status])));
    });
  }, [course, date]);

  const roster = useMemo(() => {
    const rows: SheetRow[] = sheet.data?.sheet ?? (enrolled.data ?? []).map((s) => ({ studentDbId: s.id, studentId: s.studentId, name: s.name, section: s.section, attendance: null }));
    return rows.filter((r) => r.section === section).sort((a, b) => a.studentId.localeCompare(b.studentId, undefined, { numeric: true }));
  }, [sheet.data, enrolled.data, section]);

  const statusOf = (r: SheetRow): Status => local[r.studentDbId] ?? r.attendance?.status ?? 'absent';
  const counts = roster.reduce((acc, r) => ({ ...acc, [statusOf(r)]: acc[statusOf(r)] + 1 }), { present: 0, late: 0, excused: 0, absent: 0 } as Record<Status, number>);
  const waiting = !!course && pending.some((r) => r.courseId === course.id && r.date === date);

  const cycle = (r: SheetRow) => (tap(), setLocal((prev) => ({ ...prev, [r.studentDbId]: CYCLE[(CYCLE.indexOf(statusOf(r)) + 1) % CYCLE.length] })));
  const allPresent = () => (tap(), setLocal(Object.fromEntries(roster.map((r) => [r.studentDbId, 'present' as Status]))));

  const save = async () => {
    if (!course || !roster.length) return;
    const item = { sessionId, courseId: course.id, courseCode: course.courseCode, date, records: roster.map((r) => ({ studentId: r.studentDbId, status: statusOf(r) })) };
    const keepOnPhone = async () => {
      await enqueueAttendance(item);
      success();
      Alert.alert('Saved on this phone', 'It will be sent automatically when you are back online.');
    };
    setSaving(true);
    try {
      if (!online) return await keepOnPhone();
      await submitAttendance(item);
      setLocal({});
      await Promise.all([qc.invalidateQueries({ queryKey: ['sessions', course.id, date] }), qc.invalidateQueries({ queryKey: ['sheet'] })]);
      success();
      Alert.alert('Attendance saved', `${counts.present + counts.late} of ${roster.length} attended.`);
    } catch (e: any) {
      // lost the connection mid-save: keep the marks instead of losing them
      if (!e?.response) await keepOnPhone();
      else Alert.alert('Could not save', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const termCount = config.data?.termCount ?? 8;

  return (
    <Screen
      header={
        <View style={{ gap: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Pressy accessibilityRole="button" accessibilityLabel="Open account" onPress={() => router.push('/(staff)/account')}>
              <Avatar name={user?.name} url={user?.avatarUrl} size={48} />
            </Pressy>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>{p?.staffType === 'cr' ? 'Class representative' : user?.role === 'admin' ? 'Admin' : 'Teacher'}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.5, color: c.text }}>{user?.name}</Text>
            </View>
          </View>
          <View style={{ gap: space.xs }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, letterSpacing: -0.8, color: c.text }}>Take attendance</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
              <Muted>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Muted>
              {lockedSemester != null && <Badge label={`${term} ${lockedSemester} · Section ${lockedSection}`} color={c.primary} icon="users" />}
            </View>
          </View>
        </View>
      }
      refreshing={sheet.isRefetching || courses.isRefetching}
      onRefresh={() => Promise.all([courses.refetch(), sessions.refetch(), sheet.refetch(), enrolled.refetch()])}
      footer={
        course && roster.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 20, color: c.text, fontVariant: ['tabular-nums'] }}>
                {counts.present + counts.late}/{roster.length}
              </Text>
              <Muted style={{ fontSize: 12 }}>{waiting ? 'Saved on phone' : 'attended'}</Muted>
            </View>
            <View style={{ width: 132 }}>
              <Button label="All present" variant="outline" onPress={allPresent} />
            </View>
            <View style={{ flex: 1.3 }}>
              <Button label={online ? 'Save' : 'Save offline'} icon={online ? 'upload-cloud' : 'download'} onPress={save} loading={saving} />
            </View>
          </View>
        ) : undefined
      }
    >
      {lockedSemester != null ? null : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {Array.from({ length: termCount }, (_, i) => i + 1).map((n) => (
              <Chip key={n} label={`${term.slice(0, 3)} ${n}`} active={semester === n} onPress={() => { setSemester(n); setCourse(null); }} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {SECTIONS.map((x) => (
              <Chip key={x} label={`Section ${x}`} active={section === x} onPress={() => setSection(x)} />
            ))}
          </ScrollView>
        </>
      )}

      <H2>Course</H2>
      {courses.isLoading && !courses.data ? (
        <SkeletonCard lines={1} />
      ) : !courses.data?.length ? (
        <Empty icon="book-open" text={online ? 'No courses for this class.' : 'Open this screen once while online to keep the class lists on your phone.'} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {courses.data.map((k) => (
            <Chip key={k.id} label={k.courseCode} active={course?.id === k.id} onPress={() => setCourse(k)} />
          ))}
        </View>
      )}

      {!course ? (
        <Empty icon="users" text="Pick a course to see the class list." />
      ) : roster.length === 0 ? (
        sheet.isLoading || enrolled.isLoading ? <SkeletonCard lines={3} /> : <Empty icon="users" text={`No students from section ${section} are enrolled in ${course.courseCode}.`} />
      ) : (
        <>
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 32, color: c.text }}>{counts.present + counts.late}</Text>
              <Muted>of {roster.length} attended</Muted>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {CYCLE.map((st) => (
                <View key={st} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor(st, c) }} />
                  <Muted style={{ fontSize: 13, textTransform: 'capitalize' }}>
                    {st} {counts[st]}
                  </Muted>
                </View>
              ))}
            </View>
            {waiting && <Muted style={{ color: c.warning, fontSize: 13 }}>Saved on this phone · waiting to sync</Muted>}
            <Muted style={{ fontSize: 12 }}>Tap a student to change: absent → present → late → excused.</Muted>
          </Card>

          {roster.length > 12 && (
            <Field label="Find a student" icon="search" value={query} onChangeText={setQuery} placeholder="Name or last digits of ID" autoCorrect={false} />
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            {roster.filter((r) => !query.trim() || r.name.toLowerCase().includes(query.trim().toLowerCase()) || r.studentId.endsWith(query.trim())).map((r) => {
              const st = statusOf(r);
              return (
                <Pressy
                  key={r.studentDbId}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.name}, ${r.studentId}, ${st}`}
                  accessibilityHint="Double tap to change the status"
                  onPress={() => cycle(r)}
                  scaleTo={0.96}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    borderRadius: 18,
                    borderWidth: 1.5,
                    borderColor: st === 'absent' ? c.border : statusColor(st, c),
                    backgroundColor: st === 'absent' ? c.surface : statusColor(st, c) + '12',
                    padding: space.lg,
                    gap: space.xs,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 20, color: c.text, fontVariant: ['tabular-nums'] }}>{r.studentId.slice(-4)}</Text>
                    {r.attendance?.markSource === 'qr' && !local[r.studentDbId] && <Text style={{ fontFamily: fonts.semibold, fontSize: 11, color: c.muted }}>QR</Text>}
                  </View>
                  <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, color: c.muted }}>
                    {r.name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor(st, c) }} />
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.text, textTransform: 'capitalize' }}>{st}</Text>
                  </View>
                </Pressy>
              );
            })}
          </View>

        </>
      )}
    </Screen>
  );
}
