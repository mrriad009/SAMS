import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { useAuth } from '../../src/auth';
import { classNow, clock, isoDay, minutes } from '../../src/dates';
import { fonts, useTheme } from '../../src/theme';
import { Avatar, Card, Empty, H2, HeaderButton, ListGroup, ListRow, Muted, Pressy, Screen, SkeletonCard, space, useCountUp } from '../../src/ui';

interface Dashboard { totalStudents: number; totalCourses: number; todaySessions: number }
interface RoutineSlot { id: string; courseId: string; courseCode: string; semester: number; section: string | null; dayOfWeek: number; startTime: string; endTime: string; roomNumber?: string | null; teacherAcronym?: string | null }

const greeting = () => {
  return new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
};

export default function StaffToday() {
  const c = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const p = user?.profile;
  const isCr = p?.staffType === 'cr';
  const stats = useQuery({ queryKey: ['staff-dashboard'], queryFn: get<Dashboard>('/admin/reports/dashboard') });
  const leave = useQuery({ queryKey: ['leave-inbox', 'pending'], queryFn: get<unknown[]>('/admin/leave', { status: 'pending' }) });
  // a CR's day is one class's routine; teachers and admins see the numbers and the inbox
  const routine = useQuery({
    queryKey: ['staff-routine', p?.semester, p?.department],
    queryFn: get<RoutineSlot[]>('/admin/routine', { semester: p?.semester, department: p?.department }),
    enabled: isCr,
  });

  const mine = (routine.data ?? []).filter((s) => s.semester === p?.semester && (!s.section || s.section === p?.section));
  const today = mine.filter((s) => s.dayOfWeek === isoDay()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const live = classNow(mine, now, 15, 30);
  const next = today.find((s) => minutes(s.startTime) > nowMin);
  const pending = leave.data?.length ?? 0;
  const open = (path: '/(staff)/attendance' | '/session-qr', s: RoutineSlot) => router.push({ pathname: path, params: { courseId: s.courseId, courseCode: s.courseCode } });

  return (
    <Screen
      header={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Pressy accessibilityRole="button" accessibilityLabel="Open account" onPress={() => router.push('/(staff)/account')}>
            <Avatar name={user?.name} url={user?.avatarUrl} size={48} />
          </Pressy>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>{greeting()}</Text>
            <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.5, color: c.text }}>
              {user?.name}
            </Text>
          </View>
          <HeaderButton icon="inbox" label={`Leave requests${pending ? `, ${pending} waiting` : ''}`} dot={pending > 0} onPress={() => router.push('/leave-inbox')} />
        </View>
      }
      refreshing={stats.isRefetching}
      onRefresh={() => Promise.all([stats.refetch(), leave.refetch(), routine.refetch()])}
    >
      {isCr &&
        (routine.isLoading && !routine.data ? (
          <SkeletonCard lines={2} />
        ) : (
          <NowCard slot={live ?? next} live={!!live} onTake={(s) => open('/(staff)/attendance', s)} onQr={(s) => open('/session-qr', s)} />
        ))}

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Stat label="Students" value={stats.data?.totalStudents} />
        <Stat label="Courses" value={stats.data?.totalCourses} />
        <Stat label="Classes today" value={isCr ? (routine.data ? today.length : undefined) : stats.data?.todaySessions} />
      </View>

      <ListGroup title="Manage">
        <ListRow icon="inbox" label="Leave requests" value={pending ? `${pending} waiting` : 'All reviewed'} tint={pending ? c.warning : c.success} onPress={() => router.push('/leave-inbox')} />
        <ListRow icon="volume-2" label="Announcements" onPress={() => router.push('/announce')} />
        <ListRow icon="check-square" label="Take attendance" onPress={() => router.push('/(staff)/attendance')} />
        <ListRow icon="users" label="Students" onPress={() => router.push('/students')} />
        <ListRow icon="bar-chart-2" label="Reports" value="PDF, Excel" onPress={() => router.push('/reports')} />
        <ListRow icon="calendar" label="Routine" onPress={() => router.push('/class-routine')} />
      </ListGroup>

      {isCr && (
        <>
          <H2>Today's classes</H2>
          {today.length === 0 ? (
            <Empty icon="sun" text="No classes on the routine today" />
          ) : (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {today.map((s, i) => {
                const done = minutes(s.endTime) <= nowMin;
                const on = s.id === live?.id;
                return (
                  <Pressy key={s.id} accessibilityRole="button" accessibilityLabel={`${s.courseCode}, ${clock(s.startTime)}, take attendance`} onPress={() => open('/(staff)/attendance', s)} scaleTo={0.99}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider, opacity: done && !on ? 0.55 : 1 }}>
                      <View style={{ width: 74 }}>
                        <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.text, fontVariant: ['tabular-nums'] }}>{clock(s.startTime)}</Text>
                        <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: c.faint, fontVariant: ['tabular-nums'] }}>{clock(s.endTime)}</Text>
                      </View>
                      <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: on ? c.primary : c.track }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{s.courseCode}</Text>
                        <Muted style={{ fontSize: 13 }} lines={1}>
                          {[s.roomNumber, s.teacherAcronym].filter(Boolean).join(' · ') || 'Room not set'}
                        </Muted>
                      </View>
                      {on ? <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.primary }}>Now</Text> : done ? <Muted style={{ fontSize: 12 }}>Ended</Muted> : null}
                    </View>
                  </Pressy>
                );
              })}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

/** The class on now, in the website's dark "Get started" style, with the two things a CR does in class. */
function NowCard({ slot, live, onTake, onQr }: { slot?: RoutineSlot; live: boolean; onTake: (s: RoutineSlot) => void; onQr: (s: RoutineSlot) => void }) {
  const c = useTheme();
  if (!slot) {
    return (
      <Card style={{ gap: space.xs }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.muted }}>Done for today</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.4, color: c.text }}>No more classes</Text>
        <Muted>Attendance for earlier classes can still be taken from the Attendance tab.</Muted>
      </Card>
    );
  }
  return (
    <View style={{ borderRadius: 24, backgroundColor: c.ink, padding: space.xl, gap: space.lg }}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {live && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ADE80' }} />}
          <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.onInk, opacity: 0.7 }}>
            {live ? 'On now' : 'Next class'} · {clock(slot.startTime)}–{clock(slot.endTime)}
          </Text>
        </View>
        <Text style={{ fontFamily: fonts.display, fontSize: 34, letterSpacing: -1, color: c.onInk }}>{slot.courseCode}</Text>
        {!!slot.roomNumber && <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: c.onInk, opacity: 0.7 }}>{slot.roomNumber}</Text>}
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Pressy accessibilityRole="button" accessibilityLabel={`Take attendance for ${slot.courseCode}`} onPress={() => onTake(slot)} style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: c.onInk, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Feather name="check-square" size={17} color={c.ink} />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.ink }}>Take attendance</Text>
        </Pressy>
        <Pressy accessibilityRole="button" accessibilityLabel={`Show the check-in QR code for ${slot.courseCode}`} onPress={() => onQr(slot)} style={{ width: 96, height: 48, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Feather name="grid" size={17} color={c.onInk} />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.onInk }}>QR</Text>
        </Pressy>
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  const c = useTheme();
  const n = useCountUp(value ?? 0);
  return (
    <Card style={{ flex: 1, padding: space.lg, gap: 2 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.8, color: c.text, fontVariant: ['tabular-nums'] }}>{value == null ? '–' : n}</Text>
      <Muted style={{ fontSize: 12 }} lines={1}>
        {label}
      </Muted>
    </Card>
  );
}
