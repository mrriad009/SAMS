import { useState } from 'react';
import { Alert, Keyboard, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Reanimated from 'react-native-reanimated';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, get } from '../src/api';
import { useAuth } from '../src/auth';
import { shortDate } from '../src/dates';
import { useOnline } from '../src/offline';
import { fonts, useTheme } from '../src/theme';
import { Badge, Button, Card, Chip, Empty, enter, Field, H2, HeaderButton, Muted, Screen, settle, SkeletonCard, space, success } from '../src/ui';

interface Announcement { id: string; title: string; content: string; targetAudience: string; section?: string | null; isPinned: boolean; createdAt: string; authorName?: string }
const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function Announce() {
  const c = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const online = useOnline();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  // the server posts a CR's notice to their own section; teachers choose one, admins can reach everyone
  const fixedSection = user?.profile?.staffType === 'cr' ? user.profile.section ?? null : null;
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [section, setSection] = useState<string | null>(fixedSection ?? (isAdmin ? null : 'A'));
  const [saving, setSaving] = useState(false);
  const list = useQuery({ queryKey: ['staff-announcements'], queryFn: get<Announcement[]>('/admin/announcements') });

  const post = async () => {
    if (!title.trim() || !content.trim()) return;
    Keyboard.dismiss();
    setSaving(true);
    try {
      await api.post('/admin/announcements', {
        title: title.trim(),
        content: content.trim(),
        ...(section ? { targetAudience: 'section', section } : { targetAudience: 'all' }),
      });
      success();
      setTitle('');
      setContent('');
      await qc.invalidateQueries({ queryKey: ['staff-announcements'] });
    } catch (e) {
      Alert.alert('Could not post', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title="Announcements"
      right={<HeaderButton icon="x" label="Close" onPress={() => router.back()} />}
      refreshing={list.isRefetching}
      onRefresh={() => list.refetch()}
    >
      <Card style={{ gap: space.md }}>
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Class moved to room 402" maxLength={120} />
        <Field label="Message" value={content} onChangeText={setContent} placeholder="What should students know?" multiline numberOfLines={4} textAlignVertical="top" />
        {fixedSection ? (
          <Muted style={{ fontSize: 13 }}>Goes to section {fixedSection} and appears in their inbox.</Muted>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {isAdmin && <Chip label="Everyone" active={section == null} onPress={() => setSection(null)} />}
            {SECTIONS.map((x) => (
              <Chip key={x} label={`Section ${x}`} active={section === x} onPress={() => setSection(x)} />
            ))}
          </ScrollView>
        )}
        <Button label="Post announcement" icon="send" onPress={post} loading={saving} disabled={!online || !title.trim() || !content.trim()} />
      </Card>

      <H2>Posted</H2>
      {list.isLoading && !list.data ? (
        <SkeletonCard lines={2} />
      ) : !list.data?.length ? (
        <Empty icon="volume-2" text="Nothing posted yet" />
      ) : (
        <View style={{ gap: space.md }}>
          {list.data.map((a, i) => (
            <Reanimated.View key={a.id} entering={enter(i)} layout={settle}>
              <Card style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{a.title}</Text>
                  {a.isPinned && <Badge label="Pinned" color={c.primary} icon="bookmark" />}
                </View>
                <Muted lines={4}>{a.content}</Muted>
                <Muted style={{ fontSize: 12 }}>
                  {[a.authorName, shortDate(a.createdAt.slice(0, 10)), a.targetAudience === 'section' && a.section ? `Section ${a.section}` : 'Everyone'].filter(Boolean).join(' · ')}
                </Muted>
              </Card>
            </Reanimated.View>
          ))}
        </View>
      )}
    </Screen>
  );
}
