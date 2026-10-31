import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Info, Lock } from 'lucide-react';
import { SessionQrPanel } from '@/components/attendance/SessionQrPanel';
import { AlertPreferencesCard } from '@/components/shared/AlertPreferencesCard';
import { SyncStatus } from '@/components/shared/SyncStatus';
import { notifyOfflineChange } from '@/hooks/useOfflineSync';
import { applyLiveSheet } from '@/lib/live-attendance';
import { cacheRoster, enqueueAttendance, readRoster } from '@/lib/offline-store';
import { toast } from 'sonner';
import {
  CSE_DEPARTMENT,
  SECTIONS,
  SEMESTERS,
  studentIdSuffix,
  termLabel,
} from '@/config/academic';
import { useAppConfig } from '@/hooks/useAppMode';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { adminCoursesApi, adminSessionsApi } from '@/services/endpoints';
import type { AttendanceStatus, Course } from '@/types';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { formatMonthYear, formatStripLabel, isPastDate, isToday, toDateKey } from '@/lib/calendar-strip';

/** the date `days` away from `key` (YYYY-MM-DD) */
function shiftDay(key: string, days: number) {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

const STATUS_STYLE: Record<AttendanceStatus, { label: string; tile: string; dot: string }> = {
  present: { label: 'Present', tile: 'border-success/50 bg-success/10', dot: 'bg-success' },
  late: { label: 'Late', tile: 'border-warning/50 bg-warning/10', dot: 'bg-warning' },
  excused: { label: 'Excused', tile: 'border-sky-500/50 bg-sky-500/10', dot: 'bg-sky-500' },
  absent: { label: 'Absent', tile: 'border-slate-200 bg-surface dark:border-white/10 dark:bg-dark-surface', dot: 'bg-danger' },
};

export default function GeneralAttendancePage() {
  const queryClient = useQueryClient();
  const { data: appConfig } = useAppConfig();
  const { lockedSemester, lockedSection, attendanceTodayOnly, today } = useStaffPermissions();

  const defaultSemester = String(lockedSemester ?? appConfig?.currentSemester ?? 8);
  const defaultSection = lockedSection ?? 'E';

  const [semester, setSemester] = useState(defaultSemester);
  const [section, setSection] = useState(defaultSection);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedDate, setSelectedDate] = useState(today);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [records, setRecords] = useState<Record<string, AttendanceStatus>>({});
  const serverStatus = useRef<Record<string, AttendanceStatus>>({});
  const defaultsApplied = useRef(false);

  useEffect(() => {
    if (defaultsApplied.current || !appConfig) return;
    if (lockedSemester != null) setSemester(String(lockedSemester));
    else setSemester(String(appConfig.currentSemester));
    if (lockedSection) setSection(lockedSection);
    defaultsApplied.current = true;
  }, [appConfig, lockedSemester, lockedSection]);

  // a week around the chosen day; arrows move a week at a time
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDay(selectedDate, i - 3)), [selectedDate]);

  /** CR/teacher: only today is editable; admin can manage any date */
  const canManageAttendance = !attendanceTodayOnly || selectedDate === today;
  const isReadOnlyView = !canManageAttendance;


  const { data: courses } = useQuery({
    queryKey: ['courses', CSE_DEPARTMENT, semester],
    queryFn: async () =>
      (
        await adminCoursesApi.list({
          department: CSE_DEPARTMENT,
          semester: Number(semester),
        })
      ).data.data as Course[],
    enabled: !!semester,
  });

  const { data: sessions } = useQuery({
    queryKey: ['sessions', selectedCourse, selectedDate],
    queryFn: async () =>
      (await adminSessionsApi.list({ courseId: selectedCourse, dateFrom: selectedDate, dateTo: selectedDate }))
        .data.data,
    enabled: !!selectedCourse,
  });

  useEffect(() => {
    if (sessions?.length) {
      setSessionId(sessions[0].id);
    } else if (sessions && navigator.onLine) {
      setSessionId(null);
    }
  }, [sessions]);

  useEffect(() => {
    serverStatus.current = {};
  }, [sessionId]);

  const { data: sheet, refetch: refetchSheet } = useQuery({
    queryKey: ['attendance-sheet', sessionId],
    queryFn: async () => {
      const res = await adminSessionsApi.getAttendance(sessionId!);
      const data = res.data.data;
      setRecords((prev) => {
        const applied = applyLiveSheet(prev, serverStatus.current, data.sheet);
        serverStatus.current = applied.server;
        return applied.records;
      });
      void cacheRoster({
        sessionId,
        courseId: selectedCourse,
        date: selectedDate,
        section,
        sheet: data.sheet,
      });
      return data;
    },
    enabled: !!sessionId,
    refetchInterval: sessionId ? 2500 : false,
    retry: navigator.onLine ? 1 : false,
  });

  const { data: cachedRoster } = useQuery({
    queryKey: ['cached-roster', selectedCourse, selectedDate, section],
    queryFn: async () => (await readRoster(selectedCourse, selectedDate, section)) ?? null,
    enabled: !!selectedCourse && !sheet,
  });

  useEffect(() => {
    if (sheet || !cachedRoster) return;
    const initial: Record<string, AttendanceStatus> = {};
    cachedRoster.sheet.forEach((s) => {
      initial[s.studentDbId] = (s.attendance?.status as AttendanceStatus) || 'absent';
    });
    setRecords(initial);
    if (cachedRoster.sessionId) setSessionId(cachedRoster.sessionId);
  }, [cachedRoster, sheet]);

  const roster = useMemo(() => {
    const source = sheet?.sheet || cachedRoster?.sheet;
    if (!source) return [];
    const list = source.filter((s: { section: string }) => s.section === section);
    return [...list].sort((a: { studentId: string }, b: { studentId: string }) =>
      a.studentId.localeCompare(b.studentId, undefined, { numeric: true })
    );
  }, [sheet, cachedRoster, section]);

  const createSessionMutation = useMutation({
    mutationFn: () =>
      adminSessionsApi.create({
        courseId: selectedCourse,
        date: selectedDate,
        startTime: '09:00:00',
        endTime: '10:30:00',
        topic: 'Class',
        roomNumber: '—',
      }),
    onSuccess: (res) => {
      setSessionId(res.data.data.id);
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      toast.success('Class session started');
    },
  });

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!canManageAttendance) {
      toast.error('Attendance can only be marked for today');
      return;
    }
    if (!selectedCourse) {
      toast.error('Select a course first');
      return;
    }
    if (!roster.length) {
      toast.error('No students in this section for the selected course');
      return;
    }
    setSaving(true);
    try {
      const payload = roster.map((s: { studentDbId: string }) => ({
        studentId: s.studentDbId,
        status: records[s.studentDbId] || 'absent',
      }));
      const saveLocally = async (sid: string | null) => {
        await enqueueAttendance({
          sessionId: sid,
          courseId: selectedCourse,
          date: selectedDate,
          records: payload,
        });
        notifyOfflineChange();
        toast.success('Saved on this phone. It will sync when you are back online.');
      };
      if (!navigator.onLine) {
        await saveLocally(sessionId);
        return;
      }
      let sid = sessionId;
      if (!sid) {
        const res = await createSessionMutation.mutateAsync();
        sid = res.data.data.id;
        setSessionId(sid);
      }
      if (!sid) {
        toast.error('Failed to start class session');
        return;
      }
      await adminSessionsApi.submitAttendance(sid, payload);
      toast.success('Attendance saved');
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      refetchSheet();
    } catch {
      if (!navigator.onLine) {
        toast.error('Could not store attendance on this phone');
      } else {
        toast.error('Failed to save attendance');
      }
    } finally {
      setSaving(false);
    }
  };

  const cycle: AttendanceStatus[] = ['absent', 'present', 'late', 'excused'];

  const toggleStudent = (id: string) => {
    if (!canManageAttendance) return;
    setRecords((prev) => {
      const current = prev[id] || 'absent';
      const next = cycle[(cycle.indexOf(current) + 1) % cycle.length];
      return { ...prev, [id]: next };
    });
  };

  const markAllPresent = () => {
    if (!canManageAttendance) return;
    const updated = { ...records };
    roster.forEach((s: { studentDbId: string }) => {
      updated[s.studentDbId] = 'present';
    });
    setRecords(updated);
  };

  const counts = roster.reduce(
    (acc: Record<AttendanceStatus, number>, s: { studentDbId: string }) => {
      acc[records[s.studentDbId] || 'absent'] += 1;
      return acc;
    },
    { present: 0, late: 0, excused: 0, absent: 0 }
  );
  const attended = counts.present + counts.late;
  const pickDate = (key: string) => {
    setSelectedDate(key);
    setSessionId(null);
  };
  const locked = lockedSemester != null && !!lockedSection;

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-6 pb-28">
      <SyncStatus />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Take attendance</h1>
          <p className="text-muted-foreground">
            {termLabel()} {semester} · Section {section}
          </p>
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays className="h-4 w-4" />
          {formatMonthYear(selectedDate)}
        </p>
      </div>

      {!locked && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="space-y-1">
            <Label className="text-xs">{termLabel()}</Label>
            <SelectField
              value={semester}
              disabled={lockedSemester != null}
              onChange={(e) => {
                setSemester(e.target.value);
                setSelectedCourse('');
                setSessionId(null);
              }}
            >
              {SEMESTERS.map((s) => (
                <option key={s} value={s}>
                  {termLabel()} {s}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Section</Label>
            <SelectField
              value={section}
              disabled={!!lockedSection}
              onChange={(e) => {
                setSection(e.target.value);
                setSessionId(null);
              }}
            >
              {SECTIONS.map((s) => (
                <option key={s} value={s}>
                  Section {s}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Course</h2>
        {courses?.length ? (
          <div className="flex flex-wrap gap-2">
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCourse(c.id);
                  setSessionId(null);
                }}
                className={cn(
                  'rounded-xl border px-3.5 py-2 text-left text-sm transition-colors',
                  selectedCourse === c.id
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                    : 'border-slate-200 bg-surface hover:border-primary/50 dark:border-white/10 dark:bg-dark-surface'
                )}
              >
                {c.courseName === c.courseCode ? (
                  <span className="block font-medium">{c.courseCode}</span>
                ) : (
                  <>
                    <span className="block font-mono text-xs opacity-70">{c.courseCode}</span>
                    <span className="block max-w-[14rem] truncate font-medium">{c.courseName}</span>
                  </>
                )}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No courses are set up for {termLabel()} {semester} yet.</p>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Day</h2>
          {selectedDate !== today && (
            <Button variant="ghost" size="sm" onClick={() => pickDate(today)}>
              Back to today
            </Button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" aria-label="Previous week" onClick={() => pickDate(shiftDay(selectedDate, -7))}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="grid flex-1 grid-cols-7 gap-1.5">
            {week.map((key) => {
              const { day, date } = formatStripLabel(key);
              const selected = key === selectedDate;
              const todayKey = isToday(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => pickDate(key)}
                  className={cn(
                    'flex flex-col items-center rounded-xl py-2 text-sm transition-colors',
                    selected
                      ? 'bg-primary text-white'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/10',
                    !selected && todayKey && 'text-primary'
                  )}
                >
                  <span className="text-[11px] font-medium uppercase opacity-75">{day}</span>
                  <span className="text-lg font-semibold leading-tight">{date}</span>
                  <span className={cn('mt-0.5 h-1 w-1 rounded-full', todayKey ? (selected ? 'bg-white' : 'bg-primary') : 'bg-transparent')} />
                </button>
              );
            })}
          </div>
          <Button variant="ghost" size="icon" aria-label="Next week" onClick={() => pickDate(shiftDay(selectedDate, 7))}>
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        {isReadOnlyView && (
          <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            {isPastDate(selectedDate)
              ? 'You are looking at a past day. Attendance can only be changed on the day of the class.'
              : 'This day has not happened yet. You can mark attendance on the day of the class.'}
          </p>
        )}
      </section>

      {!selectedCourse ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-muted-foreground dark:border-white/10">
          Pick a course to see the class list.
        </p>
      ) : (
        <section className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                <span className="text-2xl font-semibold">{attended}</span>
                <span className="text-muted-foreground"> of {roster.length} attended</span>
                {sessionId && (
                  <span className="ml-3 inline-flex items-center gap-1.5 text-xs text-success">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                    Live
                  </span>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {!sessionId && canManageAttendance && (
                  <Button variant="outline" size="sm" onClick={() => createSessionMutation.mutate()} disabled={createSessionMutation.isPending}>
                    Start class
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={markAllPresent} disabled={!roster.length || !canManageAttendance}>
                  Mark all present
                </Button>
              </div>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              {(['present', 'late', 'excused'] as AttendanceStatus[]).map((k) => (
                <div key={k} className={cn('h-full transition-all', STATUS_STYLE[k].dot)} style={{ width: roster.length ? `${(counts[k] / roster.length) * 100}%` : 0 }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {(Object.keys(STATUS_STYLE) as AttendanceStatus[]).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn('h-2 w-2 rounded-full', STATUS_STYLE[k].dot)} />
                  {STATUS_STYLE[k].label} {counts[k]}
                </span>
              ))}
            </div>
          </div>

          {sessionId && canManageAttendance && <SessionQrPanel sessionId={sessionId} />}

          {!roster.length && sheet && (
            <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-muted-foreground dark:border-white/10">
              No students in Section {section} are enrolled in this course.
            </p>
          )}

          {!sessionId && !sheet && (
            <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-muted-foreground dark:bg-white/5">
              <Info className="h-4 w-4 shrink-0" />
              {canManageAttendance
                ? 'Start the class to load the student list, or open a QR code so students can check in themselves.'
                : 'No attendance was taken for this course on this day.'}
            </p>
          )}

          {roster.length > 0 && (
            <>
              {canManageAttendance && (
                <p className="text-xs text-muted-foreground">Tap a student to change their status: Absent → Present → Late → Excused.</p>
              )}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {roster.map((s: { studentDbId: string; studentId: string; name: string; attendance?: { markSource?: string } | null }) => {
                  const status = records[s.studentDbId] || 'absent';
                  const style = STATUS_STYLE[status];
                  return (
                    <button
                      key={s.studentDbId}
                      type="button"
                      title={`${s.name} · ${s.studentId}`}
                      disabled={!canManageAttendance}
                      onClick={() => toggleStudent(s.studentDbId)}
                      className={cn(
                        'relative flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all',
                        canManageAttendance ? 'active:scale-95' : 'cursor-default',
                        style.tile
                      )}
                    >
                      <span className="font-mono text-lg font-semibold leading-none">{studentIdSuffix(s.studentId)}</span>
                      <span className="mt-1 w-full truncate text-xs text-muted-foreground">{s.name}</span>
                      <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium">
                        <span className={cn('h-2 w-2 rounded-full', style.dot)} />
                        {style.label}
                      </span>
                      {s.attendance?.markSource === 'qr' && (
                        <span className="absolute right-2 top-2 rounded bg-slate-900/5 px-1 text-[10px] font-semibold dark:bg-white/10">QR</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      <AlertPreferencesCard audience="staff" defaultOpen={false} />

      {selectedCourse && roster.length > 0 && canManageAttendance && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xl dark:border-white/10 dark:bg-dark-surface/90">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="text-sm">
              <span className="font-semibold">{attended}</span>
              <span className="text-muted-foreground"> of {roster.length} attended</span>
            </p>
            <Button size="lg" className="min-w-40" onClick={handleSave} disabled={saving}>
              <Check className="h-4 w-4" />
              {saving ? 'Saving…' : 'Save attendance'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
