// Fetches today's and tomorrow's events across every calendar the account can see.
// Pure data — no filtering opinions live here; Needs Attention decides what matters.

const { getClients } = require('../lib/google');
const { TIMEZONE, localDateKey, midnightUTC, formatTime } = require('../lib/time');

// Calendars whose items are genuinely deadline-shaped. Only these are eligible
// for Needs Attention; routine calendars (Arsenal FC, classes, etc.) never are.
// Matches the criteria documented in projects/dashboard/README.md.
const DEADLINE_CALENDARS = ['Urgent reminders & tasks'];

const CALENDAR_COLORS = {
  'Outside events': '#4C9A78',
  'Urgent reminders & tasks': '#E0A233',
  'Arsenal FC': '#EF0107',
  'Preply classes': '#4C7EA0',
  'Bangla Classes': '#8A6FBF',
};
const DEFAULT_COLOR = '#9C9B92';

async function listEventsInWindow(calendar, timeMin, timeMax) {
  const { data: { items: calendars = [] } } = await calendar.calendarList.list();
  const events = [];

  for (const cal of calendars) {
    try {
      const { data } = await calendar.events.list({
        calendarId: cal.id,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 50,
      });
      for (const ev of data.items || []) {
        if (ev.status === 'cancelled') continue;
        events.push({ ...ev, calendarName: cal.summary });
      }
    } catch (err) {
      // One bad calendar shouldn't sink the whole refresh.
      console.error(`[calendar] skipping "${cal.summary}": ${err.message}`);
    }
  }
  return events;
}

function shape(ev) {
  const isAllDay = !ev.start.dateTime;
  const start = new Date(ev.start.dateTime || ev.start.date);
  const end = new Date(ev.end.dateTime || ev.end.date);

  return {
    id: ev.id,
    title: ev.summary || '(untitled)',
    href: ev.htmlLink,
    location: ev.location || null,
    calendarName: ev.calendarName,
    color: CALENDAR_COLORS[ev.calendarName] || DEFAULT_COLOR,
    allDay: isAllDay,
    timeLabel: isAllDay ? 'All day' : `${formatTime(start)}–${formatTime(end)}`,
    startISO: start.toISOString(),
    isDeadlineCalendar: DEADLINE_CALENDARS.includes(ev.calendarName),
  };
}

async function fetchCalendar(now = new Date()) {
  const { calendar } = getClients();

  const todayKey = localDateKey(now, TIMEZONE);
  const todayStart = midnightUTC(todayKey, TIMEZONE);
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 3600 * 1000);
  const dayAfterStart = new Date(todayStart.getTime() + 48 * 3600 * 1000);
  const tomorrowKey = localDateKey(tomorrowStart, TIMEZONE);

  const all = await listEventsInWindow(calendar, todayStart, dayAfterStart);

  const bucket = (key) => all
    .filter((ev) => localDateKey(new Date(ev.start.dateTime || ev.start.date), TIMEZONE) === key)
    .map(shape)
    .sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.startISO.localeCompare(b.startISO);
    });

  const dateLabel = (key) => new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE, weekday: 'long', month: 'long', day: 'numeric',
  }).format(midnightUTC(key, TIMEZONE));

  return {
    today: { dateKey: todayKey, dateLabel: dateLabel(todayKey), events: bucket(todayKey) },
    tomorrow: { dateKey: tomorrowKey, dateLabel: dateLabel(tomorrowKey), events: bucket(tomorrowKey) },
  };
}

// Wider lookahead for Needs Attention milestones. Today/tomorrow is far too
// narrow to be useful for the things that actually matter here — a daycare
// start date or a vaccination appointment needs to be visible with some notice.
// Returns everything; deciding what counts as important is the model's job,
// since a significant appointment often sits on an otherwise routine calendar.
async function fetchUpcoming(days = 14, now = new Date()) {
  const { calendar } = getClients();

  const todayKey = localDateKey(now, TIMEZONE);
  const start = midnightUTC(todayKey, TIMEZONE);
  const end = new Date(start.getTime() + days * 24 * 3600 * 1000);

  const events = await listEventsInWindow(calendar, start, end);

  // The same event can sit on more than one calendar (seen with Arsenal
  // fixtures appearing twice). Collapse by title + start so the model isn't
  // reasoning about phantom duplicates.
  const seen = new Set();
  const unique = events.filter((ev) => {
    const key = `${ev.summary}|${ev.start.dateTime || ev.start.date}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return unique.map((ev) => {
    const shaped = shape(ev);
    const when = new Date(ev.start.dateTime || ev.start.date);
    return {
      ...shaped,
      dateKey: localDateKey(when, TIMEZONE),
      dateLabel: new Intl.DateTimeFormat('en-US', {
        timeZone: TIMEZONE, weekday: 'short', month: 'short', day: 'numeric',
      }).format(when),
    };
  }).sort((a, b) => a.startISO.localeCompare(b.startISO));
}

module.exports = { fetchCalendar, fetchUpcoming, DEADLINE_CALENDARS };
