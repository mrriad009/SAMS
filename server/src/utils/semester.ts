/**
 * How an institution counts terms. Universities: 8 semesters of 6 months; colleges: 2 years of 12;
 * schools: classes of 12 months. Loaded from settings at startup and whenever an admin changes it.
 */
export type AcademicStructure = {
  termLabel: string; // "Semester", "Year", "Class"
  termCount: number; // highest term in the program
  termMonths: number; // length of one term
  startMonth: number; // 0-based month a batch starts (6 = July)
};

export const DEFAULT_STRUCTURE: AcademicStructure = { termLabel: 'Semester', termCount: 8, termMonths: 6, startMonth: 6 };

let current: AcademicStructure = { ...DEFAULT_STRUCTURE };

export const academicStructure = (): AcademicStructure => current;

export function setAcademicStructure(next: AcademicStructure): void {
  current = next;
}

/** The term a batch is in on `date`, capped at the program length. */
export function calculateSemester(batchYear: number, date = new Date(), s: AcademicStructure = current): number {
  const start = new Date(batchYear, s.startMonth, 1);
  if (date < start) return 1;

  const months =
    (date.getFullYear() - start.getFullYear()) * 12 + (date.getMonth() - start.getMonth());
  const term = Math.floor(months / s.termMonths) + 1;
  return Math.min(Math.max(term, 1), s.termCount);
}

/**
 * The batch whose term was `semester` at `at`. If none is exactly there (every cohort moves on the
 * same date, so in some months no batch sits on a given term) the batch that has just moved past it.
 */
export function inferBatchYear(semester: number, at: Date, s: AcademicStructure = current): number | null {
  const started = (y: number) => at >= new Date(y, s.startMonth, 1);
  for (const target of [semester, semester + 1]) {
    for (let y = at.getFullYear(); y >= at.getFullYear() - 20; y--) {
      if (started(y) && calculateSemester(y, at, s) === target) return y;
    }
  }
  return null;
}

export function isValidBatchYear(year: number): boolean {
  const current = new Date().getFullYear();
  return Number.isInteger(year) && year >= current - 10 && year <= current + 1;
}
