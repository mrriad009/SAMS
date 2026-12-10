import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Reanimated, { FadeOut } from 'react-native-reanimated';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, get } from '../src/api';
import { useOnline } from '../src/offline';
import { fonts, useTheme } from '../src/theme';
import { Chip, Empty, Field, HeaderButton, ListGroup, LoadError, Muted, Pressy, Screen, settle, SkeletonCard, space, success } from '../src/ui';

interface Course { id: string; courseCode: string; courseName: string; creditHours?: number; semester: number; teacherName?: string | null }
type Tab = 'mine' | 'add' | 'retake';

export default function Courses() {
  const c = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const online = useOnline();
  const [tab, setTab] = useState<Tab>('mine');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const mine = useQuery({ queryKey: ['my-courses'], queryFn: get<Course[]>('/student/courses') });
  const available = useQuery({ queryKey: ['courses-available'], queryFn: get<Course[]>('/student/courses/available'), enabled: tab === 'add' });
  const retake = useQuery({ queryKey: ['courses-retake'], queryFn: get<Course[]>('/student/courses/retake-available'), enabled: tab === 'retake' });
  const current = { mine, add: available, retake }[tab];

  const refreshAll = () =>
    Promise.all(['my-courses', 'courses-available', 'courses-retake', 'summary', 'routine'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  const enroll = async (k: Course) => {
    setBusy(k.id);
    try {
      await api.post(`/student/courses/${k.id}/enroll`, tab === 'retake' ? { retake: true } : {});
      success();
      await refreshAll();
    } catch (e) {
      Alert.alert('Could not add the course', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const drop = (k: Course) =>
    Alert.alert(`Drop ${k.courseCode}?`, 'Its attendance stays on record, but it leaves your routine and summary.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Drop',
        style: 'destructive',
        onPress: async () => {
          setBusy(k.id);
          try {
            await api.delete(`/student/courses/${k.id}/enroll`);
            success();
            await refreshAll();
          } catch (e) {
            Alert.alert('Could not drop the course', errorMessage(e));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  const q = query.trim().toLowerCase();
  const rows = (current.data ?? []).filter((k) => !q || k.courseCode.toLowerCase().includes(q) || k.courseName.toLowerCase().includes(q));

  return (
    <Screen title="Courses" right={<HeaderButton icon="x" label="Close" onPress={() => router.back()} />} refreshing={current.isRefetching} onRefresh={() => current.refetch()}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="My courses" active={tab === 'mine'} count={mine.data?.length} onPress={() => setTab('mine')} />
        <Chip label="Add" active={tab === 'add'} onPress={() => setTab('add')} />
        <Chip label="Retake" active={tab === 'retake'} onPress={() => setTab('retake')} />
      </ScrollView>
      {tab !== 'mine' && (current.data?.length ?? 0) > 8 && <Field label="Find a course" icon="search" value={query} onChangeText={setQuery} placeholder="CSE 4201" autoCorrect={false} autoCapitalize="characters" />}

      {current.isLoading && !current.data ? (
        <SkeletonCard lines={3} />
      ) : current.isError && !current.data ? (
        <LoadError onRetry={() => current.refetch()} what="courses" />
      ) : rows.length === 0 ? (
        <Empty
          icon="book-open"
          text={tab === 'mine' ? 'You are not enrolled in any course yet. Add one from the Add tab.' : tab === 'add' ? 'You are already in every course offered for your semester.' : 'No earlier courses to retake.'}
        />
      ) : (
        <ListGroup title={tab === 'mine' ? 'Enrolled' : tab === 'add' ? 'Your semester' : 'Earlier semesters'}>
          {rows.map((k) => (
            <Reanimated.View key={k.id} layout={settle} exiting={FadeOut.duration(180)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 64 }}>
              <View style={{ flex: 1, paddingVertical: space.md }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{k.courseCode}</Text>
                <Muted style={{ fontSize: 12 }} lines={1}>
                  {[k.courseName !== k.courseCode && k.courseName, k.creditHours && `${k.creditHours} credits`, tab === 'retake' && `Semester ${k.semester}`, k.teacherName].filter(Boolean).join(' · ') || ' '}
                </Muted>
              </View>
              <Pressy
                accessibilityRole="button"
                accessibilityLabel={tab === 'mine' ? `Drop ${k.courseCode}` : `Add ${k.courseCode}`}
                disabled={!online || !!busy}
                onPress={() => (tab === 'mine' ? drop(k) : void enroll(k))}
                style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: tab === 'mine' ? 'transparent' : c.ink, borderWidth: tab === 'mine' ? 1 : 0, borderColor: c.border, opacity: !online || (busy && busy !== k.id) ? 0.4 : 1 }}
              >
                <Feather name={tab === 'mine' ? 'minus' : 'plus'} size={15} color={tab === 'mine' ? c.muted : c.onInk} />
                <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: tab === 'mine' ? c.text : c.onInk }}>{busy === k.id ? '…' : tab === 'mine' ? 'Drop' : 'Add'}</Text>
              </Pressy>
            </Reanimated.View>
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}
