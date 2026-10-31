import { and, eq, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { courses, students, teachers, users } from '../models/schema.js';
import { calculateSemester, inferBatchYear } from '../utils/semester.js';
import { AppError } from '../utils/response.js';
import { getTodaySessions } from './attendance.service.js';

export interface StaffScope {
  department: string;
  semester: number | null;
  section: string | null;
  staffType: 'teacher' | 'cr';
}

export function studentMatchesScope(
  student: { department: string; semester: number; section: string },
  scope: StaffScope
): boolean {
  if (student.department !== scope.department) return false;
  if (scope.section && student.section !== scope.section) return false;
  // A section CR is bound to that section. Batch-year sync can move a student
  // from semester 8 to 9 while the CR account stays on semester 8.
  if (!scope.section && scope.semester != null && student.semester !== scope.semester) return false;
  return true;
}

type TeacherRow = typeof teachers.$inferSelect;

/**
 * A CR belongs to a cohort (section + batch year), so their semester follows their students each term.
 * Older CR rows without a batch year get one inferred from when the account was created, then saved.
 */
export async function withCurrentSemester(teacher: TeacherRow): Promise<TeacherRow> {
  if (teacher.staffType !== 'cr' || !teacher.section || teacher.semester == null) return teacher;
  let batchYear = teacher.batchYear;
  if (batchYear == null) {
    const [user] = await db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, teacher.userId)).limit(1);
    batchYear = inferBatchYear(teacher.semester, user?.createdAt ?? new Date());
    if (batchYear == null) return teacher;
  }
  const semester = calculateSemester(batchYear);
  if (semester === teacher.semester && batchYear === teacher.batchYear) return teacher;
  const [updated] = await db.update(teachers).set({ batchYear, semester }).where(eq(teachers.id, teacher.id)).returning();
  return updated ?? teacher;
}

export async function resyncCrSemesters() {
  const crs = await db.select().from(teachers).where(eq(teachers.staffType, 'cr'));
  for (const cr of crs) await withCurrentSemester(cr);
  return crs.length;
}

export async function getStaffScope(userId: string): Promise<StaffScope> {
  const [row] = await db.select().from(teachers).where(eq(teachers.userId, userId)).limit(1);
  if (!row) throw new AppError('Staff profile not found', 404);
  const teacher = await withCurrentSemester(row);

  return {
    department: teacher.department,
    semester: teacher.semester,
    section: teacher.section,
    staffType: teacher.staffType,
  };
}

export async function getTeacherDashboardStats(userId: string) {
  const scope = await getStaffScope(userId);
  const conditions = [eq(students.department, scope.department)];
  if (scope.semester != null) conditions.push(eq(students.semester, scope.semester));
  if (scope.section) conditions.push(eq(students.section, scope.section));

  const [studentCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(students)
    .where(and(...conditions));

  const courseConditions = [eq(courses.department, scope.department)];
  if (scope.semester != null) courseConditions.push(eq(courses.semester, scope.semester));

  const [courseCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(courses)
    .where(and(...courseConditions));

  const todaySessions = await getTodaySessions();

  return {
    scope,
    totalStudents: studentCount?.count || 0,
    totalCourses: courseCount?.count || 0,
    todaySessions: todaySessions.length,
  };
}
