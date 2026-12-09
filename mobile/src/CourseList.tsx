import { Text, View } from 'react-native';
import { outlook } from './attendance';
import { attendanceColor, fonts, useTheme } from './theme';
import { Badge, Bar, Card, FadeIn, Muted, space } from './ui';

export interface CourseStat { courseId: string; courseCode: string; courseName: string; total: number; present: number; percentage: number }

/** One card per course: percentage, progress bar and what it takes to stay on track. */
export function CourseList({ courses, threshold, onPress, selected }: { courses: CourseStat[]; threshold: number; onPress?: (id: string) => void; selected?: string | null }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.md }}>
      {courses.map((k, i) => {
        const color = k.total ? attendanceColor(k.percentage, threshold, c) : c.faint;
        const { need, canMiss } = outlook(k.present, k.total, threshold);
        const note = !k.total ? 'No classes yet' : need > 0 ? `Attend ${need === Infinity ? 'every' : need} more` : canMiss > 0 ? `Can miss ${canMiss}` : 'On the line';
        return (
          <FadeIn key={k.courseId} delay={Math.min(i, 6) * 40}>
            <Card
              onPress={onPress && (() => onPress(k.courseId))}
              label={`${k.courseCode}, ${k.total ? `${k.percentage} percent` : 'no classes yet'}`}
              style={{ gap: space.md, borderColor: selected === k.courseId ? c.primary : c.border, borderWidth: selected === k.courseId ? 1.5 : undefined }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: c.text }}>{k.courseCode}</Text>
                  {k.courseName !== k.courseCode && <Muted lines={1} style={{ fontSize: 13 }}>{k.courseName}</Muted>}
                </View>
                <Text style={{ fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.5, color, fontVariant: ['tabular-nums'] }}>{k.total ? `${k.percentage}%` : '—'}</Text>
              </View>
              <Bar value={k.total ? k.percentage : 0} color={color} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Muted style={{ fontSize: 13, fontVariant: ['tabular-nums'] }}>
                  {k.total ? `${k.present} of ${k.total} attended` : 'No classes recorded yet'}
                </Muted>
                {k.total > 0 && <Badge label={note} color={need > 0 ? color : c.success} icon={need > 0 ? 'trending-up' : 'check'} />}
              </View>
            </Card>
          </FadeIn>
        );
      })}
    </View>
  );
}
