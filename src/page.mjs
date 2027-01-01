// The HTML of the office page.
import { byFloor } from './office.mjs';
import { OPENING_HOURS } from './rules.mjs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ENTITIES[c]);

const roomRow = (room) => `
        <li>
          <span class="name">${escapeHtml(room.name)}</span>
          <span class="soft">${escapeHtml(room.features.join(', '))}</span>
          <span class="count">${room.seats} seats</span>
        </li>`;

const floorSection = ({ floor, rooms }) => `
      <section>
        <h2>Floor ${floor}</h2>
        <ul class="list">${rooms.map(roomRow).join('')}
        </ul>
      </section>`;

const equipmentRow = (item) => `
        <li>
          <span class="name">${escapeHtml(item.name)}</span>
          <span class="soft"></span>
          <span class="count">${item.count} in the office</span>
        </li>`;

export function officePage(rooms, equipment) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Rooms and equipment - Hillside Office</title>
    <link rel="stylesheet" href="/style.css">
  </head>
  <body>
    <header>
      <h1>Hillside Office</h1>
      <p>Meeting rooms and equipment. The office is open ${OPENING_HOURS}.</p>
    </header>
    <main>${byFloor(rooms).map(floorSection).join('')}
      <section>
        <h2>Equipment</h2>
        <ul class="list">${equipment.map(equipmentRow).join('')}
        </ul>
      </section>
    </main>
    <footer>To book a room or equipment, write to the front desk.</footer>
  </body>
</html>
`;
}
