import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { clock, isoDay, WEEK_DAYS } from '../../src/dates';
import { fonts, useTheme } from '../../src/theme';
import { Badge, Card, Chip, Empty, FadeIn, Muted, Screen, SkeletonCard, space } from '../../src/ui';
import type { Slot } from './home';

export default function StudentRoutine() {
  const c = useTheme();
  const today = isoDay();
  const [day, setDay] = useState(today);
  const strip = useRef<ScrollView>(null);
  const routine = useQuery({ queryKey: ['routine'], queryFn: get<Slot[]>('/student/routine') });
  const all = routine.data ?? [];
  const slots = all.filter((s) => s.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const perDay = (d: number) => all.filter((s) => s.dayOfWeek === d).length;

  return (
    <Screen title="Routine" refreshing={routine.isRefetching} onRefresh={routine.refetch}>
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
        <Empty icon="coffee" title="No classes" text="Nothing is scheduled on this day." />
      ) : (
        slots.map((s, i) => (
          <FadeIn key={s.id} delay={i * 40}>
            <Card style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
              <View style={{ width: 68 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text, fontVariant: ['tabular-nums'] }}>{clock(s.startTime)}</Text>
                <Muted style={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>{clock(s.endTime)}</Muted>
              </View>
              <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.primary }} />
              <View style={{ flex: 1, gap: space.xs }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: c.text }}>{s.courseCode}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Badge label={`Room ${s.roomNumber ?? '—'}`} color={c.muted} icon="map-pin" />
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
