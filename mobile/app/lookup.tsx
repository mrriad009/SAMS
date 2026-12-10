import { useState } from 'react';
import { Keyboard, Linking, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { get } from '../src/api';
import { useAuth } from '../src/auth';
import { outlookText } from '../src/attendance';
import { CourseList, type CourseStat } from '../src/CourseList';
import { attendanceColor, fonts, useTheme } from '../src/theme';
import { Badge, Button, Card, Empty, Field, FadeIn, HeaderButton, ListGroup, ListRow, Muted, Ring, Screen, SkeletonCard, space } from '../src/ui';

interface PublicProfile {
  profile: { studentId: string; name: string; department: string; semester: number; section: string; email?: string | null; phone?: string | null; guardianName?: string | null; guardianPhone?: string | null };
  attendance: { courses: CourseStat[]; overall: { total: number; present: number; percentage: number; belowThreshold: boolean }; threshold: number };
}

/** The web app's public lookup: anyone with a student ID can see that student's attendance. Staff opening a student from their list also get the contact details. */
export default function Lookup() {
  const router = useRouter();
  const c = useTheme();
  const opened = useLocalSearchParams<{ id?: string }>().id;
  const role = useAuth().user?.role;
  const staff = !!opened && !!role && role !== 'student';
  const [input, setInput] = useState(opened ?? '');
  const [id, setId] = useState(opened ?? '');
  const result = useQuery({
    queryKey: [staff ? 'staff-student' : 'public-student', id],
    queryFn: get<PublicProfile>(staff ? `/admin/students/${encodeURIComponent(id)}/profile` : `/public/students/${encodeURIComponent(id)}`),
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
      title={opened ? 'Student' : 'Look up a student'}
      right={
        <HeaderButton icon="x" label="Close" onPress={() => router.back()} />
      }
    >
      {!opened && <Muted style={{ marginTop: -space.sm }}>Enter a student ID to see their attendance. No sign-in needed.</Muted>}
      {!opened && <Card style={{ gap: space.md }}>
        <Field label="Student ID" icon="hash" autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={input} onChangeText={setInput} onSubmitEditing={search} placeholder="e.g. 11220321018" />
        <Button label="Search" icon="search" onPress={search} disabled={!input.trim()} loading={result.isFetching} />
      </Card>}

      {!id ? null : result.isLoading ? (
        <SkeletonCard lines={4} />
      ) : notFound ? (
        <Empty icon="user-x" title="No student found" text={`Nobody has the ID ${id}. Check the number and try again.`} />
      ) : result.isError ? (
        <Empty icon="wifi-off" title="Could not search" text="Check your connection and try again" />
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
                  <Muted style={{ fontSize: 13 }}>{outlookText(overall.present, overall.total, threshold, false)}</Muted>
                </View>
              </View>
              )}
            </Card>
          </FadeIn>
          {staff && (data.profile.phone || data.profile.email || data.profile.guardianPhone) && (
            <ListGroup title="Contact">
              {!!data.profile.phone && <ListRow icon="phone" label="Phone" value={data.profile.phone} onPress={() => Linking.openURL(`tel:${data.profile.phone}`)} />}
              {!!data.profile.email && <ListRow icon="mail" label="Email" value={data.profile.email} onPress={() => Linking.openURL(`mailto:${data.profile.email}`)} />}
              {!!data.profile.guardianPhone && <ListRow icon="users" label={data.profile.guardianName || 'Guardian'} value={data.profile.guardianPhone} onPress={() => Linking.openURL(`tel:${data.profile.guardianPhone}`)} />}
            </ListGroup>
          )}
          <CourseList courses={data.attendance.courses} threshold={threshold} />
        </>
      ) : null}
    </Screen>
  );
}
