import { termStructure } from '@/config/academic';

/** Mirrors server/src/utils/semester.ts, using the structure loaded from /public/config. */
export function calculateSemester(batchYear: number, date = new Date()): number {
  const s = termStructure();
  const start = new Date(batchYear, s.startMonth, 1);
  if (date < start) return 1;

  const months =
    (date.getFullYear() - start.getFullYear()) * 12 + (date.getMonth() - start.getMonth());
  const term = Math.floor(months / s.months) + 1;
  return Math.min(Math.max(term, 1), s.count);
}

export function getBatchYearOptions(): number[] {
  const current = new Date().getFullYear();
  return Array.from({ length: 8 }, (_, i) => current - i);
}
