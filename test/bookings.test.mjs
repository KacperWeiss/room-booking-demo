import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createBookingStore } from '../src/bookings.mjs';

const OAK = { kind: 'room', itemId: 'oak', day: '2027-01-12', start: '10:00', end: '11:00', name: 'Jane Doe', email: 'user@example.com' };

const tempFile = async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'bookings-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return join(folder, 'bookings.json');
};

test('no file yet: no bookings', async (t) => {
  assert.deepEqual(await createBookingStore(await tempFile(t)).list(), []);
});

test('a saved booking is there after a restart, and its token finds it', async (t) => {
  const file = await tempFile(t);
  const saved = await createBookingStore(file).add(OAK);
  const afterRestart = createBookingStore(file);
  assert.deepEqual(await afterRestart.list(), [{ token: saved.token, ...OAK }]);
  assert.deepEqual(await afterRestart.findByToken(saved.token), saved);
  assert.equal(await afterRestart.findByToken('unknown'), undefined);
});

test('writes at the same time do not lose each other, and every token is different', async (t) => {
  const store = createBookingStore(await tempFile(t));
  await Promise.all(Array.from({ length: 20 }, (_, i) => store.add({ ...OAK, name: `Person ${i}` })));
  const all = await store.list();
  assert.equal(new Set(all.map((b) => b.name)).size, 20);
  assert.equal(new Set(all.map((b) => b.token)).size, 20);
  assert.ok(all.every((b) => b.token.length >= 32));
});

test('git ignores the bookings file', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  assert.equal(execFileSync('git', ['check-ignore', 'data/bookings.json'], { cwd: root, encoding: 'utf8' }).trim(), 'data/bookings.json');
});
