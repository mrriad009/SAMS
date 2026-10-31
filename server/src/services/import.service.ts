import ExcelJS from 'exceljs';
import { Readable } from 'stream';
import path from 'path';
import { existsSync } from 'fs';
import { z } from 'zod';
import { eq, inArray } from 'drizzle-orm';
import { db } from '../config/db.js';
import { departments, students, users } from '../models/schema.js';
import { createStudent } from './student.service.js';
import { AppError } from '../utils/response.js';
import { inferBatchYear } from '../utils/semester.js';

export const MAX_IMPORT_ROWS = 1000;

// header (lower-cased, letters/digits only) -> canonical field
const HEADER_ALIASES: Record<string, string> = {
  studentid: 'studentId', id: 'studentId', roll: 'studentId', rollno: 'studentId', rollnumber: 'studentId', registrationno: 'studentId',
  name: 'name', fullname: 'name', studentname: 'name',
  email: 'email', emailaddress: 'email',
  phone: 'phone', mobile: 'phone', phonenumber: 'phone', contact: 'phone',
  program: 'program', programme: 'program', department: 'program', dept: 'program', stream: 'program', group: 'program', course: 'program',
  level: 'level', class: 'level', grade: 'level', semester: 'level', year: 'level', term: 'level',
  section: 'section', sec: 'section',
  batch: 'batchYear', batchyear: 'batchYear', admissionyear: 'batchYear', session: 'batchYear',
  guardian: 'guardianName', guardianname: 'guardianName', parentname: 'guardianName',
  guardianphone: 'guardianPhone', parentphone: 'guardianPhone',
};

export const TEMPLATE_COLUMNS = [
  { key: 'studentId', header: 'Student ID', example: ['2024001', '2024002'] },
  { key: 'name', header: 'Full Name', example: ['Amina Rahman', 'Karim Hossain'] },
  { key: 'program', header: 'Program', example: ['Science', 'Science'] },
  { key: 'level', header: 'Class / Semester', example: [8, 8] },
  { key: 'section', header: 'Section', example: ['A', 'B'] },
  { key: 'batchYear', header: 'Batch Year', example: [2024, 2024] },
  { key: 'email', header: 'Email (optional)', example: ['', ''] },
  { key: 'phone', header: 'Phone (optional)', example: ['01700000000', ''] },
  { key: 'guardianName', header: 'Guardian (optional)', example: ['', ''] },
  { key: 'guardianPhone', header: 'Guardian Phone (optional)', example: ['', ''] },
] as const;

const rowSchema = z.object({
  studentId: z.string().min(1, 'Student ID is missing'),
  name: z.string().min(2, 'Name is missing'),
  program: z.string().min(1, 'Program is missing'),
  section: z.string().min(1, 'Section is missing'),
  level: z.number().int().min(1, 'Class/Semester must be 1 or more').max(30).optional(),
  batchYear: z.number().int().min(1990).max(2100).optional(),
  email: z.string().email('Email is not valid').optional(),
  phone: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
});

export type ImportRow = z.infer<typeof rowSchema>;

export type PreviewRow = {
  row: number;
  status: 'new' | 'exists' | 'error';
  messages: string[];
  data: ImportRow;
};

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return String(v.getFullYear());
    if ('text' in v && typeof v.text === 'string') return v.text.trim();
    if ('result' in v && v.result != null) return String(v.result).trim();
    return '';
  }
  return String(v).trim();
}

const toInt = (v: string) => (/^\d+(\.0+)?$/.test(v) ? parseInt(v, 10) : undefined);
const clean = (v: string) => (v === '' ? undefined : v);

export type RawRow = { row: number; values: Record<string, string> };
/** values applied to any blank cell, so lists that lack a column (e.g. a photo) can still be imported */
export type Defaults = Partial<Record<'program' | 'level' | 'section' | 'batchYear', string>>;

function withDefaults(values: Record<string, string>, defaults: Defaults): Record<string, string> {
  const out = { ...values };
  for (const [key, value] of Object.entries(defaults)) {
    if (value && !out[key]) out[key] = value.trim();
  }
  return out;
}

async function readSheet(buffer: Buffer, filename: string): Promise<ExcelJS.Worksheet> {
  const wb = new ExcelJS.Workbook();
  try {
    if (/\.csv$/i.test(filename)) await wb.csv.read(Readable.from(buffer));
    else await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new AppError('Could not read the file. Upload an .xlsx or .csv file.', 400);
  }
  const sheet = wb.worksheets[0];
  if (!sheet) throw new AppError('The file has no sheet', 400);
  return sheet;
}

