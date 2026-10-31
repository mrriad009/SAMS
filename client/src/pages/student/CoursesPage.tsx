import { useMemo, useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronDown, Plus, RefreshCw } from 'lucide-react';
import { studentApi } from '@/services/endpoints';
import { useAuth } from '@/hooks/useAuth';
import type { Course, StudentProfile } from '@/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SelectField } from '@/components/ui/select-field';
import { SEMESTERS, termLabel } from '@/config/academic';

function CourseRow({ course, retake, action }: { course: Course; retake?: boolean; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-4 px-5 py-3.5">
      <span className="hidden w-24 shrink-0 font-mono text-xs text-muted-foreground sm:block">{course.courseCode}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{course.courseName}</p>
        <p className="text-xs text-muted-foreground">
          <span className="font-mono sm:hidden">{course.courseCode} · </span>
          {termLabel()} {course.semester}
          {course.teacherName && ` · ${course.teacherName}`}
          {retake && <span className="font-medium text-warning"> · Retake</span>}
        </p>
      </div>
      {action}
    </li>
  );
}

function CourseList({
  loading,
  courses,
  empty,
  row,
}: {
  loading: boolean;
  courses: Course[] | undefined;
  empty: string;
  row: (c: Course) => ReactNode;
}) {
  if (loading) return <Skeleton className="h-32 rounded-2xl" />;
  if (!courses?.length) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-muted-foreground dark:border-white/10">
        {empty}
      </p>
    );
  }
  return (
    <Card>
      <ul className="divide-y divide-slate-200 dark:divide-white/10">{courses.map(row)}</ul>
    </Card>
  );
}

function SectionTitle({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h3 className="flex items-baseline gap-2 font-display text-lg font-semibold">
      {children}
      {count != null && <span className="text-sm font-normal text-muted-foreground">{count}</span>}
    </h3>
  );
}

export default function StudentCoursesPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const profile = user?.profile as StudentProfile | undefined;
  const currentSemester = profile?.semester ?? 8;

  const pastSemesters = useMemo(() => SEMESTERS.filter((s) => s < currentSemester), [currentSemester]);

  const [retakeSemester, setRetakeSemester] = useState<string>(
    pastSemesters.length ? String(pastSemesters[pastSemesters.length - 1]) : ''
  );
  const [showRetake, setShowRetake] = useState(false);

  const { data: courses, isLoading: loadingEnrolled } = useQuery({
    queryKey: ['student-courses'],
    queryFn: async () => (await studentApi.courses()).data.data,
  });

  const { data: available, isLoading: loadingAvailable } = useQuery({
    queryKey: ['student-courses-available'],
    queryFn: async () => (await studentApi.availableCourses()).data.data,
  });

  const { data: retakeCourses, isLoading: loadingRetake } = useQuery({
    queryKey: ['student-courses-retake', retakeSemester],
    queryFn: async () =>
      (await studentApi.retakeCourses(retakeSemester ? Number(retakeSemester) : undefined)).data.data,
    enabled: pastSemesters.length > 0 && showRetake,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['student-courses'] });
    queryClient.invalidateQueries({ queryKey: ['student-courses-available'] });
    queryClient.invalidateQueries({ queryKey: ['student-courses-retake'] });
  };

  const enrollMutation = useMutation({
    mutationFn: ({ id, retake }: { id: string; retake?: boolean }) =>
      studentApi.enrollCourse(id, retake ? { retake: true } : undefined),
    onSuccess: (_data, vars) => {
      toast.success(vars.retake ? 'Added as a retake' : 'Enrolled in course');
      invalidate();
    },
    onError: () => toast.error('Could not enroll in course'),
  });

  const dropMutation = useMutation({
    mutationFn: (id: string) => studentApi.dropCourse(id),
    onSuccess: () => {
      toast.success('Dropped from course');
      invalidate();
    },
    onError: () => toast.error('Could not drop course'),
  });

  const semesterLabel = profile?.semester ? `${termLabel()} ${profile.semester}` : 'your current semester';
  const deptLabel = profile?.department || 'your department';

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-10">
      <div>
        <h2 className="font-display text-3xl font-semibold tracking-tight">My Courses</h2>
        <p className="text-muted-foreground">
          {deptLabel} · {semesterLabel}
          {profile?.section && ` · Section ${profile.section}`}
        </p>
      </div>

      <section className="space-y-3">
        <SectionTitle count={courses?.length}>Enrolled</SectionTitle>
        <CourseList
          loading={loadingEnrolled}
          courses={courses}
          empty="You are not enrolled in any course yet. Enroll from the list below."
          row={(c) => (
            <CourseRow
              key={c.id}
              course={c}
              retake={c.semester < currentSemester}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-muted-foreground hover:bg-danger/10 hover:text-danger"
                  disabled={dropMutation.isPending}
                  onClick={() => dropMutation.mutate(c.id)}
                >
                  Drop
                </Button>
              }
            />
          )}
        />
      </section>

      <section className="space-y-3">
        <SectionTitle count={available?.length}>Available this semester</SectionTitle>
        <CourseList
          loading={loadingAvailable}
          courses={available}
          empty={`No other courses are open for ${semesterLabel}.`}
          row={(c) => (
            <CourseRow
              key={c.id}
              course={c}
              action={
                <Button
                  size="sm"
                  className="shrink-0"
                  disabled={enrollMutation.isPending}
                  onClick={() => enrollMutation.mutate({ id: c.id })}
                >
                  <Plus className="h-4 w-4" />
                  Enroll
                </Button>
              }
            />
          )}
        />
      </section>

      {pastSemesters.length > 0 && (
        <section className="space-y-3">
          <button
            type="button"
            aria-expanded={showRetake}
            onClick={() => setShowRetake((v) => !v)}
            className="flex w-full items-center justify-between rounded-2xl border border-slate-200 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
          >
            <span>
              <span className="block font-medium">Retake a course from a past semester</span>
              <span className="text-sm text-muted-foreground">Courses from earlier semesters in {deptLabel}.</span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${showRetake ? 'rotate-180' : ''}`} />
          </button>

          {showRetake && (
            <div className="space-y-3">
              <SelectField
                className="sm:w-56"
                aria-label="Past semester"
                value={retakeSemester}
                onChange={(e) => setRetakeSemester(e.target.value)}
              >
                <option value="">All past semesters</option>
                {[...pastSemesters].reverse().map((s) => (
                  <option key={s} value={s}>
                    {termLabel()} {s}
                  </option>
                ))}
              </SelectField>
              <CourseList
                loading={loadingRetake}
                courses={retakeCourses}
                empty={
                  retakeSemester
                    ? `No courses left to retake from ${termLabel()} ${retakeSemester}.`
                    : 'No past-semester courses to retake.'
                }
                row={(c) => (
                  <CourseRow
                    key={c.id}
                    course={c}
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        disabled={enrollMutation.isPending}
                        onClick={() => enrollMutation.mutate({ id: c.id, retake: true })}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Retake
                      </Button>
                    }
                  />
                )}
              />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
