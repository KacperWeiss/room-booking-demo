import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.mjs';
import { officePage } from '../src/page.mjs';

const app = createApp();
let url;

before(async () => {
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${app.address().port}`;
});
after(() => app.close());

test('the page lists the rooms by floor and the equipment', async () => {
  const response = await fetch(url);
  const page = await response.text();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.ok(page.indexOf('Floor 1') < page.indexOf('Floor 2') && page.indexOf('Floor 2') < page.indexOf('Equipment'));
  assert.match(page, /Maple<\/span>\s*<span class="soft">Projector, Video calls, Whiteboard<\/span>\s*<span class="count">12 seats/);
});

test('the API returns rooms and equipment as JSON', async () => {
  const rooms = await (await fetch(`${url}/api/rooms`)).json();
  const equipment = await (await fetch(`${url}/api/equipment`)).json();
  assert.deepEqual(rooms[0], { id: 'oak', name: 'Oak', floor: 1, seats: 4, features: ['Screen'] });
  assert.deepEqual(equipment.map((item) => item.id), ['projector', 'camera', 'laptop']);
});

test('the style is served', async () => {
  const response = await fetch(`${url}/style.css`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/css/);
});

test('an unknown address is 404, another method is 405', async () => {
  assert.equal((await fetch(`${url}/nope`)).status, 404);
  assert.equal((await fetch(`${url}/api/rooms`, { method: 'POST' })).status, 405);
});

test('names are escaped in the page', () => {
  const page = officePage([{ id: 'x', name: '<b>Oak</b>', floor: 1, seats: 2, features: ['A & B'] }], [{ id: 'y', name: '"Mic"', count: 1 }]);
  assert.match(page, /&lt;b&gt;Oak&lt;\/b&gt;/);
  assert.match(page, /A &amp; B/);
  assert.match(page, /&quot;Mic&quot;/);
});
