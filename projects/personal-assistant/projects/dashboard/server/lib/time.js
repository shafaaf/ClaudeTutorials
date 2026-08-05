// Timezone helpers. Carried over unchanged from the archived backend prototype
// (archives/dashboard-backend-oauth-attempt/generate.js) — this math is correct
// and easy to get subtly wrong, so it is reused rather than rewritten.

const TIMEZONE = 'America/Toronto';

// Node has no built-in TZ-aware date math, so we derive the UTC offset for
// `date` in `timeZone` by re-formatting it and diffing against its own UTC value.
// This keeps midnight boundaries correct across the DST transition without
// hardcoding an offset that would silently drift wrong twice a year.
function tzOffsetMinutes(date, timeZone = TIMEZONE) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const parts = dtf.formatToParts(date).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  const asUTC = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return (asUTC - date.getTime()) / 60000;
}

// '2026-08-01' for the given instant, in the given zone.
function localDateKey(date, timeZone = TIMEZONE) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// The UTC instant corresponding to local midnight on `dateKey`. Guess UTC
// midnight, then correct by the zone's offset at that instant.
function midnightUTC(dateKey, timeZone = TIMEZONE) {
  const guess = new Date(`${dateKey}T00:00:00Z`);
  const offset = tzOffsetMinutes(guess, timeZone);
  return new Date(guess.getTime() - offset * 60000);
}

function formatTime(date, timeZone = TIMEZONE) {
  return new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);
}

module.exports = { TIMEZONE, tzOffsetMinutes, localDateKey, midnightUTC, formatTime };
