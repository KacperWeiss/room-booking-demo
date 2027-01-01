// The bookings, in data/bookings.json. That file holds names and e-mails: git ignores it.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_FILE = fileURLToPath(new URL('../data/bookings.json', import.meta.url));

/** The store does not take this booking. `problems` is { field: message }, like the result of checkBooking. */
export class BookingRefused extends Error {
  constructor(problems) {
    super('The booking was refused');
    this.name = 'BookingRefused';
    this.problems = problems;
  }
}

/** A store of bookings in one JSON file. Use one store per file: the writes of a store wait for each other. */
export function createBookingStore(file = DEFAULT_FILE) {
  let queue = Promise.resolve();

  const readAll = async () => {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  };

  // A new file takes the place of the old one in one step, so a stop in the middle loses nothing.
  const writeAll = async (bookings) => {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, `${JSON.stringify(bookings, null, 2)}\n`);
    await rename(`${file}.tmp`, file);
  };

  const inTurn = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };

  return {
    list: readAll,

    /** The booking with this link token, or undefined. */
    async findByToken(token) {
      return (await readAll()).find((booking) => booking.token === token);
    },

    /** Saves a booking of a room or of one piece of an item; returns it with its link token. May reject with BookingRefused. */
    add({ kind, itemId, day, start, end, name, email }) {
      return inTurn(async () => {
        const booking = { token: randomBytes(24).toString('base64url'), kind, itemId, day, start, end, name, email };
        await writeAll([...(await readAll()), booking]);
        return booking;
      });
    },
  };
}
