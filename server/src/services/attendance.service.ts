import { eq, and, gte, lte, desc, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  classSessions,
  attendance,
  courses,
  students,
  studentCourses,
  users,
  teachers,
} from '../models/schema.js';
import { AppError } from '../utils/response.js';
import { getSetting } from './settings.service.js';

export async function listSessions(filters?: {
  courseId?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: 'scheduled' | 'completed' | 'cancelled';
}) {
  const conditions = [];
  if (filters?.courseId) conditions.push(eq(classSessions.courseId, filters.courseId));
  if (filters?.dateFrom) conditions.push(gte(classSessions.date, filters.dateFrom));
  if (filters?.dateTo) conditions.push(lte(classSessions.date, filters.dateTo));
  if (filters?.status) conditions.push(eq(classSessions.status, filters.status));

  return db
    .select({
      id: classSessions.id,
      courseId: classSessions.courseId,
      teacherId: classSessions.teacherId,
      date: classSessions.date,
      startTime: classSessions.startTime,
      endTime: classSessions.endTime,
      topic: classSessions.topic,
      roomNumber: classSessions.roomNumber,
      status: classSessions.status,
      courseCode: courses.courseCode,
      courseName: courses.courseName,
    })
    .from(classSessions)
    .innerJoin(courses, eq(classSessions.courseId, courses.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(classSessions.date));
}

export async function createSession(data: {
  courseId: string;
  teacherId?: string;
  date: string;
  startTime: string;
  endTime: string;
  topic?: string;
  roomNumber?: string;
}) {
  const [session] = await db.insert(classSessions).values(data).returning();
  return session;
}

export async function getSessionAttendance(sessionId: string) {
  const [session] = await db
    .select()
    .from(classSessions)
    .where(eq(classSessions.id, sessionId))
    .limit(1);
  if (!session) throw new AppError('Session not found', 404);

  const enrolled = await db
    .select({
      studentDbId: students.id,
      studentId: students.studentId,
      name: users.name,
      section: students.section,
    })
    .from(studentCourses)
    .innerJoin(students, eq(studentCourses.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(eq(studentCourses.courseId, session.courseId));

  const records = await db
    .select()
    .from(attendance)
    .where(eq(attendance.sessionId, sessionId));

  const recordMap = new Map(records.map((r) => [r.studentId, r]));

  const sheet = enrolled.map((s) => ({
    studentDbId: s.studentDbId,
    studentId: s.studentId,
    name: s.name,
    section: s.section,
    attendance: recordMap.get(s.studentDbId) || null,
  }));

  return { session, sheet };
}

export async function submitAttendance(
  sessionId: string,
  records: Array<{
    studentId: string;
    status: 'present' | 'absent' | 'late' | 'excused';
    remarks?: string;
    markSource?: 'manual' | 'qr';
  }>,
  markedBy: string,
  options?: { notifyStudents?: boolean }
) {
  await getSessionAttendance(sessionId);
  const changed: Array<{ studentId: string; status: 'present' | 'absent' | 'late' | 'excused' }> = [];

  // neon-http driver does not support db.transaction — run statements sequentially
  for (const record of records) {
    const [existing] = await db
      .select()
      .from(attendance)
      .where(
        and(eq(attendance.sessionId, sessionId), eq(attendance.studentId, record.studentId))
      )
      .limit(1);

    const markSource =
      record.markSource ??
      (existing && existing.status === record.status ? existing.markSource : 'manual');

    if (!existing || existing.status !== record.status) {
      changed.push({ studentId: record.studentId, status: record.status });
    }

    if (existing) {
      await db
        .update(attendance)
        .set({
          status: record.status,
          markSource,
          remarks: record.remarks ?? existing.remarks,
          markedAt: new Date(),
          markedBy,
        })
        .where(eq(attendance.id, existing.id));
    } else {
      await db.insert(attendance).values({
        sessionId,
        studentId: record.studentId,
        status: record.status,
        markSource,
        markedBy,
        remarks: record.remarks,
      });
    }
  }

  if (options?.notifyStudents !== false && changed.length > 0) {
    await notifyMarkedStudents(sessionId, changed);
  }

  await db
    .update(classSessions)
    .set({ status: 'completed' })
    .where(eq(classSessions.id, sessionId));

  return getSessionAttendance(sessionId);
}

export async function updateAttendanceRecord(
  id: string,
  data: { status?: 'present' | 'absent' | 'late' | 'excused'; remarks?: string },
  markedBy: string
) {
  const [record] = await db.select().from(attendance).where(eq(attendance.id, id)).limit(1);
  if (!record) throw new AppError('Attendance record not found', 404);

  const [updated] = await db
    .update(attendance)
    .set({ ...data, markedAt: new Date(), markedBy })
    .where(eq(attendance.id, id))
    .returning();

  if (data.status && data.status !== record.status) {
    await notifyMarkedStudents(record.sessionId, [{ studentId: record.studentId, status: data.status }]);
  }

  return updated;
}

/** Alerts the student and their section staff once, when a run of absences in one course reaches three. */
async function alertIfThirdAbsenceInARow(
  studentDbId: string,
  student: { userId: string; studentId: string; department: string; section: string; semester: number },
  session: { courseId: string; courseCode: string }
) {
  const recent = await db
    .select({ status: attendance.status })
    .from(attendance)
    .innerJoin(classSessions, eq(attendance.sessionId, classSessions.id))
    .where(and(eq(attendance.studentId, studentDbId), eq(classSessions.courseId, session.courseId)))
    .orderBy(desc(classSessions.date), desc(classSessions.startTime))
    .limit(4);
  const firstNotAbsent = recent.findIndex((r) => r.status !== 'absent');
  const run = firstNotAbsent === -1 ? recent.length : firstNotAbsent;
  if (run !== 3) return;

  const { dispatchAlert, staffForStudent } = await import('./alert.service.js');
  const { createNotification } = await import('./notification.service.js');
  await dispatchAlert(student.userId, {
    title: `3 ${session.courseCode} classes missed in a row`,
    message: `You have been marked absent for the last 3 ${session.courseCode} classes. If something is keeping you away, talk to your teacher or apply for leave.`,
    type: 'low_attendance',
    referenceType: 'attendance',
  });
  for (const id of await staffForStudent(student)) {
    await createNotification(id, {
      title: 'Student missed 3 classes in a row',
      message: `${student.studentId} (Section ${student.section}) has missed the last 3 ${session.courseCode} classes.`,
      type: 'low_attendance',
      referenceType: 'attendance',
    });
  }
}

async function notifyMarkedStudents(
  sessionId: string,
  changes: Array<{ studentId: string; status: 'present' | 'absent' | 'late' | 'excused' }>
) {
  const [session] = await db
    .select({
      date: classSessions.date,
      courseId: courses.id,
      courseCode: courses.courseCode,
    })
    .from(classSessions)
    .innerJoin(courses, eq(courses.id, classSessions.courseId))
    .where(eq(classSessions.id, sessionId))
    .limit(1);
  if (!session) return;

  const labels = { present: 'present', absent: 'absent', late: 'late', excused: 'excused' } as const;

  for (const change of changes) {
    const [student] = await db
      .select({
        userId: students.userId,
        studentId: students.studentId,
        department: students.department,
        section: students.section,
        semester: students.semester,
      })
      .from(students)
      .where(eq(students.id, change.studentId))
      .limit(1);
    if (!student) continue;

    if (change.status === 'absent') {
      await alertIfThirdAbsenceInARow(change.studentId, student, session).catch((error) =>
        console.error('Consecutive absence alert failed:', error)
      );
    }

    const title = change.status === 'present' ? 'Marked present' : 'Attendance updated';
    const day = new Date(`${session.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    const message = `You are marked ${labels[change.status]} for ${session.courseCode} on ${day}.`;
    try {
      const { notifyStudentMark } = await import('./alert.service.js');
      await notifyStudentMark(student.userId, { title, message, referenceId: sessionId });
    } catch (error) {
      console.error('Student attendance alert failed:', error);
    }
  }
}

export async function getAttendanceRecordContext(id: string) {
  const [row] = await db
    .select({
      recordId: attendance.id,
      studentDbId: attendance.studentId,
      sessionId: attendance.sessionId,
      sessionDate: classSessions.date,
      courseId: classSessions.courseId,
    })
    .from(attendance)
    .innerJoin(classSessions, eq(attendance.sessionId, classSessions.id))
    .where(eq(attendance.id, id))
    .limit(1);

  if (!row) throw new AppError('Attendance record not found', 404);
  return row;
}

export async function getStudentAttendance(userId: string, filters?: { courseId?: string }) {
  const [student] = await db.select().from(students).where(eq(students.userId, userId)).limit(1);
  if (!student) throw new AppError('Student not found', 404);

  const conditions = [eq(attendance.studentId, student.id)];
  if (filters?.courseId) conditions.push(eq(classSessions.courseId, filters.courseId));

  return db
    .select({
      id: attendance.id,
      status: attendance.status,
      markSource: attendance.markSource,
      markedAt: attendance.markedAt,
      remarks: attendance.remarks,
      sessionDate: classSessions.date,
      sessionTopic: classSessions.topic,
      startTime: classSessions.startTime,
      endTime: classSessions.endTime,
      courseCode: courses.courseCode,
      courseName: courses.courseName,
      courseId: courses.id,
    })
    .from(attendance)
    .innerJoin(classSessions, eq(attendance.sessionId, classSessions.id))
    .innerJoin(courses, eq(classSessions.courseId, courses.id))
    .where(and(...conditions))
    .orderBy(desc(classSessions.date));
}

export async function getStudentAttendanceSummary(userId: string) {
  const [student] = await db.select().from(students).where(eq(students.userId, userId)).limit(1);
  if (!student) throw new AppError('Student not found', 404);
  return getStudentAttendanceSummaryByDbId(student.id);
}

export async function getStudentAttendanceSummaryByDbId(studentDbId: string) {
  const threshold = parseInt((await getSetting('attendance_threshold')) || '75', 10);

  const courseStats = await db
    .select({
      courseId: courses.id,
      courseCode: courses.courseCode,
      courseName: courses.courseName,
      total: sql<number>`count(case when ${attendance.status} <> 'excused' then 1 end)::int`,
      present: sql<number>`count(case when ${attendance.status} in ('present', 'late') then 1 end)::int`,
    })
    .from(studentCourses)
    .innerJoin(courses, eq(studentCourses.courseId, courses.id))
    .leftJoin(classSessions, eq(classSessions.courseId, courses.id))
    .leftJoin(
      attendance,
      and(eq(attendance.sessionId, classSessions.id), eq(attendance.studentId, studentDbId))
    )
    .where(eq(studentCourses.studentId, studentDbId))
    .groupBy(courses.id, courses.courseCode, courses.courseName);

  const summaries = courseStats.map((c) => ({
    ...c,
    percentage: c.total > 0 ? Math.round((c.present / c.total) * 100) : 0,
    belowThreshold: c.total > 0 ? (c.present / c.total) * 100 < threshold : false,
  }));

  const overallTotal = summaries.reduce((sum, s) => sum + s.total, 0);
  const overallPresent = summaries.reduce((sum, s) => sum + s.present, 0);
  const overallPercentage =
    overallTotal > 0 ? Math.round((overallPresent / overallTotal) * 100) : 0;

  return {
    courses: summaries,
    overall: {
      total: overallTotal,
      present: overallPresent,
      percentage: overallPercentage,
      belowThreshold: overallTotal > 0 && overallPercentage < threshold,
    },
    threshold,
  };
}

export async function getTodaySessions() {
  const today = new Date().toISOString().split('T')[0];
  return listSessions({ dateFrom: today, dateTo: today });
}

interface AttendanceScopeFilter {
  department?: string;
  semester?: number;
  section?: string;
}

export async function getAttendanceTrend(days = 30, scope?: AttendanceScopeFilter) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  const start = startDate.toISOString().split('T')[0];

  const hasScope = !!(scope?.department || scope?.semester != null || scope?.section);

  if (hasScope) {
    const conditions = [gte(classSessions.date, start)];
    if (scope?.department) conditions.push(eq(students.department, scope.department));
    if (scope?.semester != null) conditions.push(eq(students.semester, scope.semester));
    if (scope?.section) conditions.push(eq(students.section, scope.section));

    return db
      .select({
        date: classSessions.date,
        total: sql<number>`count(case when ${attendance.status} <> 'excused' then 1 end)::int`,
        present: sql<number>`count(case when ${attendance.status} in ('present', 'late') then 1 end)::int`,
      })
      .from(classSessions)
      .innerJoin(attendance, eq(attendance.sessionId, classSessions.id))
      .innerJoin(students, eq(attendance.studentId, students.id))
      .where(and(...conditions))
      .groupBy(classSessions.date)
      .orderBy(classSessions.date);
  }

  return db
    .select({
      date: classSessions.date,
      total: sql<number>`count(case when ${attendance.status} <> 'excused' then 1 end)::int`,
      present: sql<number>`count(case when ${attendance.status} in ('present', 'late') then 1 end)::int`,
    })
    .from(classSessions)
    .leftJoin(attendance, eq(attendance.sessionId, classSessions.id))
    .where(gte(classSessions.date, start))
    .groupBy(classSessions.date)
    .orderBy(classSessions.date);
}

export async function getLowAttendanceStudents(threshold?: number, scope?: AttendanceScopeFilter) {
  const thresh = threshold || parseInt((await getSetting('attendance_threshold')) || '75', 10);

  const studentConditions = [];
  if (scope?.department) studentConditions.push(eq(students.department, scope.department));
  if (scope?.semester != null) studentConditions.push(eq(students.semester, scope.semester));
  if (scope?.section) studentConditions.push(eq(students.section, scope.section));

  const rows = await db
    .select({
      id: students.id,
      userId: students.userId,
      studentId: students.studentId,
      name: users.name,
      department: students.department,
      section: students.section,
      total: sql<number>`count(case when ${attendance.status} <> 'excused' then 1 end)::int`,
      present: sql<number>`count(case when ${attendance.status} in ('present', 'late') then 1 end)::int`,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(attendance, eq(attendance.studentId, students.id))
    .where(studentConditions.length ? and(...studentConditions) : undefined)
    .groupBy(students.id, users.name);

  const defaulters = rows
    .filter((r) => r.total > 0 && (r.present / r.total) * 100 < thresh)
    .map(({ total, present, ...student }) => ({ ...student, percentage: Math.round((present / total) * 100), total, present }));

  return defaulters.sort((a, b) => a.studentId.localeCompare(b.studentId, undefined, { numeric: true }));
}

export async function getDashboardStats() {
  const [studentCount] = await db.select({ count: sql<number>`count(*)::int` }).from(students);
  const [courseCount] = await db.select({ count: sql<number>`count(*)::int` }).from(courses);
  const todaySessions = await getTodaySessions();

  const trend = await getAttendanceTrend(7);
  const monthlyTotal = trend.reduce((s, t) => s + t.total, 0);
  const monthlyPresent = trend.reduce((s, t) => s + t.present, 0);
  const monthlyPercentage =
    monthlyTotal > 0 ? Math.round((monthlyPresent / monthlyTotal) * 100) : 0;

  return {
    totalStudents: studentCount?.count || 0,
    totalCourses: courseCount?.count || 0,
    todaySessions: todaySessions.length,
    monthlyAttendancePercentage: monthlyPercentage,
  };
}
