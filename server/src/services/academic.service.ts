import { loadAcademicStructure } from './settings.service.js';
import { resyncAllStudentSemesters } from './student.service.js';
import { resyncCrSemesters } from './teacher.service.js';

/** Reload the structure, then move every student and CR to the term it implies. */
export async function applyAcademicStructure() {
  await loadAcademicStructure();
  const students = await resyncAllStudentSemesters();
  await resyncCrSemesters();
  return { studentsUpdated: students };
}
