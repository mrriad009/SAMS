import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outlook } from '../src/attendance';

test('classes needed to reach the threshold', () => {
  assert.deepEqual(outlook(18, 33, 75), { need: 27, canMiss: 0 }); // (18+27)/(33+27) = 0.75
  assert.deepEqual(outlook(2, 7, 75), { need: 13, canMiss: 0 });
});

test('classes that can still be missed', () => {
  assert.deepEqual(outlook(8, 8, 75), { need: 0, canMiss: 2 }); // 8/10 ok, 8/11 below
  assert.deepEqual(outlook(3, 4, 75), { need: 0, canMiss: 0 }); // exactly at the line
});

test('edge cases', () => {
  assert.deepEqual(outlook(0, 0, 75), { need: 0, canMiss: 0 });
  assert.equal(outlook(1, 2, 100).need, Infinity);
});
