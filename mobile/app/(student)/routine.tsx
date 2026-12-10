import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { useAuth } from '../../src/auth';
import { clock, isoDay, WEEK_DAYS } from '../../src/dates';
import { fonts, useTheme } from '../../src/theme';
import { Badge, Card, Chip, Empty, FadeIn, HeaderButton, Muted, Screen, SkeletonCard, space } from '../../src/ui';
import type { Slot } from './home';

export default function StudentRoutine() {
  const c = useTheme();
  const today = isoDay();
  const [day, setDay] = useState(today);
  const strip = useRef<ScrollView>(null);
  const router = useRouter();
  const { user } = useAuth();
  // staff open this from Today: a CR sees their own class, teachers pick one
  const staff = !!user && user.role !== 'student';
  const p = user?.profile;
  const config = useQuery({ queryKey: ['config'], queryFn: get<{ currentSemester: number }>('/public/config'), enabled: staff && p?.semester == null });
  const semester = p?.semester ?? config.data?.currentSemester;
  const [section, setSection] = useState(p?.section ?? 'A');
  const routine = useQuery({
    queryKey: staff ? ['staff-routine', semester, p?.department] : ['routine'],
    queryFn: staff ? get<(Slot & { section: string | null })[]>('/admin/routine', { semester, department: p?.department }) : get<Slot[]>('/student/routine'),
    enabled: !staff || semester != null,
  });
  const all = (routine.data ?? []).filter((s) => !staff || !('section' in s) || !s.section || s.section === section);
  const slots = all.filter((s) => s.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const perDay = (d: number) => all.filter((s) => s.dayOfWeek === d).length;

  return (
    <Screen
      title="Routine"
      eyebrow={staff && semester != null ? `Semester ${semester} · Section ${section}` : undefined}
      right={staff ? <HeaderButton icon="x" label="Close" onPress={() => router.back()} /> : undefined}
      refreshing={routine.isRefetching}
      onRefresh={routine.refetch}
    >
      {staff && !p?.section && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {['A', 'B', 'C', 'D', 'E', 'F'].map((x) => (
            <Chip key={x} label={`Section ${x}`} active={section === x} onPress={() => setSection(x)} />
          ))}
        </ScrollView>
      )}
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} style={{ marginHorizontal: -space.xl }}>
        <View style={{ width: space.xl - space.sm }} />
        {WEEK_DAYS.map((d) => (
          // bring today's chip into view: late-week days sit off-screen on narrow phones
          <View key={d.value} onLayout={d.value === today ? (e) => strip.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - space.xl), animated: false }) : undefined}>
            <Chip label={d.value === today ? `${d.short} · Today` : d.short} count={perDay(d.value) || undefined} active={d.value === day} onPress={() => setDay(d.value)} />
          </View>
        ))}
        <View style={{ width: space.xl - space.sm }} />
      </ScrollView>

      {routine.isLoading && !routine.data ? (
        <SkeletonCard lines={2} />
      ) : slots.length === 0 ? (
        <Empty icon="coffee" title="No classes" text="Nothing is scheduled on this day" />
      ) : (
        slots.map((s, i) => (
          <FadeIn key={s.id} delay={i * 40}>
            <Card style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
              <View style={{ width: 84 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text, fontVariant: ['tabular-nums'] }}>{clock(s.startTime)}</Text>
                <Muted style={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>{clock(s.endTime)}</Muted>
              </View>
              <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.primary }} />
              <View style={{ flex: 1, gap: space.xs }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: c.text }}>{s.courseCode}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Badge label={s.roomNumber || 'Room not set'} color={c.muted} icon="map-pin" />
                  {!!s.teacherAcronym && <Badge label={s.teacherAcronym} color={c.muted} icon="user" />}
                </View>
              </View>
            </Card>
          </FadeIn>
        ))
      )}
    </Screen>
  );
}
