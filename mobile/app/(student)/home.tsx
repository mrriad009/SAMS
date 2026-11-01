import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import { get } from '../../src/api';
import { useAuth } from '../../src/auth';
import { outlookText } from '../../src/attendance';
import { clock, isoDay, plain, shortDate } from '../../src/dates';
import { fonts, useTheme } from '../../src/theme';
import { Avatar, LoadError, Badge, Card, Empty, FadeIn, H2, IconBubble, Muted, Pressy, Screen, Skeleton, SkeletonCard, space, type IconName } from '../../src/ui';

export interface Summary {
  courses: Array<{ courseId: string; courseCode: string; courseName: string; total: number; present: number; percentage: number; belowThreshold: boolean }>;
  overall: { total: number; present: number; percentage: number; belowThreshold: boolean };
  threshold: number;
}
export interface Slot { id: string; dayOfWeek: number; startTime: string; endTime: string; roomNumber?: string | null; courseCode: string; courseName: string; teacherAcronym?: string | null }
export interface Announcement { id: string; title: string; content: string; isPinned: boolean; createdAt: string; authorName?: string }

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function StudentHome() {
  const router = useRouter();
  const c = useTheme();
  const { user } = useAuth();
  const summary = useQuery({ queryKey: ['summary'], queryFn: get<Summary>('/student/attendance/summary') });
  const routine = useQuery({ queryKey: ['routine'], queryFn: get<Slot[]>('/student/routine') });
  const news = useQuery({ queryKey: ['announcements'], queryFn: get<Announcement[]>('/student/announcements') });
  const unread = useQuery({ queryKey: ['unread'], queryFn: get<{ count: number }>('/student/notifications/unread-count') });

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const today = (routine.data ?? []).filter((s) => s.dayOfWeek === isoDay()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const nextId = today.find((s) => minutes(s.endTime) > nowMin)?.id;
  const left = today.filter((s) => minutes(s.endTime) > nowMin).length;
  const pinned = (news.data ?? []).filter((a) => a.isPinned).slice(0, 2);
  const overall = summary.data?.overall;
  const threshold = summary.data?.threshold ?? 75;
  const behind = (summary.data?.courses ?? []).filter((k) => k.total > 0 && k.percentage < threshold).length;
  // "Md." / "Mst." are honorifics, not what friends call you
  const firstName = (user?.name ?? '').split(' ').filter((w) => w && !/^(md|mst|sk|mr|ms|mrs)\.?$/i.test(w))[0] ?? user?.name ?? '';
  const refresh = () => Promise.all([summary.refetch(), routine.refetch(), news.refetch(), unread.refetch()]);

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Pressy accessibilityRole="button" accessibilityLabel="Open profile" onPress={() => router.push('/(student)/profile')}>
        <Avatar name={user?.name} url={user?.avatarUrl} size={48} />
      </Pressy>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>{greeting()}</Text>
        <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.5, color: c.text }}>
          {firstName}
        </Text>
      </View>
      <HeaderButton icon="bell" label={`Inbox${unread.data?.count ? `, ${unread.data.count} unread` : ''}`} dot={!!unread.data?.count} onPress={() => router.push('/(student)/inbox')} />
      <HeaderButton icon="maximize" label="Scan attendance QR code" solid onPress={() => router.push('/check-in')} />
    </View>
  );

  return (
    <Screen header={header} refreshing={summary.isRefetching} onRefresh={refresh}>
      {/* the one number students open the app for, on the brand colour */}
      <FadeIn>
        <Pressy accessibilityRole="button" accessibilityLabel="Overall attendance, open details" onPress={() => router.push('/(student)/attendance')} scaleTo={0.98}>
          <LinearGradient colors={['#3D7BFF', '#2350E0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: space.xl, gap: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: 'rgba(255,255,255,0.85)' }}>Overall attendance</Text>
              <Feather name="chevron-right" size={20} color="rgba(255,255,255,0.8)" />
            </View>
            {summary.isLoading && !summary.data ? (
              <Skeleton height={96} style={{ opacity: 0.25 }} />
            ) : summary.isError && !summary.data ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: 'rgba(255,255,255,0.9)' }}>Could not load your attendance. Pull down to try again.</Text>
            ) : overall && overall.total > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
                <WhiteRing value={overall.percentage} />
                <View style={{ flex: 1, gap: space.sm }}>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: '#fff', fontVariant: ['tabular-nums'] }}>
                    {overall.present} of {overall.total} classes
                  </Text>
                  <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Feather name={overall.belowThreshold ? 'alert-triangle' : 'check'} size={12} color={overall.belowThreshold ? c.danger : c.success} />
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: overall.belowThreshold ? c.danger : c.success }}>
                      {overall.belowThreshold ? `Below ${threshold}%` : `On track`}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.9)' }}>{outlookText(overall.present, overall.total, threshold)}</Text>
                </View>
              </View>
            ) : (
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.9)' }}>
                No classes recorded yet. Your attendance shows here after your first class.
              </Text>
            )}
            {overall && overall.total > 0 && (
              <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', paddingTop: space.md }}>
                <Stat value={summary.data?.courses.length ?? 0} label="Courses" />
                <Stat value={behind} label={`Below ${threshold}%`} />
                <Stat value={left} label="Classes left today" />
              </View>
            )}
          </LinearGradient>
        </Pressy>
      </FadeIn>

      <FadeIn delay={60} style={{ flexDirection: 'row', gap: space.md }}>
        <QuickAction icon="maximize" label="Scan QR" onPress={() => router.push('/check-in')} />
        <QuickAction icon="calendar" label="Leave" onPress={() => router.push('/leave')} />
        <QuickAction icon="clock" label="Routine" onPress={() => router.push('/(student)/routine')} />
      </FadeIn>

      <FadeIn delay={100} style={{ gap: space.md }}>
        <H2 action={<Muted style={{ fontSize: 13 }}>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</Muted>}>Today</H2>
        {routine.isLoading && !routine.data ? (
          <SkeletonCard lines={2} />
        ) : routine.isError && !routine.data ? (
          <LoadError what="today's classes" onRetry={() => void routine.refetch()} />
        ) : today.length === 0 ? (
          <Empty icon="coffee" title="No classes today" text="Your week is in the Routine tab." />
        ) : (
          <Card style={{ paddingVertical: space.sm, paddingHorizontal: 0 }}>
            {today.map((s, i) => {
              const live = minutes(s.startTime) <= nowMin && nowMin < minutes(s.endTime);
              const done = minutes(s.endTime) <= nowMin;
              const dot = live ? c.success : s.id === nextId ? c.primary : c.track;
              return (
                <View key={s.id} style={{ flexDirection: 'row', gap: space.md, paddingHorizontal: space.xl, opacity: done ? 0.5 : 1 }}>
                  {/* timeline rail */}
                  <View style={{ alignItems: 'center', width: 12 }}>
                    <View style={{ width: 2, flex: 1, backgroundColor: i ? c.track : 'transparent' }} />
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: dot, borderWidth: 2, borderColor: c.surface }} />
                    <View style={{ width: 2, flex: 1, backgroundColor: i < today.length - 1 ? c.track : 'transparent' }} />
                  </View>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{s.courseCode}</Text>
                      <Muted style={{ fontSize: 13, fontVariant: ['tabular-nums'] }}>
                        {clock(s.startTime)} – {clock(s.endTime)} · Room {s.roomNumber ?? '—'}
                      </Muted>
                    </View>
                    {live ? <Badge label="Now" color={c.success} /> : s.id === nextId ? <Badge label="Next" color={c.primary} /> : done ? <Feather name="check" size={16} color={c.muted} /> : null}
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </FadeIn>

      {pinned.length > 0 && (
        <FadeIn delay={140} style={{ gap: space.md }}>
          <H2
            action={
              <Pressable accessibilityRole="button" onPress={() => router.push('/(student)/inbox')} hitSlop={12}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.primary }}>See all</Text>
              </Pressable>
            }
          >
            Announcements
          </H2>
          {pinned.map((a) => (
            <Card key={a.id} style={{ flexDirection: 'row', gap: space.md, padding: space.lg }} onPress={() => router.push('/(student)/inbox')} label={`Announcement: ${a.title}`}>
              <IconBubble icon="bookmark" color={c.warning} size={40} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{a.title}</Text>
                <Muted lines={2}>{plain(a.content)}</Muted>
                <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: c.muted }}>{shortDate(a.createdAt)}</Text>
              </View>
            </Card>
          ))}
        </FadeIn>
      )}
    </Screen>
  );
}

