// The rules of a booking: who, and when. Days are 'YYYY-MM-DD', times 'HH:MM', both in the office's local time.

/** One place for the office's clock. OFFICE_TIME_ZONE can name a time zone; without it: the clock of this computer. */
export function officeNow(date = new Date(), timeZone = process.env.OFFICE_TIME_ZONE || undefined) {
  const text = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(date);
  const [day, time] = text.split(' ');
  return { day, time };
}

export const OPEN = { from: '8:00', to: '18:00' };
export const OPENING_HOURS = `Monday to Friday, ${OPEN.from} to ${OPEN.to}`;
export const MAX_DAYS_AHEAD = 30;

const SHORTEST = 30;
const LONGEST = 4 * 60;
const MAX_NAME = 100;
const MAX_EMAIL = 254;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const minutes = (time) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time ?? '');
  if (!match || match[1] > 23 || match[2] > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
};

/** '8:00' as '08:00'; anything else stays as it is. */
export const padTime = (time) => (/^\d:\d{2}$/.test(time) ? `0${time}` : time);

/** Every half hour of the opening hours, the closing time included: '08:00', '08:30', ... */
export const TIMES = Array.from({ length: (minutes(OPEN.to) - minutes(OPEN.from)) / 30 + 1 }, (_, i) => {
  const at = minutes(OPEN.from) + i * 30;
  return padTime(`${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`);
});

const date = (day) => {
  const at = new Date(`${day}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') && !Number.isNaN(+at) && at.toISOString().startsWith(day) ? at : null;
};

/** What is wrong with a booking: { field: message }. An empty object: nothing. */
export function checkBooking({ name, email, day, start, end }, now = officeNow()) {
  const problems = {};
  const who = name?.trim() ?? '';
  if (!who) problems.name = 'Enter your name.';
  else if (who.length > MAX_NAME) problems.name = `A name is at most ${MAX_NAME} characters long.`;

  // The length comes first: EMAIL is slow on very long text.
  const address = email?.trim() ?? '';
  if (address.length > MAX_EMAIL) problems.email = `An e-mail address is at most ${MAX_EMAIL} characters long.`;
  else if (!EMAIL.test(address)) problems.email = 'Enter a valid e-mail address.';

  const on = date(day);
  if (!on) problems.day = 'Choose a day.';
  else {
    const ahead = (on - date(now.day)) / 86_400_000;
    if (ahead < 0) problems.day = 'This day has passed.';
    else if (ahead > MAX_DAYS_AHEAD) problems.day = `Choose a day at most ${MAX_DAYS_AHEAD} days from today.`;
    else if ([0, 6].includes(on.getUTCDay())) problems.day = 'The office is open Monday to Friday.';
  }

  const from = minutes(start);
  const to = minutes(end);
  if (from === null) problems.start = 'Choose a start time.';
  else if (from % 30) problems.start = 'Start on a full or half hour.';
  else if (from < minutes(OPEN.from)) problems.start = `The office opens at ${OPEN.from}.`;
  else if (day === now.day && from <= minutes(now.time)) problems.start = 'This time has passed.';

  if (to === null) problems.end = 'Choose an end time.';
  else if (to % 30) problems.end = 'End on a full or half hour.';
  else if (to > minutes(OPEN.to)) problems.end = `The office closes at ${OPEN.to}.`;
  else if (from !== null && to - from < SHORTEST) problems.end = 'The end must be at least 30 minutes after the start.';
  else if (from !== null && to - from > LONGEST) problems.end = 'A booking is at most 4 hours long.';
  return problems;
}
