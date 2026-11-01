import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { CourseList } from '../../src/CourseList';
import { shortDate } from '../../src/dates';
import { fonts, statusColor, useTheme } from '../../src/theme';
import { Card, Chip, Empty, H2, LoadError, Muted, Screen, SkeletonCard, space } from '../../src/ui';
import type { Summary } from './home';

interface RecordRow { id: string; status: string; sessionDate: string; startTime: string; courseCode: string; courseId: string; markSource?: string }

const STATUS_LABEL: Record<string, string> = { present: 'Present', late: 'Late', excused: 'Excused', absent: 'Absent' };

export default function StudentAttendance() {
  const c = useTheme();
  const [course, setCourse] = useState<string | null>(null);
  const summary = useQuery({ queryKey: ['summary'], queryFn: get<Summary>('/student/attendance/summary') });
  const records = useQuery({ queryKey: ['records'], queryFn: get<RecordRow[]>('/student/attendance') });
  const threshold = summary.data?.threshold ?? 75;
  const picked = summary.data?.courses.find((k) => k.courseId === course);
  const history = (records.data ?? [])
    .filter((r) => !course || r.courseId === course)
    .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate) || b.startTime.localeCompare(a.startTime))
    .slice(0, 30);

  return (
    <Screen title="Attendance" refreshing={records.isRefetching} onRefresh={() => Promise.all([summary.refetch(), records.refetch()])}>
      <Muted style={{ marginTop: -space.sm }}>
        Goal {threshold}% per course. Late counts as attended; excused classes are left out.
      </Muted>

      {summary.isLoading && !summary.data ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : summary.isError && !summary.data ? (
        <LoadError what="your courses" onRetry={() => void summary.refetch()} />
      ) : !summary.data?.courses.length ? (
        <Empty icon="book-open" title="No courses yet" text="When you are enrolled in a course, its attendance shows up here." />
      ) : (
        <CourseList courses={summary.data.courses} threshold={threshold} selected={course} onPress={(id) => setCourse(course === id ? null : id)} />
      )}

      <H2 action={course ? <Chip label="All courses" onPress={() => setCourse(null)} /> : undefined}>
        {picked ? `${picked.courseCode} history` : 'Recent classes'}
      </H2>
      {history.length === 0 ? (
        <Empty icon="clock" text="No classes recorded yet." />
      ) : (
        <Card style={{ paddingVertical: space.xs, paddingHorizontal: 0 }}>
          {history.map((r, i) => (
            <View
              key={r.id}
              accessible
              accessibilityLabel={`${r.courseCode}, ${shortDate(r.sessionDate)}, ${STATUS_LABEL[r.status] ?? r.status}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.text }}>{r.courseCode}</Text>
                <Muted style={{ fontSize: 12 }}>
                  {shortDate(r.sessionDate)}
                  {r.markSource === 'qr' ? ' · QR' : ''}
                </Muted>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor(r.status, c) }} />
                <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.text }}>{STATUS_LABEL[r.status] ?? r.status}</Text>
              </View>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
