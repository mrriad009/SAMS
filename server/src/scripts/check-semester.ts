// Run: npx tsx src/scripts/check-semester.ts — guards the term maths that students and CR scoping rely on.
import assert from 'node:assert/strict';
import { calculateSemester, inferBatchYear, type AcademicStructure } from '../utils/semester.js';

const spring = new Date(2026, 2, 15);
const autumn = new Date(2026, 9, 31);
const university: AcademicStructure = { termLabel: 'Semester', termCount: 8, termMonths: 6, startMonth: 6 };
const uncapped: AcademicStructure = { ...university, termCount: 12 };
const school: AcademicStructure = { termLabel: 'Class', termCount: 10, termMonths: 12, startMonth: 0 };

assert.equal(calculateSemester(2022, spring, university), 8);
assert.equal(calculateSemester(2022, autumn, university), 8, 'capped at program length: no Semester 9');
assert.equal(calculateSemester(2022, autumn, uncapped), 9);
assert.equal(inferBatchYear(8, spring, university), 2022, 'exact cohort');
assert.equal(inferBatchYear(8, autumn, uncapped), 2022, 'no cohort sits on 8 in autumn: take the one that just moved to 9');
assert.equal(inferBatchYear(7, autumn, university), 2023);
assert.equal(calculateSemester(2019, autumn, school), 8, 'school: one class per calendar year');
assert.equal(inferBatchYear(8, autumn, school), 2019);

console.log('semester checks passed');