export async function buildTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Students');
  ws.columns = TEMPLATE_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: 22 }));
  ws.getRow(1).font = { bold: true };
  ws.addRow(Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c.key, c.example[0]])));
  ws.addRow(Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c.key, c.example[1]])));
  const help = wb.addWorksheet('How to fill');
  help.addRows([
    ['Student ID, Full Name, Program and Section are required.'],
    ['Class / Semester: the current class or semester number. If left empty it is worked out from Batch Year.'],
    ['Delete the two example rows before uploading.'],
    ['New students get their Student ID as the first password. Ask them to change it after signing in.'],
  ]);
  help.getColumn(1).width = 100;
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function previewStudents(buffer: Buffer, filename: string, defaults: Defaults = {}) {
  const sheet = await readSheet(buffer, filename);

  const columnOf = new Map<number, string>();
  sheet.getRow(1).eachCell((cell, col) => {
    const field = HEADER_ALIASES[cellText(cell.value).toLowerCase().replace(/[^a-z0-9]/g, '')];
    if (field && ![...columnOf.values()].includes(field)) columnOf.set(col, field);
  });
  const found = new Set(columnOf.values());
  const missing = ['studentId', 'name', 'program', 'section'].filter(
    (f) => !found.has(f) && !(f in defaults && defaults[f as keyof Defaults])
  );
  if (missing.length) {
    throw new AppError(`Missing column(s): ${missing.join(', ')}. Use the template to get the headers right.`, 400);
  }

  const raw: RawRow[] = [];
  sheet.eachRow((r, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, string> = {};
    columnOf.forEach((field, col) => (values[field] = cellText(r.getCell(col).value)));
    if (Object.values(values).some(Boolean)) raw.push({ row: rowNumber, values });
  });
  if (raw.length === 0) throw new AppError('No student rows found below the header row', 400);
  if (raw.length > MAX_IMPORT_ROWS) {
    throw new AppError(`Too many rows (${raw.length}). Import up to ${MAX_IMPORT_ROWS} at a time.`, 400);
  }

  return validateRaw(raw, defaults);
}

/** Checks rows against the rules and the database; shared by spreadsheet, photo and edited-row imports. */
export async function validateRaw(raw: RawRow[], defaults: Defaults = {}) {
  const ids = raw.map((r) => r.values.studentId).filter(Boolean);
  const emails = raw.map((r) => r.values.email).filter(Boolean);
  const [knownIds, knownEmails, knownPrograms] = await Promise.all([
    ids.length ? db.select({ v: students.studentId }).from(students).where(inArray(students.studentId, ids)) : [],
    emails.length ? db.select({ v: users.email }).from(users).where(inArray(users.email, emails)) : [],
    db.select({ name: departments.name, code: departments.code }).from(departments),
  ]);
  const idSet = new Set(knownIds.map((x) => x.v));
  const emailSet = new Set(knownEmails.map((x) => x.v.toLowerCase()));
  const programByKey = new Map<string, string>();
  knownPrograms.forEach((p) => {
    programByKey.set(p.name.toLowerCase(), p.name);
    programByKey.set(p.code.toLowerCase(), p.name);
  });

  const seen = new Set<string>();
  const newPrograms = new Set<string>();
  const rows: PreviewRow[] = raw.map(({ row, values: given }) => {
    const values = withDefaults(given, defaults);
    const parsed = rowSchema.safeParse({
      studentId: values.studentId,
      name: values.name,
      program: values.program,
      section: values.section.toUpperCase(),
      level: toInt(values.level ?? ''),
      batchYear: toInt(values.batchYear ?? ''),
      email: clean(values.email ?? ''),
      phone: clean(values.phone ?? ''),
      guardianName: clean(values.guardianName ?? ''),
      guardianPhone: clean(values.guardianPhone ?? ''),
    });
    if (!parsed.success) {
      return {
        row,
        status: 'error' as const,
        messages: parsed.error.issues.map((i) => i.message),
        data: values as unknown as ImportRow,
      };
    }
    const data = parsed.data;
    const messages: string[] = [];
    if (data.level == null && data.batchYear == null) messages.push('Give a Class/Semester or a Batch Year');
    if (seen.has(data.studentId)) messages.push('Duplicate Student ID in this file');
    seen.add(data.studentId);
    if (messages.length) return { row, status: 'error' as const, messages, data };

    if (idSet.has(data.studentId) || (data.email && emailSet.has(data.email.toLowerCase()))) {
      return { row, status: 'exists' as const, messages: ['Already in the system — will be skipped'], data };
    }
    const known = programByKey.get(data.program.toLowerCase());
    if (known) data.program = known;
    else newPrograms.add(data.program);
    return { row, status: 'new' as const, messages: [], data };
  });

  const count = (s: PreviewRow['status']) => rows.filter((r) => r.status === s).length;
  return {
    rows,
    newPrograms: [...newPrograms],
    summary: { total: rows.length, new: count('new'), exists: count('exists'), error: count('error') },
  };
}

async function recognise(buffer: Buffer): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  // reuse a language file in the working directory when present, otherwise tesseract downloads it once
  const local = path.resolve(process.cwd(), 'eng.traineddata');
  const worker = await createWorker('eng', 1, existsSync(local) ? { langPath: path.dirname(local), gzip: false } : {});
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6' as never, preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(buffer);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

