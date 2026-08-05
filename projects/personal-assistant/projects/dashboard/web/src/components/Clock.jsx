import { useEffect, useState } from 'react';

const TZ = 'America/Toronto';

const timeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true,
});
// second:'2-digit' still yields a bare "8" in this locale, so pad it manually
// rather than letting the clock read ":8".
const secFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, second: '2-digit' });
const seconds = (d) => String(secFmt.format(d)).padStart(2, '0');
const dayFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric',
});

// Reads the real clock every second. This is deliberately not derived from
// server data: the page it replaced showed a date baked in at generation time,
// so a stale file silently claimed to be a different day than it actually was.
export default function Clock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="clock" title={`Local time in ${TZ}`}>
      <span className="clock-time">{timeFmt.format(now)}</span>
      <span className="clock-secs">:{seconds(now)}</span>
      <span className="clock-day">{dayFmt.format(now)}</span>
    </div>
  );
}
