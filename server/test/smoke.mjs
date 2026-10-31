// End-to-end check of first login, forced password change, email OTP, reset and the audit log.
// Needs a running dev server (LOCAL_DB) with the default `admin`/`admin` account:  npm run test:smoke
import assert from 'node:assert/strict';

const base = process.env.API_URL || 'http://localhost:5005/api/v1';
const id = `t${Date.now().toString().slice(-8)}`;

async function call(method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}
const login = async (u, p) => call('POST', '/auth/login', { email: u, password: p });

const admin = (await login('admin', 'admin')).data.accessToken;
const created = await call('POST', '/admin/students', {
  name: 'Smoke Test', email: `${id}@gmail.com`, studentId: id, department: 'Computer Science & Engineering', section: 'A', batchYear: 2022,
}, admin);
assert.equal(created.status, 201, 'admin creates a student');

let r = await login(id, id);
assert.equal(r.data.user.mustChangePassword, true, 'first login with id/id is flagged');
let token = r.data.accessToken;

r = await call('GET', '/student/courses', undefined, token);
assert.equal(r.status, 403, 'API is closed until the password is changed');
assert.equal(r.meta?.code, 'PASSWORD_CHANGE_REQUIRED');

r = await call('PATCH', '/auth/change-password', { currentPassword: id, newPassword: 'Smoke#Pass1' }, token);
assert.equal(r.status, 200);
token = r.data.accessToken;
assert.equal((await call('GET', '/student/courses', undefined, token)).status, 200, 'API opens after the change');

r = await call('POST', '/auth/forgot-password', { email: id });
assert.equal(r.status, 400, 'reset needs a verified email');

r = await call('POST', '/auth/email/request-code', { email: `${id}@example.com` }, token);
assert.equal(r.status, 200);
assert.equal((await call('POST', '/auth/email/verify', { code: '000000' }, token)).status, 400, 'wrong code');
assert.equal((await call('POST', '/auth/email/verify', { code: r.data.devCode }, token)).status, 200, 'right code');

assert.equal((await call('POST', '/auth/forgot-password', { email: id })).status, 200, 'reset allowed once verified');

assert.equal((await call('POST', `/admin/students/${id}/reset-password`, undefined, admin)).status, 200);
assert.equal((await login(id, id)).data.user.mustChangePassword, true, 'admin reset puts the account back to first login');

const logs = await call('GET', '/admin/logs?limit=30', undefined, admin);
assert.ok(logs.data.items.some((l) => l.action === 'Reset a student password'), 'the reset is in the audit log');
assert.equal((await call('GET', '/admin/logs', undefined, token)).status, 403, 'students cannot read logs');

await call('DELETE', `/admin/students/${id}`, undefined, admin);
console.log('smoke ok');
