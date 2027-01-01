import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { BookingRefused, createBookingStore } from '../src/bookings.mjs';
import { TIMES } from '../src/rules.mjs';
import { createApp } from '../src/server.mjs';

const NOW = { day: '2027-01-11', time: '09:00' }; // a Monday
const GOOD = { day: '2027-01-12', start: '11:00', end: '12:00', name: 'Jane Doe', email: 'jane.doe@example.com' };

// Every app gets its own store in a temporary folder: a test never writes to data/.
async function startApp(t, change = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'booking-form-'));
  const store = { ...createBookingStore(join(folder, 'bookings.json')), ...change };
  const app = createApp({ bookings: store, now: () => NOW });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    app.closeAllConnections();
    await new Promise((resolve) => app.close(resolve));
    await rm(folder, { recursive: true, force: true });
  });
  return { url: `http://127.0.0.1:${app.address().port}`, store };
}

const post = (url, values) => fetch(url, { method: 'POST', body: new URLSearchParams(values) });
const postWith = (url, headers) => fetch(url, { method: 'POST', headers, body: new URLSearchParams(GOOD) });

const control = (page, id) => new RegExp(`<input id="${id}"[^>]*>|<select id="${id}".*?</select>`, 's').exec(page)?.[0];
const typedValue = (page, id) => {
  const found = control(page, id);
  return (found.startsWith('<input') ? /value="([^"]*)"/ : /<option value="([^"]*)" selected>/).exec(found)?.[1];
};
const typedValues = (page) => Object.fromEntries(Object.keys(GOOD).map((id) => [id, typedValue(page, id)]));

function assertProblem(page, id, message) {
  const found = control(page, id);
  assert.match(found, new RegExp(`aria-invalid="true" aria-describedby="${id}-error"`));
  const next = page.slice(page.indexOf(found) + found.length).trimStart();
  assert.ok(next.startsWith(`<p class="error" id="${id}-error">${message}</p>`), `no "${message}" next to ${id}`);
}

test('the times are every half hour from opening to closing', () => {
  assert.equal(TIMES.length, 21);
  assert.deepEqual([...TIMES.slice(0, 3), TIMES.at(-1)], ['08:00', '08:30', '09:00', '18:00']);
});

test('AC-1.1: the Book link of Oak plus a valid form books Oak for that time', async (t) => {
  const { url, store } = await startApp(t);
  const office = await (await fetch(url)).text();
  const links = [...office.matchAll(/<a href="([^"]+)" aria-label="Book ([^"]+)">Book<\/a>/g)];
  assert.deepEqual(links.map((link) => link[2]), ['Oak', 'Birch', 'Maple', 'Willow']);

  const address = url + links[0][1];
  const response = await fetch(address);
  const form = await response.text();
  assert.equal(response.status, 200);
  assert.match(form, /<h1>Book Oak<\/h1>/);
  assert.match(form, /<form [^>]*method="post"/);
  for (const id of Object.keys(GOOD)) {
    assert.match(form, new RegExp(`<label for="${id}">`));
    assert.match(control(form, id), new RegExp(`name="${id}" required`));
  }
  assert.doesNotMatch(form, /class="error"/);

  const booked = await post(address, GOOD);
  const page = await booked.text();
  assert.equal(booked.status, 201);
  assert.match(page, /Booking confirmed/);
  assert.match(page, /Oak/);
  assert.match(page, /11:00 to 12:00/);
  const [{ token, ...saved }, ...others] = await store.list();
  assert.deepEqual(saved, { kind: 'room', itemId: 'oak', ...GOOD });
  assert.deepEqual(others, []);
  assert.ok(!page.includes(token));
});

test('AC-10.1: wrong values show a message next to their field, and all typed values stay', async (t) => {
  const { url, store } = await startApp(t);
  const typed = { ...GOOD, start: '12:00', end: '11:00', email: 'jane.doe@example' };
  const response = await post(`${url}/rooms/oak/book`, typed);
  const page = await response.text();
  assert.equal(response.status, 422);
  assertProblem(page, 'email', 'Enter a valid e-mail address.');
  assertProblem(page, 'end', 'The end must be at least 30 minutes after the start.');
  assert.equal(page.match(/class="error"/g).length, 2);
  assert.deepEqual(typedValues(page), typed);
  assert.deepEqual(await store.list(), []);
});

test('AC-10.1: a booking that the store refuses shows the message too, and all typed values stay', async (t) => {
  const message = 'Oak is taken from 10:00 to 11:00 on this day.';
  const { url } = await startApp(t, { add: async () => { throw new BookingRefused({ start: message }); } });
  const response = await post(`${url}/rooms/oak/book`, GOOD);
  const page = await response.text();
  assert.equal(response.status, 422);
  assertProblem(page, 'start', message);
  assert.deepEqual(typedValues(page), GOOD);
});

