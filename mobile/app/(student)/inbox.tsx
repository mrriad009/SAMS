import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, get } from '../../src/api';
import { plain, shortDate } from '../../src/dates';
import { useOnline } from '../../src/offline';
import { fonts, useTheme, type Palette } from '../../src/theme';
import { Card, Chip, Empty, FadeIn, IconBubble, Muted, Screen, SkeletonCard, space, type IconName } from '../../src/ui';
import type { Announcement } from './home';

interface Note { id: string; title: string; message: string; type: string; isRead: boolean; createdAt: string; referenceType?: string | null }

/** An icon and colour per kind of alert, so the list scans at a glance. */
function look(n: Note, c: Palette): { icon: IconName; color: string } {
  if (n.type === 'low_attendance') return { icon: 'alert-triangle', color: c.danger };
  if (n.type === 'leave_update') return { icon: 'calendar', color: /reject/i.test(`${n.title} ${n.message}`) ? c.danger : c.success };
  if (n.type === 'announcement') return { icon: 'volume-2', color: c.primary };
  if (n.type === 'session_reminder') return { icon: 'clock', color: c.warning };
  if (n.referenceType === 'attendance') {
    const absent = /absent/i.test(`${n.title} ${n.message}`);
    return { icon: absent ? 'x-circle' : 'check-circle', color: absent ? c.danger : c.success };
  }
  return { icon: 'bell', color: c.primary };
}

export default function Inbox() {
  const c = useTheme();
  const online = useOnline();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'alerts' | 'news'>('alerts');
  const notes = useQuery({ queryKey: ['notifications'], queryFn: get<Note[]>('/student/notifications') });
  const news = useQuery({ queryKey: ['announcements'], queryFn: get<Announcement[]>('/student/announcements') });

  const readAll = useMutation({
    mutationFn: () => api.patch('/student/notifications/read-all'),
    onSuccess: () => {
      qc.setQueryData<Note[]>(['notifications'], (old) => old?.map((n) => ({ ...n, isRead: true })));
      qc.setQueryData(['unread'], { count: 0 });
    },
  });
  const readOne = useMutation({
    mutationFn: (id: string) => api.patch(`/student/notifications/${id}/read`),
    onSuccess: (_r, id) => {
      qc.setQueryData<Note[]>(['notifications'], (old) => old?.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      void qc.invalidateQueries({ queryKey: ['unread'] });
    },
  });

  const unread = (notes.data ?? []).filter((n) => !n.isRead).length;
  const active = tab === 'alerts' ? notes : news;

  return (
    <Screen
      title="Inbox"
      refreshing={active.isRefetching}
      onRefresh={active.refetch}
      right={
        tab === 'alerts' && unread > 0 && online ? (
          <Pressable accessibilityRole="button" onPress={() => readAll.mutate()} hitSlop={12} style={{ paddingVertical: 6 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.primary }}>Mark all read</Text>
          </Pressable>
        ) : undefined
      }
    >
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Chip label="Alerts" count={unread || undefined} active={tab === 'alerts'} onPress={() => setTab('alerts')} />
        <Chip label="Announcements" active={tab === 'news'} onPress={() => setTab('news')} />
      </View>

      {active.isLoading && !active.data ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </>
      ) : tab === 'alerts' ? (
        !notes.data?.length ? (
          <Empty icon="bell-off" title="All caught up" text="Alerts about your attendance, leave and classes appear here." />
        ) : (
          notes.data.map((n, i) => {
            const { icon, color } = look(n, c);
            return (
              <FadeIn key={n.id} delay={Math.min(i, 6) * 40}>
                <Card
                  onPress={n.isRead || !online ? undefined : () => readOne.mutate(n.id)}
                  label={`${n.isRead ? '' : 'Unread. '}${n.title}. ${n.message}`}
                  style={{ flexDirection: 'row', gap: space.md, padding: space.lg }}
                >
                  <IconBubble icon={icon} color={color} size={40} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <Text style={{ flex: 1, fontFamily: n.isRead ? fonts.medium : fonts.semibold, fontSize: 15, color: c.text }}>{n.title}</Text>
                      {!n.isRead && <View accessibilityElementsHidden style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary }} />}
                    </View>
                    <Muted>{n.message}</Muted>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: c.muted }}>{shortDate(n.createdAt)}</Text>
                  </View>
                </Card>
              </FadeIn>
            );
          })
        )
      ) : !news.data?.length ? (
        <Empty icon="volume-2" title="No announcements" text="News from your department and class reps shows here." />
      ) : (
        news.data.map((a, i) => (
          <FadeIn key={a.id} delay={Math.min(i, 6) * 40}>
            <Card style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                {a.isPinned && <IconBubble icon="bookmark" color={c.warning} size={24} />}
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.muted }}>
                  {shortDate(a.createdAt)}
                  {a.authorName ? ` · ${a.authorName}` : ''}
                </Text>
              </View>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: c.text }}>{a.title}</Text>
              <Muted>{plain(a.content)}</Muted>
            </Card>
          </FadeIn>
        ))
      )}
    </Screen>
  );
}
