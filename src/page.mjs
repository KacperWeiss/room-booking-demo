// The HTML of the pages: the office page, the booking form and the confirmation.
import { byFloor } from './office.mjs';
import { MAX_DAYS_AHEAD, OPENING_HOURS, TIMES, padTime } from './rules.mjs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ENTITIES[c]);

const layout = (title, body) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)} - Hillside Office</title>
    <link rel="stylesheet" href="/style.css">
  </head>
  <body>${body}
  </body>
</html>
`;

const roomRow = (room) => `
        <li>
          <span class="name">${escapeHtml(room.name)}</span>
          <span class="soft">${escapeHtml(room.features.join(', '))}</span>
          <span class="count">${room.seats} seats</span>
          <a href="/rooms/${escapeHtml(encodeURIComponent(room.id))}/book" aria-label="Book ${escapeHtml(room.name)}">Book</a>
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
  return layout('Rooms and equipment', `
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
    <footer>To book a room, use its Book link. To book equipment, write to the front desk.</footer>`);
}

const option = (value, selected) =>
  `<option value="${escapeHtml(value)}"${selected ? ' selected' : ''}>${escapeHtml(value)}</option>`;

// A typed time that is not in the list stays as one more option, so nothing typed is lost.
function timeOptions(times, typed) {
  const value = padTime(typed);
  const all = value && !times.includes(value) ? [value, ...times] : times;
  return `<option value="">Choose a time</option>${all.map((time) => option(time, time === value)).join('')}`;
}

/** The form that books a room, with the typed values and { field: message } of what is wrong with them. */
export function bookingFormPage(room, values = {}, problems = {}) {
  const attributes = (id) =>
    `id="${id}" name="${id}" required${problems[id] ? ` aria-invalid="true" aria-describedby="${id}-error"` : ''}`;
  const field = (id, label, control) => `
        <div class="field">
          <label for="${id}">${label}</label>
          ${control}${problems[id] ? `
          <p class="error" id="${id}-error">${escapeHtml(problems[id])}</p>` : ''}
        </div>`;
  const input = (id, label, type) =>
    field(id, label, `<input ${attributes(id)} type="${type}" value="${escapeHtml(values[id] ?? '')}">`);
  const select = (id, label, times) =>
    field(id, label, `<select ${attributes(id)}>${timeOptions(times, values[id] ?? '')}</select>`);

  return layout(`Book ${room.name}`, `
    <header>
      <a href="/">Back to the office page</a>
      <h1>Book ${escapeHtml(room.name)}</h1>
      <p>${OPENING_HOURS}, starting and ending on the same day. 30 minutes to 4 hours, at most ${MAX_DAYS_AHEAD} days ahead. Times are full or half hours.</p>
    </header>
    <main>
      <form class="card" method="post" novalidate>${[
        input('day', 'Day', 'date'),
        select('start', 'Start', TIMES.slice(0, -1)),
        select('end', 'End', TIMES.slice(1)),
        input('name', 'Name', 'text'),
        input('email', 'Work e-mail', 'email'),
      ].join('')}
        <button type="submit">Book</button>
      </form>
    </main>`);
}

/** What a person sees right after booking. */
export function bookedPage(room, booking) {
  return layout('Booking confirmed', `
    <header>
      <h1>Booking confirmed</h1>
    </header>
    <main>
      <div class="card">
        <p>Room: ${escapeHtml(room.name)}</p>
        <p>Day: ${escapeHtml(booking.day)}</p>
        <p>Time: ${escapeHtml(booking.start)} to ${escapeHtml(booking.end)}</p>
        <p>Name: ${escapeHtml(booking.name)}</p>
      </div>
      <p><a href="/">Back to the office page</a></p>
    </main>`);
}
