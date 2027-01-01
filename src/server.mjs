// The web server: the office page, the booking form, the style and a small JSON API.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { BookingRefused, createBookingStore } from './bookings.mjs';
import { listEquipment, listRooms } from './office.mjs';
import { bookedPage, bookingFormPage, officePage } from './page.mjs';
import { checkBooking, officeNow, padTime } from './rules.mjs';

const STYLE = new URL('../public/style.css', import.meta.url);
const BOOK_ROOM = /^\/rooms\/([^/]+)\/book$/;
const FORM_TYPE = 'application/x-www-form-urlencoded';
const FORM_FIELDS = ['day', 'start', 'end', 'name', 'email'];
const MAX_BODY_BYTES = 10 * 1024;

const html = (body, status = 200) => ({ status, type: 'text/html; charset=utf-8', body });
const json = (value, status = 200) => ({ status, type: 'application/json; charset=utf-8', body: JSON.stringify(value) });

const routes = {
  '/': async () => html(officePage(await listRooms(), await listEquipment())),
  '/style.css': async () => ({ status: 200, type: 'text/css; charset=utf-8', body: await readFile(STYLE, 'utf8') }),
  '/api/rooms': async () => json(await listRooms()),
  '/api/equipment': async () => json(await listEquipment()),
};

/** The body as text, or null when it is over the limit; the rest is then read and thrown away. */
function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    const onData = (chunk) => {
      bytes += chunk.length;
      if (bytes <= MAX_BODY_BYTES) {
        chunks.push(chunk);
        return;
      }
      request.off('data', onData);
      request.resume();
      resolve(null);
    };
    request.on('data', onData);
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

/** Was the form sent by a page of another site? Old browsers send only Origin, tools that are not browsers neither. */
function fromOtherSite({ 'sec-fetch-site': site, origin, host }) {
  if (site !== undefined) return site !== 'same-origin';
  if (origin === undefined) return false;
  return !URL.canParse(origin) || new URL(origin).host !== host?.toLowerCase();
}

async function bookRoom(request, room, { bookings, now }) {
  if (fromOtherSite(request.headers)) {
    request.resume(); // the body is thrown away unread
    return { ...json({ error: 'Forbidden' }, 403), headers: { connection: 'close' } };
  }
  const type = (request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== FORM_TYPE) return json({ error: 'Unsupported media type' }, 415);
  const body = await readBody(request);
  if (body === null) return { ...json({ error: 'Too much data' }, 413), headers: { connection: 'close' } };

  const form = new URLSearchParams(body);
  const values = Object.fromEntries(FORM_FIELDS.map((field) => [field, form.get(field) ?? '']));
  const refused = (problems) => html(bookingFormPage(room, values, problems), 422);

  const problems = checkBooking(values, now());
  if (Object.keys(problems).length) return refused(problems);
  try {
    const booking = await bookings.add({
      kind: 'room',
      itemId: room.id,
      day: values.day,
      start: padTime(values.start),
      end: padTime(values.end),
      name: values.name.trim(),
      email: values.email.trim(),
    });
    return html(bookedPage(room, booking), 201);
  } catch (error) {
    if (error instanceof BookingRefused) return refused(error.problems);
    throw error;
  }
}

async function answer(request, context) {
  const { pathname } = new URL(request.url, 'http://localhost');
  const segment = BOOK_ROOM.exec(pathname)?.[1];
  if (segment) {
    const room = (await listRooms()).find(({ id }) => encodeURIComponent(id) === segment);
    if (!room) return json({ error: 'Not found' }, 404);
    if (request.method === 'GET') return html(bookingFormPage(room));
    if (request.method === 'POST') return bookRoom(request, room, context);
    return json({ error: 'Method not allowed' }, 405);
  }
  if (!Object.hasOwn(routes, pathname)) return json({ error: 'Not found' }, 404);
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  return routes[pathname]();
}

/** The server, not listening yet. Tests pass their own store and clock. */
export function createApp({ bookings = createBookingStore(), now = officeNow } = {}) {
  return createServer(async (request, response) => {
    let result;
    try {
      result = await answer(request, { bookings, now });
    } catch (error) {
      console.error(error);
      result = json({ error: 'Something went wrong' }, 500);
    }
    response.writeHead(result.status, { 'content-type': result.type, ...result.headers }).end(result.body);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1'; // 0.0.0.0 in a container
  createApp().listen(port, host, () => console.log(`Hillside Office: http://localhost:${port}`));
}
