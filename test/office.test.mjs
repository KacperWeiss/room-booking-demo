import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byFloor } from '../src/office.mjs';

test('rooms are grouped by floor, the lowest floor first', () => {
  const rooms = [{ id: 'a', floor: 2 }, { id: 'b', floor: 1 }, { id: 'c', floor: 2 }];
  assert.deepEqual(byFloor(rooms), [
    { floor: 1, rooms: [{ id: 'b', floor: 1 }] },
    { floor: 2, rooms: [{ id: 'a', floor: 2 }, { id: 'c', floor: 2 }] },
  ]);
});
