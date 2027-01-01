// The rooms and the equipment of the office, from the JSON files in data/.
import { readFile } from 'node:fs/promises';

const read = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

export const listRooms = () => read('rooms');
export const listEquipment = () => read('equipment');

/** Rooms grouped by floor, the lowest floor first: [{ floor, rooms }]. */
export function byFloor(rooms) {
  const floors = [...new Set(rooms.map((room) => room.floor))].sort((a, b) => a - b);
  return floors.map((floor) => ({ floor, rooms: rooms.filter((room) => room.floor === floor) }));
}
