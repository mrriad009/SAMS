import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

// db.ts connects at import time; an empty embedded database is enough for pure functions.
process.env.LOCAL_DB = path.join(os.tmpdir(), `sams-test-${process.pid}`);
process.env.NODE_ENV = 'test';

const { calculateSemester, DEFAULT_STRUCTURE } = await import('../src/utils/semester.js');
const { labelFor } = await import('../src/services/audit.service.js');
const { parseOcrText } = await import('../src/services/import.service.js');

test('semester never goes past the last term', () => {
  const now = new Date('2026-11-01');
  assert.equal(calculateSemester(2022, now, DEFAULT_STRUCTURE), DEFAULT_STRUCTURE.termCount);
  assert.equal(calculateSemester(2026, now, DEFAULT_STRUCTURE), 1);
});

test('audit labels name the change, unknown writes fall back to the URL', () => {
  assert.equal(labelFor('DELETE', '/admin/routine/abc'), 'Deleted a routine slot');
  assert.equal(labelFor('POST', '/admin/students/s1/reset-password'), 'Reset a student password');
  assert.equal(labelFor('POST', '/admin/sessions/x/attendance'), 'Saved attendance');
  assert.equal(labelFor('POST', '/admin/unknown'), 'POST /admin/unknown');
});

test('photo import reads id and name from a line of text', () => {
  const rows = parseOcrText('1 | 11220321018  Rohit Hasan\nnot a student line');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].values.studentId, '11220321018');
});

process.on('exit', () => process.exit(0));
