// CR permission + audit check against the dev server: a CR may edit only their own section's routine.
import assert from 'node:assert/strict';
const base = process.env.API_URL || 'http://localhost:5005/api/v1';
const call = async (m, p, b, t) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(t && { authorization: `Bearer ${t}` }) }, body: b && JSON.stringify(b) });
  return { status: r.status, ...(await r.json()) };
};
const tok = async (u, p) => (await call('POST', '/auth/login', { email: u, password: p })).data.accessToken;
const cr = await tok('cr8e', 'cr8e');
const admin = await tok('admin', 'admin');
const me = (await call('GET', '/auth/me', undefined, cr)).data.profile;
const courses = (await call('GET', '/admin/courses', undefined, cr)).data;
const course = courses.find((c) => c.semester === me.semester) ?? courses[0];
const slot = { courseId: course.id, dayOfWeek: 6, startTime: '07:00', endTime: '07:50', roomNumber: 'T-1' };

const own = await call('POST', '/admin/routine', { ...slot, section: me.section }, cr);
assert.equal(own.status, 201, 'CR can add a slot for their own section');
const other = await call('POST', '/admin/routine', { ...slot, section: me.section === 'A' ? 'B' : 'A' }, cr);
assert.equal(other.status, 403, 'CR cannot add a slot for another section');
assert.equal((await call('DELETE', `/admin/routine/${own.data.id}`, undefined, cr)).status, 200, 'CR can delete their own slot');

const logs = (await call('GET', '/admin/logs?limit=20', undefined, admin)).data.items.map((l) => l.action);
assert.ok(logs.includes('Added a routine slot') && logs.includes('Deleted a routine slot'), 'both changes are logged');
console.log('cr ok');
