import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { getAttendanceReport, type ReportFilters } from './report.service.js';
import { academicStructure } from '../utils/semester.js';

type Report = Awaited<ReturnType<typeof getAttendanceReport>>;

type Tally = { present: number; late: number; excused: number; absent: number };

type StudentRow = Tally & {
  studentId: string;
  name: string;
  section: string;
  counted: number; // classes that count towards attendance (excused ones do not)
  percentage: number;
  below: boolean;
};

type CourseRow = StudentRow & { courseCode: string; courseName: string };

const emptyTally = (): Tally => ({ present: 0, late: 0, excused: 0, absent: 0 });

/** Same rule as the app: (present + late) / classes marked, with excused classes left out. */
function finish<T extends Tally & { counted: number; percentage: number; below: boolean }>(row: T, threshold: number): T {
  row.counted = row.present + row.late + row.absent;
  row.percentage = row.counted > 0 ? Math.round(((row.present + row.late) / row.counted) * 100) : 0;
  row.below = row.counted > 0 && row.percentage < threshold;
  return row;
}

function summarize(report: Report) {
  const byStudent = new Map<string, StudentRow>();
  const byCourse = new Map<string, CourseRow>();
  const sessions = new Set<string>();

  for (const r of report.records) {
    sessions.add(`${r.sessionDate}|${r.courseCode}`);
    const status = r.status as keyof Tally;
    const base = { studentId: r.studentId, name: r.studentName, section: r.section, counted: 0, percentage: 0, below: false };

    const s = byStudent.get(r.studentId) ?? { ...base, ...emptyTally() };
    s[status] += 1;
    byStudent.set(r.studentId, s);

    const key = `${r.studentId}|${r.courseCode}`;
    const c = byCourse.get(key) ?? { ...base, ...emptyTally(), courseCode: r.courseCode, courseName: r.courseName };
    c[status] += 1;
    byCourse.set(key, c);
  }

  const byId = (a: { studentId: string }, b: { studentId: string }) => a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
  const students = [...byStudent.values()].map((r) => finish(r, report.threshold)).sort(byId);
  const courses = [...byCourse.values()]
    .map((r) => finish(r, report.threshold))
    .sort((a, b) => byId(a, b) || a.courseCode.localeCompare(b.courseCode));

  const counted = students.reduce((n, s) => n + s.counted, 0);
  const attended = students.reduce((n, s) => n + s.present + s.late, 0);
  return {
    students,
    courses,
    classesHeld: sessions.size,
    average: counted > 0 ? Math.round((attended / counted) * 100) : 0,
    belowCount: students.filter((s) => s.below).length,
  };
}

/** Plain-language description of what the report covers, e.g. "Section E · Semester 8 · CSE 3201 · 1–31 Oct". */
function scopeLine(filters: ReportFilters, report: Report) {
  const parts: string[] = [];
  if (filters.department) parts.push(filters.department);
  if (filters.semester != null) parts.push(`${academicStructure().termLabel} ${filters.semester}`);
  if (filters.section) parts.push(`Section ${filters.section}`);
  if (filters.courseId && report.records[0]) parts.push(`${report.records[0].courseCode} ${report.records[0].courseName}`);
  parts.push(filters.dateFrom || filters.dateTo ? `${filters.dateFrom || 'start'} to ${filters.dateTo || 'today'}` : 'All dates');
  return parts.join(' · ');
}

const generatedAt = () =>
  new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// ---------- Excel ----------

const INK = 'FF0B1020';
const BELOW_FILL = 'FFFDECEC';

function styleTable(ws: ExcelJS.Worksheet, belowColumn?: string) {
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
  if (belowColumn) {
    ws.eachRow((row, n) => {
      if (n > 1 && row.getCell(belowColumn).value === 'Below threshold') {
        row.eachCell((cell) => (cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BELOW_FILL } }));
      }
    });
  }
}