function WhiteRing({ value, size = 104 }: { value: number; size?: number }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} fill="none" />
        {value > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke="#fff" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(len * Math.min(value, 100)) / 100} ${len}`} />}
      </Svg>
      <Text style={{ fontFamily: fonts.display, fontSize: 28, letterSpacing: -1, color: '#fff', fontVariant: ['tabular-nums'] }}>{value}%</Text>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={{ fontFamily: fonts.display, fontSize: 20, color: '#fff', fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: 'rgba(255,255,255,0.8)' }}>{label}</Text>
    </View>
  );
}

function HeaderButton({ icon, label, onPress, dot, solid }: { icon: IconName; label: string; onPress: () => void; dot?: boolean; solid?: boolean }) {
  const c = useTheme();
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? c.ink : c.surface, borderWidth: solid ? 0 : 1, borderColor: c.border }}
    >
      <Feather name={icon} size={19} color={solid ? c.onInk : c.text} />
      {dot && <View style={{ position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: c.danger, borderWidth: 2, borderColor: c.surface }} />}
    </Pressy>
  );
}

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Card onPress={onPress} label={label} style={{ flex: 1, alignItems: 'center', gap: space.sm, paddingVertical: space.lg, paddingHorizontal: space.sm }}>
      <IconBubble icon={icon} color={c.primary} size={44} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.text }}>{label}</Text>
    </Card>
  );
}
