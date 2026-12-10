import { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useQuery } from '@tanstack/react-query';
import { accessToken, API_URL, get } from '../src/api';
import { useAuth } from '../src/auth';
import { todayKey } from '../src/dates';
import { useOnline } from '../src/offline';
import { attendanceColor, fonts, statusColor, useTheme } from '../src/theme';
import { Bar, Button, Card, Chip, Empty, H2, HeaderButton, LoadError, Muted, Pressy, Screen, SkeletonCard, space, useCountUp } from '../src/ui';

interface Course { id: string; courseCode: string }
interface Record { id: string; status: 'present' | 'late' | 'absent' | 'excused'; sessionDate: string; courseCode: string; studentName: string; studentId: string; section: string }
type Period = 'week' | 'month' | 'all';

const daysAgo = (n: number) => todayKey(new Date(Date.now() - n * 86_400_000));
const PERIODS: { key: Period; label: string; from?: () => string }[] = [
  { key: 'week', label: 'Last 7 days', from: () => daysAgo(6) },
  { key: 'month', label: 'Last 30 days', from: () => daysAgo(29) },
  { key: 'all', label: 'All time' },
];

/** The website's Reports page: the same filters, the numbers that matter, and the PDF or Excel export. */
export default function Reports() {
  const c = useTheme();
  const router = useRouter();
  const online = useOnline();
  const { user } = useAuth();
  const p = user?.profile;
  const [courseId, setCourseId] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null);
  const courses = useQuery({ queryKey: ['staff-courses', p?.semester ?? null, p?.department], queryFn: get<Course[]>('/admin/courses', { semester: p?.semester, department: p?.department }) });
  const from = PERIODS.find((x) => x.key === period)?.from?.();
  const params = { ...(courseId && { courseId }), ...(from && { dateFrom: from, dateTo: todayKey() }), ...(p?.section && { section: p.section }) };
  const report = useQuery({ queryKey: ['report', params], queryFn: get<{ records: Record[] }>('/admin/reports/attendance', params) });
  const rows = useMemo(() => report.data?.records ?? [], [report.data]);

  const counts = rows.reduce((a, r) => ({ ...a, [r.status]: a[r.status] + 1 }), { present: 0, late: 0, absent: 0, excused: 0 });
  const attendedPct = rows.length ? Math.round(((counts.present + counts.late) / rows.length) * 100) : 0;
  const shownPct = useCountUp(attendedPct);
  const sessions = new Set(rows.map((r) => r.sessionDate + r.courseCode)).size;
  // students with the lowest share of classes attended in this view
  const lowest = useMemo(() => {
    const by = new Map<string, { name: string; id: string; total: number; came: number }>();
    rows.forEach((r) => {
      const s = by.get(r.studentId) ?? { name: r.studentName, id: r.studentId, total: 0, came: 0 };
      s.total += 1;
      if (r.status === 'present' || r.status === 'late') s.came += 1;
      by.set(r.studentId, s);
    });
    return [...by.values()].map((s) => ({ ...s, pct: Math.round((s.came / s.total) * 100) })).sort((a, b) => a.pct - b.pct).slice(0, 8);
  }, [rows]);

  const download = async (format: 'pdf' | 'xlsx') => {
    setBusy(format);
    try {
      await report.refetch(); // renews the sign-in token if it expired
      const query = new URLSearchParams({ format, ...params }).toString();
      const file = await File.downloadFileAsync(`${API_URL}/admin/reports/export?${query}`, new File(Paths.cache, `attendance-report-${todayKey()}.${format}`), {
        headers: { Authorization: `Bearer ${await accessToken()}`, 'X-Client': 'mobile' },
        idempotent: true,
      });
      await Sharing.shareAsync(file.uri, {
        mimeType: format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'Attendance report',
      });
    } catch {
      Alert.alert('Could not export', 'The report could not be downloaded. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Reports" eyebrow={p?.section ? `Section ${p.section}` : 'Attendance'} right={<HeaderButton icon="x" label="Close" onPress={() => router.back()} />} refreshing={report.isRefetching} onRefresh={() => report.refetch()}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {PERIODS.map((x) => (
          <Chip key={x.key} label={x.label} active={period === x.key} onPress={() => setPeriod(x.key)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All courses" active={!courseId} onPress={() => setCourseId(null)} />
        {(courses.data ?? []).map((k) => (
          <Chip key={k.id} label={k.courseCode} active={courseId === k.id} onPress={() => setCourseId(k.id)} />
        ))}
      </ScrollView>

      {report.isLoading && !report.data ? (
        <SkeletonCard lines={3} />
      ) : report.isError && !report.data ? (
        <LoadError onRetry={() => report.refetch()} what="the report" />
      ) : rows.length === 0 ? (
        <Empty icon="bar-chart-2" text="No attendance was recorded for these filters" />
      ) : (
        <>
          <Card style={{ gap: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <Text style={{ fontFamily: fonts.display, fontSize: 44, letterSpacing: -1.5, color: attendanceColor(attendedPct, 75, c), fontVariant: ['tabular-nums'] }}>{shownPct}%</Text>
                <Muted style={{ fontSize: 13 }}>attended, late included</Muted>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: c.text, fontVariant: ['tabular-nums'] }}>{sessions}</Text>
                <Muted style={{ fontSize: 13 }}>{sessions === 1 ? 'class' : 'classes'}</Muted>
              </View>
            </View>
            <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.track }}>
              {(['present', 'late', 'excused', 'absent'] as const).map((st) => (counts[st] ? <View key={st} style={{ flex: counts[st], backgroundColor: statusColor(st, c) }} /> : null))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {(['present', 'late', 'excused', 'absent'] as const).map((st) => (
                <View key={st} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor(st, c) }} />
                  <Muted style={{ fontSize: 13, textTransform: 'capitalize' }}>
                    {st} {counts[st]}
                  </Muted>
                </View>
              ))}
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="PDF" icon="file-text" variant="outline" onPress={() => void download('pdf')} loading={busy === 'pdf'} disabled={!online || !!busy} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Excel" icon="grid" variant="outline" onPress={() => void download('xlsx')} loading={busy === 'xlsx'} disabled={!online || !!busy} />
            </View>
          </View>

          <H2>Lowest attendance</H2>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {lowest.map((s, i) => (
              <Pressy key={s.id} accessibilityRole="button" accessibilityLabel={`${s.name}, ${s.pct} percent`} onPress={() => router.push({ pathname: '/lookup', params: { id: s.id } })} scaleTo={0.99}>
                <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
                    <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: c.text }}>{s.name}</Text>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: attendanceColor(s.pct, 75, c), fontVariant: ['tabular-nums'] }}>{s.pct}%</Text>
                  </View>
                  <Bar value={s.pct} color={attendanceColor(s.pct, 75, c)} />
                  <Muted style={{ fontSize: 12 }}>
                    {s.id} · {s.came} of {s.total}
                  </Muted>
                </View>
              </Pressy>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
