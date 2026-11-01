import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { useAuth } from '../../src/auth';
import { shortDate } from '../../src/dates';
import { attendanceColor, fonts, useTheme } from '../../src/theme';
import { Badge, Bar, Card, Empty, FadeIn, H2, LoadError, Muted, Ring, Screen, SkeletonCard, space } from '../../src/ui';

interface CourseStat { courseId: string; courseCode: string; courseName: string; total: number; present: number; percentage: number }
interface TrendDay { date: string; total: number; present: number }
interface Defaulter { id: string; studentId: string; name: string; section: string; percentage: number }
interface Report { courseStats: CourseStat[]; trend: TrendDay[]; defaulters: Defaulter[]; threshold: number; summary: { totalRecords: number; presentCount: number } }

const monthAgo = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toLocaleDateString('en-CA');
};

export default function Reports() {
  const c = useTheme();
  const { user } = useAuth();
  const p = user?.profile;
  const report = useQuery({ queryKey: ['staff-report'], queryFn: get<Report>('/admin/reports/attendance', { dateFrom: monthAgo() }) });
  const r = report.data;
  const total = r?.courseStats.reduce((s, k) => s + k.total, 0) ?? 0;
  const present = r?.courseStats.reduce((s, k) => s + k.present, 0) ?? 0;
  const pct = total ? Math.round((present / total) * 100) : 0;
  const threshold = r?.threshold ?? 75;
  const days = (r?.trend ?? []).filter((d) => d.total > 0).slice(-14);

  return (
    <Screen title="Reports" eyebrow={p?.staffType === 'cr' ? `${p.semester ? `Sem ${p.semester}` : ''} ${p.section ? `· Sec ${p.section}` : ''}`.trim() : p?.department} refreshing={report.isRefetching} onRefresh={report.refetch}>
      {report.isLoading && !r ? (
        <>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </>
      ) : report.isError && !r ? (
        <LoadError what="the report" onRetry={() => void report.refetch()} />
      ) : !r || !total ? (
        <Empty icon="bar-chart-2" title="No data yet" text="Attendance from the last 30 days shows up here once classes are marked." />
      ) : (
        <>
          <FadeIn>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
              <Ring value={pct} size={112} color={attendanceColor(pct, threshold, c)} label="attendance" />
              <View style={{ flex: 1, gap: space.sm }}>
                <Text style={{ fontFamily: fonts.displaySemi, fontSize: 17, color: c.text }}>Last 30 days</Text>
                <Muted>
                  {present} of {total} marks counted as attended
                </Muted>
                <Badge label={r.defaulters.length ? `${r.defaulters.length} below ${threshold}%` : `Everyone above ${threshold}%`} color={r.defaulters.length ? c.danger : c.success} icon={r.defaulters.length ? 'alert-triangle' : 'check-circle'} />
              </View>
            </Card>
          </FadeIn>

          {days.length > 1 && (
            <FadeIn delay={60}>
              <Card style={{ gap: space.md }}>
                <H2>Daily attendance</H2>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 88 }} accessible accessibilityLabel={`Daily attendance for the last ${days.length} class days`}>
                  {days.map((d) => {
                    const v = Math.round((d.present / d.total) * 100);
                    return <View key={d.date} style={{ flex: 1, height: `${Math.max(v, 4)}%`, borderRadius: 4, backgroundColor: attendanceColor(v, threshold, c) }} />;
                  })}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Muted style={{ fontSize: 12 }}>{shortDate(days[0].date)}</Muted>
                  <Muted style={{ fontSize: 12 }}>{shortDate(days[days.length - 1].date)}</Muted>
                </View>
              </Card>
            </FadeIn>
          )}

          <H2>By course</H2>
          <Card style={{ gap: space.lg }}>
            {[...r.courseStats].sort((a, b) => a.percentage - b.percentage).map((k) => (
              <View key={k.courseId} style={{ gap: 6 }} accessible accessibilityLabel={`${k.courseCode}, ${k.percentage} percent`}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.text }}>{k.courseCode}</Text>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: attendanceColor(k.percentage, threshold, c), fontVariant: ['tabular-nums'] }}>{k.percentage}%</Text>
                </View>
                <Bar value={k.percentage} color={attendanceColor(k.percentage, threshold, c)} />
              </View>
            ))}
          </Card>

          {r.defaulters.length > 0 && (
            <>
              <H2>Needs attention</H2>
              <Card style={{ paddingVertical: space.xs, paddingHorizontal: 0 }}>
                {r.defaulters.slice(0, 10).map((s, i) => (
                  <View key={s.id} accessible accessibilityLabel={`${s.name}, ${s.studentId}, ${s.percentage} percent`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider }}>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, color: c.text }}>{s.name}</Text>
                      <Muted style={{ fontSize: 12 }}>{s.studentId} · Sec {s.section}</Muted>
                    </View>
                    <Badge label={`${s.percentage}%`} color={attendanceColor(s.percentage, threshold, c)} />
                  </View>
                ))}
              </Card>
              {r.defaulters.length > 10 && <Muted style={{ textAlign: 'center', fontSize: 12 }}>+{r.defaulters.length - 10} more on the website</Muted>}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
