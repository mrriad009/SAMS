import '../config/load-env.js';
import { eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { hashPassword } from '../services/auth.service.js';
import {
  announcements,
  attendance,
  classSessions,
  courses,
  leaveRequestCourses,
  leaveRequests,
  studentCourses,
  students,
  users,
} from '../models/schema.js';

// Demo activity for browsing the UI. Only ever runs against the embedded dev database.
if (!process.env.LOCAL_DB) {
  console.error('Refusing to run: set LOCAL_DB to use the embedded dev database.');
  process.exit(1);
}

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// the NUBTK seed has no admin account; create the demo one (dev database only)
let [admin] = await db.select().from(users).where(eq(users.email, 'admin@admin.com')).limit(1);
if (!admin) {
  [admin] = await db
    .insert(users)
    .values({ name: 'System Admin', email: 'admin@admin.com', passwordHash: await hashPassword('admin'), role: 'admin' })
    .returning();
}
const enrolled = await db
  .select({ studentId: studentCourses.studentId, courseId: studentCourses.courseId })
  .from(studentCourses);
const courseList = await db.select().from(courses);
const studentList = await db.select().from(students);

// each student gets their own attendance tendency, so some fall below 75%
const tendency = new Map(studentList.map((s) => [s.id, 0.55 + rand() * 0.45]));

const days: string[] = [];
for (let d = 1; days.length < 14; d++) {
  const date = new Date(Date.now() - d * 86_400_000);
  if (date.getDay() === 5 || date.getDay() === 6) continue; // Fri/Sat weekend
  days.push(date.toISOString().slice(0, 10));
}

let sessions = 0;
let marks = 0;
const activeCourses = courseList.filter((c) => enrolled.some((e) => e.courseId === c.id)).slice(0, 5);
for (const [ci, course] of activeCourses.entries()) {
  const roster = enrolled.filter((e) => e.courseId === course.id);
  for (const [di, date] of days.entries()) {
    if ((di + ci) % 2) continue; // spread courses across days
    const hour = 9 + ci;
    const [session] = await db
      .insert(classSessions)
      .values({
        courseId: course.id,
        teacherId: course.teacherId,
        date,
        startTime: `${String(hour).padStart(2, '0')}:00`,
        endTime: `${String(hour).padStart(2, '0')}:50`,
        roomNumber: `30${ci + 1}`,
        status: 'completed',
      })
      .returning();
    sessions++;
    const rows = roster.map((e) => {
      const r = rand();
      const p = tendency.get(e.studentId) ?? 0.8;
      const status = r < p ? 'present' : r < p + 0.05 ? 'late' : r < p + 0.08 ? 'excused' : 'absent';
      return {
        sessionId: session.id,
        studentId: e.studentId,
        status: status as 'present' | 'late' | 'excused' | 'absent',
        markSource: (rand() < 0.4 ? 'qr' : 'manual') as 'qr' | 'manual',
        markedBy: admin.id,
      };
    });
    if (rows.length) await db.insert(attendance).values(rows);
    marks += rows.length;
  }
}

await db.insert(announcements).values([
  { title: 'Mid-term examination schedule', content: 'Mid-term examinations begin next month. The detailed schedule will be shared by the department office.', authorId: admin.id, isPinned: true },
  { title: 'Attendance requirement', content: 'A minimum of 75% attendance is required to sit the final examination. Check your record regularly.', authorId: admin.id },
  { title: 'Lab rescheduled', content: 'The Artificial Intelligence lab on Thursday moves to 2:00 PM in Room 305.', authorId: admin.id },
]);

for (const [i, s] of studentList.slice(0, 3).entries()) {
  const [leave] = await db
    .insert(leaveRequests)
    .values({
      studentId: s.id,
      dateFrom: days[1],
      dateTo: days[0],
      reason: ['Medical appointment', 'Family event', 'Fever and rest advised'][i],
      status: i === 2 ? 'approved' : 'pending',
      reviewedBy: i === 2 ? admin.id : null,
    })
    .returning();
  if (activeCourses[0]) await db.insert(leaveRequestCourses).values({ leaveRequestId: leave.id, courseId: activeCourses[0].id });
}

console.log(`Dev activity: ${sessions} sessions, ${marks} attendance marks, 3 announcements, 3 leave requests`);
process.exit(0);
