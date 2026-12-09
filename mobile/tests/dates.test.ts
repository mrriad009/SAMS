import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classNow } from '../src/dates';

// Wednesday 9 Dec 2026 → ISO weekday 3
const at = (hh: number, mm: number) => new Date(2026, 11, 9, hh, mm);
const slots = [
  { id: 'b', dayOfWeek: 3, startTime: '14:10:00', endTime: '15:20:00' },
  { id: 'a', dayOfWeek: 3, startTime: '09:40:00', endTime: '10:50:00' },
  { id: 'x', dayOfWeek: 4, startTime: '09:40:00', endTime: '10:50:00' },
];

test('picks the class running now', () => {
  assert.equal(classNow(slots, at(10, 0))?.id, 'a');
  assert.equal(classNow(slots, at(15, 19))?.id, 'b');
});

test('picks a class starting within the lead time', () => {
  assert.equal(classNow(slots, at(13, 55))?.id, 'b');
  assert.equal(classNow(slots, at(13, 54)), undefined);
});

test('nothing between classes, after the end, or on another day', () => {
  assert.equal(classNow(slots, at(12, 0)), undefined);
  assert.equal(classNow(slots, at(15, 20)), undefined);
  assert.equal(classNow(slots, new Date(2026, 11, 10, 10, 0))?.id, 'x');
});

test('with grace, a class that just ended is still picked, but a running one wins', () => {
  assert.equal(classNow(slots, at(15, 49), 15, 30)?.id, 'b');
  assert.equal(classNow(slots, at(15, 50), 15, 30), undefined);
  const back2back = [...slots, { id: 'c', dayOfWeek: 3, startTime: '15:20:00', endTime: '16:30:00' }];
  assert.equal(classNow(back2back, at(15, 25), 15, 30)?.id, 'c');
});
