import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBooking, officeNow } from '../src/rules.mjs';

const NOW = { day: '2027-01-04', time: '09:10' }; // a Monday
const GOOD = { name: 'Jane Doe', email: 'user@example.com', day: '2027-01-11', start: '10:00', end: '11:00' };
const fields = (change, now = NOW) => Object.keys(checkBooking({ ...GOOD, ...change }, now));

test('a correct booking has no problems', () => assert.deepEqual(checkBooking(GOOD, NOW), {}));

test('a name and a valid e-mail are required', () => {
  assert.deepEqual(fields({ name: ' ' }), ['name']);
  assert.deepEqual(fields({ email: '' }), ['email']);
  assert.deepEqual(fields({ email: 'jane' }), ['email']);
  assert.deepEqual(fields({ name: undefined, email: undefined }), ['name', 'email']);
});

test('a name has at most 100 characters, an e-mail 254, without the spaces around them', () => {
  const email = (length) => 'x'.repeat(length - '@example.com'.length) + '@example.com';
  assert.deepEqual(fields({ name: ` ${'x'.repeat(100)} `, email: ` ${email(254)} ` }), []);
  assert.deepEqual(checkBooking({ ...GOOD, name: 'x'.repeat(101), email: email(255) }, NOW), {
    name: 'A name is at most 100 characters long.',
    email: 'An e-mail address is at most 254 characters long.',
  });
});

test('only in the opening hours, Monday to Friday', () => {
  assert.deepEqual(fields({ day: '2027-01-09' }), ['day']);
  assert.deepEqual(fields({ start: '7:30', end: '8:30' }), ['start']);
  assert.deepEqual(fields({ start: '17:30', end: '18:30' }), ['end']);
  assert.deepEqual(fields({ start: '17:00', end: '18:00' }), []);
});

test('full or half hours, 30 minutes to 4 hours', () => {
  assert.deepEqual(fields({ start: '10:15' }), ['start']);
  assert.deepEqual(fields({ start: '9:00', end: '13:30' }), ['end']);
  assert.deepEqual(fields({ start: '10:00', end: '10:30' }), []);
  assert.deepEqual(fields({ start: '9:00', end: '13:00' }), []);
  assert.deepEqual(fields({ start: '11:00', end: '10:00' }), ['end']);
});

test('not in the past, at most 30 days ahead', () => {
  assert.deepEqual(fields({ day: NOW.day, start: '09:00', end: '10:00' }), ['start']);
  assert.deepEqual(fields({ day: NOW.day, start: '09:30', end: '10:00' }), []);
  assert.deepEqual(fields({ day: '2027-01-01' }), ['day']);
  assert.deepEqual(fields({ day: '2027-02-03' }), []); // 30 days
  assert.deepEqual(fields({ day: '2027-02-04' }), ['day']); // 31 days
});

test('a day or a time that does not exist is a problem, not an error', () => {
  assert.deepEqual(fields({ day: '2027-02-30' }), ['day']);
  assert.deepEqual(fields({ day: undefined, start: 'x', end: '25:00' }), ['day', 'start', 'end']);
});

test("the office's clock can be in another time zone", () => {
  assert.deepEqual(officeNow(new Date('2027-01-04T23:30:00Z'), 'Europe/Warsaw'), { day: '2027-01-05', time: '00:30' });
});
