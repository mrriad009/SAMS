import { eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { systemSettings } from '../models/schema.js';
import { AppError } from '../utils/response.js';

const DEFAULTS: Record<string, string> = {
  attendance_threshold: '75',
  academic_year: '2025-2026',
  current_semester: '8',
  app_mode: 'general',
  // academic structure (University preset); see utils/semester.ts
  term_label: 'Semester',
  term_count: '8',
  term_months: '6',
  term_start_month: '7',
};

const TERM_KEYS = ['term_label', 'term_count', 'term_months', 'term_start_month'];

function validateTermSetting(key: string, value: string) {
  const n = Number(value);
  if (key === 'term_label' && !/^[A-Za-z][A-Za-z ]{0,19}$/.test(value.trim())) {
    throw new AppError('Term name must be 1–20 letters, e.g. Semester, Year or Class', 400);
  }
  if (key === 'term_count' && !(Number.isInteger(n) && n >= 1 && n <= 20)) {
    throw new AppError('Number of terms must be between 1 and 20', 400);
  }
  if (key === 'term_months' && ![3, 4, 6, 12].includes(n)) {
    throw new AppError('Term length must be 3, 4, 6 or 12 months', 400);
  }
  if (key === 'term_start_month' && !(Number.isInteger(n) && n >= 1 && n <= 12)) {
    throw new AppError('Start month must be between 1 and 12', 400);
  }
}

/** Reads the academic structure into memory so semester maths stays synchronous. */
export async function loadAcademicStructure() {
  const { setAcademicStructure } = await import('../utils/semester.js');
  const s = await getAllSettings();
  setAcademicStructure({
    termLabel: s.term_label.trim() || 'Semester',
    termCount: parseInt(s.term_count, 10) || 8,
    termMonths: parseInt(s.term_months, 10) || 6,
    startMonth: (parseInt(s.term_start_month, 10) || 7) - 1,
  });
}

const ALLOWED_SETTING_KEYS = new Set(Object.keys(DEFAULTS));

export async function getSetting(key: string): Promise<string> {
  const [setting] = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, key))
    .limit(1);

  return setting?.value || DEFAULTS[key] || '';
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const settings = await db.select().from(systemSettings);
  const result = { ...DEFAULTS };
  for (const s of settings) {
    result[s.key] = s.value;
  }
  return result;
}

export async function updateSetting(key: string, value: string) {
  const [existing] = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, key))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(systemSettings)
      .set({ value, updatedAt: new Date() })
      .where(eq(systemSettings.key, key))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(systemSettings)
    .values({ key, value })
    .returning();

  return created;
}

export async function updateSettings(settings: Record<string, string>) {
  const results = [];
  for (const [key, value] of Object.entries(settings)) {
    if (!ALLOWED_SETTING_KEYS.has(key)) {
      throw new AppError(`Unknown setting key: ${key}`, 400);
    }
    if (typeof value !== 'string') {
      throw new AppError(`Invalid value for setting: ${key}`, 400);
    }
    if (TERM_KEYS.includes(key)) validateTermSetting(key, value);
  }
  for (const [key, value] of Object.entries(settings)) {
    results.push(await updateSetting(key, value.trim()));
  }
  if (Object.keys(settings).some((k) => TERM_KEYS.includes(k))) {
    // terms changed: recompute every student's and CR's current term right away
    const { applyAcademicStructure } = await import('./academic.service.js');
    await applyAcademicStructure();
  }
  return results;
}

export async function seedDefaultSettings() {
  for (const [key, value] of Object.entries(DEFAULTS)) {
    const existing = await getSetting(key);
    if (existing === DEFAULTS[key]) {
      await updateSetting(key, value);
    }
  }
}