test('typed HTML is escaped, also in a time that is not in the list', async (t) => {
  const { url, store } = await startApp(t);
  const page = await (await post(`${url}/rooms/oak/book`, { ...GOOD, name: '"><b>Jane</b>', start: '"><i>10</i>' })).text();
  assert.equal(typedValue(page, 'name'), '&quot;&gt;&lt;b&gt;Jane&lt;/b&gt;');
  assert.equal(typedValue(page, 'start'), '&quot;&gt;&lt;i&gt;10&lt;/i&gt;');
  assert.doesNotMatch(page, /<b>|<i>/);

  const booked = await (await post(`${url}/rooms/oak/book`, { ...GOOD, name: '<b>Jane</b>' })).text();
  assert.match(booked, /&lt;b&gt;Jane&lt;\/b&gt;/);
  assert.equal((await store.list()).length, 1);
});

test('name and e-mail are saved trimmed, 8:00 as 08:00', async (t) => {
  const { url, store } = await startApp(t);
  const typed = { ...GOOD, start: '8:00', end: '9:00', name: '  Jane Doe ', email: ' jane.doe@example.com ' };
  const refused = await (await post(`${url}/rooms/oak/book`, { ...typed, day: '' })).text();
  assert.equal(typedValue(refused, 'start'), '08:00');
  assert.equal((await post(`${url}/rooms/oak/book`, typed)).status, 201);
  const [{ token, ...saved }] = await store.list();
  assert.deepEqual(saved, { kind: 'room', itemId: 'oak', ...GOOD, start: '08:00', end: '09:00' });
});

test('the room comes only from the address', async (t) => {
  const { url, store } = await startApp(t);
  await post(`${url}/rooms/birch/book`, { ...GOOD, itemId: 'oak', kind: 'equipment', token: 'mine' });
  const [saved] = await store.list();
  assert.deepEqual([saved.kind, saved.itemId], ['room', 'birch']);
  assert.notEqual(saved.token, 'mine');
});

test('an unknown room, another method, another type and too much data are refused', async (t) => {
  const { url, store } = await startApp(t);
  const oak = `${url}/rooms/oak/book`;
  assert.equal((await fetch(`${url}/rooms/nope/book`)).status, 404);
  assert.equal((await post(`${url}/rooms/nope/book`, GOOD)).status, 404);
  assert.equal((await fetch(`${url}/rooms/%/book`)).status, 404);
  assert.equal((await fetch(oak, { method: 'PUT', body: new URLSearchParams(GOOD) })).status, 405);
  const asJson = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(GOOD) };
  assert.equal((await fetch(oak, asJson)).status, 415);
  const tooBig = await post(oak, { ...GOOD, name: 'x'.repeat(20 * 1024) });
  assert.equal(tooBig.status, 413);
  assert.equal(tooBig.headers.get('connection'), 'close');
  assert.deepEqual(await store.list(), []);
});

test('too long values show a message next to their field and stay; the longest name is booked', async (t) => {
  const { url, store } = await startApp(t);
  const typed = { ...GOOD, name: 'x'.repeat(101), email: `${'x'.repeat(243)}@example.com` };
  const response = await post(`${url}/rooms/oak/book`, typed);
  const page = await response.text();
  assert.equal(response.status, 422);
  assertProblem(page, 'name', 'A name is at most 100 characters long.');
  assertProblem(page, 'email', 'An e-mail address is at most 254 characters long.');
  assert.deepEqual(typedValues(page), typed);
  assert.deepEqual(await store.list(), []);

  const longest = 'x'.repeat(100);
  assert.equal((await post(`${url}/rooms/oak/book`, { ...GOOD, name: longest })).status, 201);
  assert.equal((await store.list())[0].name, longest);
});

test('a form from another site is refused and nothing is stored', async (t) => {
  const { url, store } = await startApp(t);
  const refused = [
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { 'sec-fetch-site': 'cross-site', origin: url },
    { origin: 'http://other.example.com' },
    { origin: 'null' },
  ];
  for (const headers of refused) {
    const response = await postWith(`${url}/rooms/oak/book`, headers);
    assert.equal(response.status, 403, JSON.stringify(headers));
    assert.deepEqual(await response.json(), { error: 'Forbidden' });
    assert.equal(response.headers.get('connection'), 'close');
  }
  assert.deepEqual(await store.list(), []);
});

test('a form from the same origin is accepted', async (t) => {
  const { url, store } = await startApp(t);
  const accepted = [{ 'sec-fetch-site': 'same-origin' }, { origin: url }];
  for (const headers of accepted) {
    assert.equal((await postWith(`${url}/rooms/oak/book`, headers)).status, 201, JSON.stringify(headers));
  }
  assert.equal((await store.list()).length, accepted.length);
});

test('an unexpected error of the store is logged and answers 500', async (t) => {
  const error = new Error('The disk is full');
  const log = t.mock.method(console, 'error', () => {});
  const { url } = await startApp(t, { add: async () => { throw error; } });
  const response = await post(`${url}/rooms/oak/book`, GOOD);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Something went wrong' });
  assert.deepEqual(log.mock.calls.map((call) => call.arguments), [[error]]);
});

test('the office page says how to book; equipment has no Book link', async (t) => {
  const { url } = await startApp(t);
  const page = await (await fetch(url)).text();
  assert.match(page, /To book a room, use its Book link\. To book equipment, write to the front desk\./);
  assert.doesNotMatch(page.slice(page.indexOf('<h2>Equipment</h2>')), /<a /);
});
