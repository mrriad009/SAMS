import { useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { get } from '../src/api';
import { outlookText } from '../src/attendance';
import { CourseList, type CourseStat } from '../src/CourseList';
import { attendanceColor, fonts, useTheme } from '../src/theme';
import { Badge, Button, Card, Empty, Field, FadeIn, Muted, Ring, Screen, SkeletonCard, space } from '../src/ui';

interface PublicProfile {
  profile: { studentId: string; name: string; department: string; semester: number; section: string };
  attendance: { courses: CourseStat[]; overall: { total: number; present: number; percentage: number; belowThreshold: boolean }; threshold: number };
}

/** The web app's public lookup: anyone with a student ID can see that student's attendance. */
export default function Lookup() {
  const router = useRouter();
  const c = useTheme();
  const [input, setInput] = useState('');
  const [id, setId] = useState('');
  const result = useQuery({
    queryKey: ['public-student', id],
    queryFn: get<PublicProfile>(`/public/students/${encodeURIComponent(id)}`),
    enabled: !!id,
    retry: false,
  });
  const notFound = (result.error as any)?.response?.status === 404;
  const data = result.data;
  const overall = data?.attendance.overall;
  const threshold = data?.attendance.threshold ?? 75;

  const search = () => {
    Keyboard.dismiss();
    setId(input.trim());
  };

  return (
    <Screen
      title="Look up a student"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} hitSlop={12} style={{ padding: 6 }}>
          <Feather name="x" size={24} color={c.text} />
        </Pressable>
      }
    >
      <Muted style={{ marginTop: -space.sm }}>Enter a student ID to see their attendance. No sign-in needed.</Muted>
      <Card style={{ gap: space.md }}>
        <Field label="Student ID" icon="hash" autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={input} onChangeText={setInput} onSubmitEditing={search} placeholder="e.g. 11220321018" />
        <Button label="Search" icon="search" onPress={search} disabled={!input.trim()} loading={result.isFetching} />
      </Card>

      {!id ? null : result.isLoading ? (
        <SkeletonCard lines={4} />
      ) : notFound ? (
        <Empty icon="user-x" title="No student found" text={`Nobody has the ID ${id}. Check the number and try again.`} />
      ) : result.isError ? (
        <Empty icon="wifi-off" title="Could not search" text="Check your connection and try again." />
      ) : data && overall ? (
        <>
          <FadeIn>
            <Card style={{ gap: space.lg }}>
              <View style={{ gap: 2 }}>
                <Text style={{ fontFamily: fonts.displaySemi, fontSize: 20, color: c.text }}>{data.profile.name}</Text>
                <Muted>
                  {data.profile.studentId} · Semester {data.profile.semester} · Section {data.profile.section}
                </Muted>
              </View>
              {overall.total === 0 ? (
                <Muted>No classes recorded yet this semester.</Muted>
              ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
                <Ring value={overall.percentage} color={attendanceColor(overall.percentage, threshold, c)} size={104} />
                <View style={{ flex: 1, gap: space.sm }}>
                  <Muted style={{ fontVariant: ['tabular-nums'] }}>
                    {overall.present} of {overall.total} classes attended
                  </Muted>
                  {overall.belowThreshold && <Badge label={`Below ${threshold}%`} color={c.danger} icon="alert-triangle" />}
                  <Muted style={{ fontSize: 13 }}>{outlookText(overall.present, overall.total, threshold)}</Muted>
                </View>
              </View>
              )}
            </Card>
          </FadeIn>
          <CourseList courses={data.attendance.courses} threshold={threshold} />
        </>
      ) : null}
    </Screen>
  );
}