const tallyColumns: Partial<ExcelJS.Column>[] = [
  { header: 'Classes counted', key: 'counted', width: 16 },
  { header: 'Present', key: 'present', width: 10 },
  { header: 'Late', key: 'late', width: 8 },
  { header: 'Excused', key: 'excused', width: 10 },
  { header: 'Absent', key: 'absent', width: 10 },
  { header: 'Attendance', key: 'rate', width: 12, style: { numFmt: '0%' } },
  { header: 'Status', key: 'status', width: 18 },
];

const asRow = <T extends StudentRow>(r: T) => ({ ...r, rate: r.percentage / 100, status: r.below ? 'Below threshold' : 'OK' });

export async function buildExcelReport(filters: ReportFilters) {
  const report = await getAttendanceReport(filters);
  const data = summarize(report);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SAMS';
  wb.created = new Date();

  const overview = wb.addWorksheet('Overview');
  overview.columns = [{ width: 28 }, { width: 60 }];
  overview.addRow(['Attendance report']).font = { bold: true, size: 16 };
  overview.addRow([scopeLine(filters, report)]).font = { color: { argb: 'FF5D6679' } };
  overview.addRow([]);
  [
    ['Generated', generatedAt()],
    ['Attendance threshold', `${report.threshold}%`],
    ['Students', data.students.length],
    ['Classes held', data.classesHeld],
    ['Average attendance', `${data.average}%`],
    ['Below threshold', data.belowCount],
    ['Attendance rule', 'Present and late count as attended. Excused classes are left out.'],
  ].forEach((r) => {
    const row = overview.addRow(r);
    row.getCell(1).font = { bold: true };
  });

  const students = wb.addWorksheet('By student');
  students.columns = [
    { header: 'Student ID', key: 'studentId', width: 16 },
    { header: 'Name', key: 'name', width: 30 },
    { header: 'Section', key: 'section', width: 10 },
    ...tallyColumns,
  ];
  students.addRows(data.students.map(asRow));
  styleTable(students, 'status');

  const courses = wb.addWorksheet('By student & course');
  courses.columns = [
    { header: 'Student ID', key: 'studentId', width: 16 },
    { header: 'Name', key: 'name', width: 30 },
    { header: 'Section', key: 'section', width: 10 },
    { header: 'Course', key: 'courseCode', width: 14 },
    { header: 'Course name', key: 'courseName', width: 32 },
    ...tallyColumns,
  ];
  courses.addRows(data.courses.map(asRow));
  styleTable(courses, 'status');

  const raw = wb.addWorksheet('Records');
  raw.columns = [
    { header: 'Date', key: 'date', width: 13 },
    { header: 'Course', key: 'courseCode', width: 14 },
    { header: 'Student ID', key: 'studentId', width: 16 },
    { header: 'Name', key: 'name', width: 30 },
    { header: 'Section', key: 'section', width: 10 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Marked by', key: 'source', width: 12 },
  ];
  raw.addRows(
    report.records
      .map((r) => ({
        date: r.sessionDate,
        courseCode: r.courseCode,
        studentId: r.studentId,
        name: r.studentName,
        section: r.section,
        status: r.status[0].toUpperCase() + r.status.slice(1),
        source: r.markSource === 'qr' ? 'QR scan' : 'Staff',
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId, undefined, { numeric: true }))
  );
  styleTable(raw);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------- PDF ----------

type Col = { label: string; width: number; align?: 'left' | 'right'; value: (r: StudentRow) => string };

const PDF_COLS: Col[] = [
  { label: 'Student ID', width: 78, value: (r) => r.studentId },
  { label: 'Name', width: 150, value: (r) => r.name },
  { label: 'Sec', width: 30, value: (r) => r.section },
  { label: 'Classes', width: 46, align: 'right', value: (r) => String(r.counted) },
  { label: 'Present', width: 46, align: 'right', value: (r) => String(r.present) },
  { label: 'Late', width: 34, align: 'right', value: (r) => String(r.late) },
  { label: 'Excused', width: 46, align: 'right', value: (r) => String(r.excused) },
  { label: 'Absent', width: 40, align: 'right', value: (r) => String(r.absent) },
  { label: 'Rate', width: 45, align: 'right', value: (r) => `${r.percentage}%` },
];

export async function buildPdfReport(filters: ReportFilters) {
  const report = await getAttendanceReport(filters);
  const data = summarize(report);

  const doc = new PDFDocument({ margin: 40, size: 'A4', bufferPages: true });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = doc.page.height - doc.page.margins.bottom - 20;

  // title block
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#2f6bff').text('SAMS', left, 40);
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#0b1020').text('Attendance report', left, 54);
  doc.font('Helvetica').fontSize(10).fillColor('#5d6679').text(scopeLine(filters, report), left, 80, { width });
  doc.text(`Generated ${generatedAt()} · Threshold ${report.threshold}%`, { width });

  // summary figures
  const figures: Array<[string, string]> = [
    ['Students', String(data.students.length)],
    ['Classes held', String(data.classesHeld)],
    ['Average attendance', `${data.average}%`],
    ['Below threshold', String(data.belowCount)],
  ];
  const boxY = doc.y + 14;
  const boxW = (width - 3 * 10) / 4;
  figures.forEach(([label, value], i) => {
    const x = left + i * (boxW + 10);
    doc.roundedRect(x, boxY, boxW, 52, 8).fillColor('#f4f7fc').fill();
    doc.font('Helvetica-Bold').fontSize(18).fillColor(i === 3 && data.belowCount ? '#e5484d' : '#0b1020').text(value, x + 12, boxY + 10, { width: boxW - 24 });
    doc.font('Helvetica').fontSize(8.5).fillColor('#5d6679').text(label, x + 12, boxY + 34, { width: boxW - 24 });
  });
  doc.y = boxY + 72;

  // student table
  const drawHeader = () => {
    const y = doc.y;
    doc.rect(left, y, width, 20).fillColor('#0b1020').fill();
    let x = left + 6;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
    for (const c of PDF_COLS) {
      doc.text(c.label, x, y + 6, { width: c.width - 6, align: c.align ?? 'left', lineBreak: false });
      x += c.width;
    }
    doc.y = y + 20;
  };

  doc.font('Helvetica-Bold').fontSize(12).fillColor('#0b1020').text('Students', left, doc.y);
  doc.moveDown(0.4);
  if (data.students.length === 0) {
    doc.font('Helvetica').fontSize(10).fillColor('#5d6679').text('No attendance has been recorded for these filters.');
  } else {
    drawHeader();
    data.students.forEach((r, i) => {
      if (doc.y + 18 > bottom) {
        doc.addPage();
        doc.y = doc.page.margins.top;
        drawHeader();
      }
      const y = doc.y;
      if (i % 2 === 1) doc.rect(left, y, width, 18).fillColor('#f4f7fc').fill();
      let x = left + 6;
      for (const c of PDF_COLS) {
        const isRate = c.label === 'Rate';
        doc
          .font(isRate ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8.5)
          .fillColor(isRate && r.below ? '#e5484d' : '#2a3245')
          .text(c.value(r), x, y + 5, { width: c.width - 6, align: c.align ?? 'left', lineBreak: false, ellipsis: true });
        x += c.width;
      }
      doc.y = y + 18;
    });
  }

  // below-threshold list
  const below = data.students.filter((s) => s.below).sort((a, b) => a.percentage - b.percentage);
  if (below.length) {
    if (doc.y + 60 > bottom) {
      doc.addPage();
      doc.y = doc.page.margins.top;
    } else doc.moveDown(1.2);
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0b1020').text(`Below ${report.threshold}%`, left);
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(9.5).fillColor('#2a3245');
    for (const s of below) {
      if (doc.y + 14 > bottom) {
        doc.addPage();
        doc.y = doc.page.margins.top;
      }
      doc.text(`${s.percentage}%  ·  ${s.studentId}  ${s.name}  (Section ${s.section}, ${s.absent} absent of ${s.counted})`, left, doc.y, { width });
    }
  }

  // footer on every page
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#98a1b5')
      .text(`Present and late count as attended; excused classes are left out.   Page ${i + 1} of ${range.count}`, left, doc.page.height - 34, {
        width,
        align: 'center',
        lineBreak: false,
      });
  }

  doc.end();
  return done;
}
