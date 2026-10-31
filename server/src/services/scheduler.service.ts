import { pruneAuditLogs } from './audit.service.js';
import { and, eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { classRoutine, courses, students } from '../models/schema.js';
import { getSetting, updateSetting } from './settings.service.js';
import { applyAcademicStructure } from './academic.service.js';
import { remind, sendWeeklyDefaulterAlerts } from './alert.service.js';

const TICK_MS = 5 * 60_000;
const REMIND_AHEAD_MINUTES = 30;

let lastDay = '';
let reminded = new Set<string>();

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const clock = (d: Date) => d.toTimeString().slice(0, 8);

/** Background jobs: term rollover, the weekly low-attendance summary and class reminders. */
export function startScheduler() {
  void tick();
  setInterval(() => void tick(), TICK_MS);
}

async function tick() {
  const now = new Date();
  const today = dayKey(now);
  try {
    if (today !== lastDay) {
      lastDay = today;
      reminded = new Set();
      await pruneAuditLogs();
      await applyAcademicStructure(); // students and CRs move to their new term on rollover dates
    }

    // weekly summary on Sundays from 09:00; the date is stored so a restart cannot send it twice
    if (now.getDay() === 0 && now.getHours() >= 9 && (await getSetting('weekly_summary_sent_on')) !== today) {
      await updateSetting('weekly_summary_sent_on', today);
      await sendWeeklyDefaulterAlerts();
    }

    await sendClassReminders(now, today);
  } catch (error) {
    console.error('[Scheduler]', error);
  }
}

async function sendClassReminders(now: Date, today: string) {
  const isoDay = now.getDay() === 0 ? 7 : now.getDay(); // routine days are ISO: 1 = Monday … 7 = Sunday
  const from = clock(now);
  const to = clock(new Date(now.getTime() + REMIND_AHEAD_MINUTES * 60_000));

  const slots = (
    await db
      .select({
        id: classRoutine.id,
        startTime: classRoutine.startTime,
        roomNumber: classRoutine.roomNumber,
        section: classRoutine.section,
        effectiveFrom: classRoutine.effectiveFrom,
        effectiveTo: classRoutine.effectiveTo,
        courseCode: courses.courseCode,
        courseName: courses.courseName,
        department: courses.department,
        semester: courses.semester,
      })
      .from(classRoutine)
      .innerJoin(courses, eq(classRoutine.courseId, courses.id))
      .where(eq(classRoutine.dayOfWeek, isoDay))
  ).filter(
    (s) =>
      s.startTime >= from &&
      s.startTime <= to &&
      (!s.effectiveFrom || s.effectiveFrom <= today) &&
      (!s.effectiveTo || s.effectiveTo >= today)
  );

  for (const slot of slots) {
    const key = `${slot.id}|${today}`;
    if (reminded.has(key)) continue;
    reminded.add(key);

    const conditions = [eq(students.department, slot.department), eq(students.semester, slot.semester)];
    if (slot.section) conditions.push(eq(students.section, slot.section));
    const roster = await db.select({ userId: students.userId }).from(students).where(and(...conditions));

    const room = slot.roomNumber ? ` in room ${slot.roomNumber}` : '';
    for (const s of roster) {
      await remind(s.userId, {
        title: `${slot.courseCode} starts at ${slot.startTime.slice(0, 5)}`,
        message: `${slot.courseName}${room}.`,
        referenceId: slot.id,
      });
    }
  }
}
