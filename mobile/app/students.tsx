import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { get } from '../src/api';
import { useAuth } from '../src/auth';
import { fonts, useTheme } from '../src/theme';
import { Avatar, Card, Empty, Field, HeaderButton, LoadError, Muted, Pressy, Screen, SkeletonCard, space } from '../src/ui';

interface Student { id: string; studentId: string; name: string; avatarUrl: string | null; semester: number; section: string }

/** The website's Students page: the class list, searchable, each row opening that student's attendance. */
export default function Students() {
  const c = useTheme();
  const router = useRouter();
  const p = useAuth().user?.profile;
  const [search, setSearch] = useState('');
  const q = search.trim();
  // the server scopes a CR to their own section; 100 is its page cap, search narrows past that
  const list = useQuery({ queryKey: ['students', q], queryFn: get<Student[]>('/admin/students', { search: q || undefined, limit: 100 }) });
  const rows = list.data ?? [];

  return (
    <Screen
      title="Students"
      eyebrow={p?.section ? `Semester ${p.semester} · Section ${p.section}` : undefined}
      right={<HeaderButton icon="x" label="Close" onPress={() => router.back()} />}
      refreshing={list.isRefetching}
      onRefresh={() => list.refetch()}
    >
      <Field label="Search" icon="search" autoCapitalize="none" autoCorrect={false} value={search} onChangeText={setSearch} placeholder="Name or student ID" />
      {list.isLoading && !list.data ? (
        <SkeletonCard lines={4} />
      ) : list.isError && !list.data ? (
        <LoadError onRetry={() => list.refetch()} what="students" />
      ) : rows.length === 0 ? (
        <Empty icon="users" text={q ? `Nobody matches ${q}` : 'No students yet'} />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {rows.map((s, i) => (
            <Pressy key={s.id} accessibilityRole="button" accessibilityLabel={`${s.name}, ${s.studentId}`} onPress={() => router.push({ pathname: '/lookup', params: { id: s.studentId } })} scaleTo={0.99}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider }}>
                <Avatar name={s.name} url={s.avatarUrl} size={36} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, color: c.text }}>{s.name}</Text>
                  <Muted style={{ fontSize: 13, fontVariant: ['tabular-nums'] }}>
                    {s.studentId}
                    {!p?.section ? ` · ${s.semester}${s.section}` : ''}
                  </Muted>
                </View>
              </View>
            </Pressy>
          ))}
        </Card>
      )}
      {rows.length === 100 && <Muted style={{ textAlign: 'center', fontSize: 13 }}>Showing the first 100. Search to find others.</Muted>}
    </Screen>
  );
}