/**
 * Reads one student per line. Finds the ID first, then picks the other fields out of what is left:
 * phone, 4-digit year, a lone letter (section), a small number (class) and the remaining words (name).
 */
export function parseOcrText(text: string): RawRow[] {
  const rows: RawRow[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const tokens = line.replace(/[|_;]/g, ' ').split(/\s+/).filter(Boolean);
    const idAt = tokens.findIndex((t) => /^[A-Za-z]{0,3}\d{4,14}$/.test(t));
    if (idAt < 0) return;
    const studentId = tokens[idAt];
    // numbers in front of the ID are serial numbers ("1." or "01")
    let rest = tokens.filter((t, k) => k !== idAt && !(k < idAt && /^\d{1,3}[.)]?$/.test(t)));
    const take = (test: (t: string) => boolean) => {
      const at = rest.findIndex(test);
      if (at < 0) return '';
      const [t] = rest.splice(at, 1);
      return t;
    };
    const phone = take((t) => /^(\+?88)?01\d{9}$/.test(t));
    const batchYear = take((t) => /^(19|20)\d{2}$/.test(t));
    const lastLetter = [...rest].reverse().findIndex((t) => /^[A-Za-z]$/.test(t));
    const section = lastLetter < 0 ? '' : rest.splice(rest.length - 1 - lastLetter, 1)[0].toUpperCase();
    const level = take((t) => /^\d{1,2}$/.test(t) && +t >= 1 && +t <= 30);
    const name = rest.filter((t) => /^[A-Za-z][A-Za-z.'-]*$/.test(t)).join(' ');
    rows.push({ row: i + 1, values: { studentId, name, section, level, batchYear, phone, program: '' } });
  });
  return rows;
}

export async function previewImage(buffer: Buffer, defaults: Defaults = {}) {
  const raw = parseOcrText(await recognise(buffer));
  if (raw.length === 0) {
    throw new AppError('No student rows could be read from the image. Use a sharp, straight-on photo with one student per line, or use the spreadsheet template.', 400);
  }
  if (raw.length > MAX_IMPORT_ROWS) throw new AppError(`Too many rows (${raw.length}). Import up to ${MAX_IMPORT_ROWS} at a time.`, 400);
  return validateRaw(raw, defaults);
}

/** Re-checks rows the admin has corrected in the review table. */
export async function validateEdited(input: unknown, defaults: Defaults = {}) {
  const parsed = z.array(z.record(z.string(), z.unknown())).max(MAX_IMPORT_ROWS).safeParse(input);
  if (!parsed.success) throw new AppError('Could not read the rows to check', 400);
  const text = (v: unknown) => (v == null ? '' : String(v).trim());
  const raw: RawRow[] = parsed.data.map((r, i) => ({
    row: typeof r.row === 'number' ? r.row : i + 1,
    values: Object.fromEntries(
      ['studentId', 'name', 'program', 'level', 'section', 'batchYear', 'email', 'phone', 'guardianName', 'guardianPhone'].map((k) => [k, text(r[k])])
    ),
  }));
  return validateRaw(raw, defaults);
}

async function ensureProgram(name: string): Promise<string> {
  const [found] = await db.select().from(departments).where(eq(departments.name, name)).limit(1);
  if (found) return found.name;
  const initials = name.split(/\s+/).map((w) => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const base = (initials.length >= 2 ? initials : name.toUpperCase().replace(/[^A-Z0-9]/g, '')).slice(0, 16) || 'PRG';
  let code = base;
  for (let i = 2; ; i++) {
    const [clash] = await db.select().from(departments).where(eq(departments.code, code)).limit(1);
    if (!clash) break;
    code = `${base}${i}`;
  }
  await db.insert(departments).values({ code, name });
  return name;
}

export async function commitStudents(input: unknown) {
  const parsed = z.array(rowSchema).max(MAX_IMPORT_ROWS).safeParse(input);
  if (!parsed.success) throw new AppError('Some rows are invalid. Run the preview again.', 400);

  const programs = new Map<string, string>();
  let created = 0;
  const failed: Array<{ studentId: string; message: string }> = [];

  // Sequential on purpose: each insert hashes a password and rows may share a new program.
  for (const r of parsed.data) {
    try {
      if (!programs.has(r.program)) programs.set(r.program, await ensureProgram(r.program));
      await createStudent({
        name: r.name,
        email: (r.email ?? `${r.studentId}@gmail.com`).toLowerCase(), // login lowercases what students type
        studentId: r.studentId,
        department: programs.get(r.program)!,
        section: r.section,
        // a class/level without a batch year implies the batch, so the term stays right as years pass
        batchYear: r.batchYear ?? (r.level ? inferBatchYear(r.level, new Date()) : null) ?? new Date().getFullYear(),
        semester: r.level,
        phone: r.phone,
        guardianName: r.guardianName,
        guardianPhone: r.guardianPhone,
      });
      created++;
    } catch (e) {
      failed.push({ studentId: r.studentId, message: e instanceof Error ? e.message : 'Failed' });
    }
  }
  return { created, failed };
}
