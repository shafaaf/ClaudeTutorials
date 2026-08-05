import { useCallback, useEffect, useState } from 'react';

// Daily Todos are static content, never generated. Both the item list and the
// storage key format are carried over unchanged from the original page — the
// ids below are what previously-saved checkbox state is keyed on, so renaming
// any of them would silently discard it.
export const TODOS = [
  { id: 'face-routine', label: 'Face routine' },
  { id: 'supplements', label: 'Supplements' },
  { id: 'hair-routine', label: 'Hair routine' },
  { id: 'five-daily-prayers', label: '5 daily prayers' },
  { id: 'football-dribbling', label: 'Football dribbling' },
  { id: 'protein-shake', label: 'Take protein shake' },
];

// Shift the instant back 6h before formatting the day-key, so the list resets
// at 6am Toronto time instead of midnight. Cosmetic edge case: on the two
// DST-transition days a year this becomes an effective 5am/7am reset,
// self-correcting the next day — same as the old midnight version already
// didn't special-case DST.
const dateKey = () =>
  'dashboard-todos-' +
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' })
    .format(new Date(Date.now() - 6 * 3600 * 1000));

function read(key) {
  try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; }
}

export function useTodos() {
  const [key, setKey] = useState(dateKey);
  const [state, setState] = useState(() => read(dateKey()));

  // The tab often stays open overnight. Re-check the date so the list clears
  // itself when the day rolls over, instead of showing yesterday's ticks.
  useEffect(() => {
    const id = setInterval(() => {
      const current = dateKey();
      if (current !== key) {
        setKey(current);
        setState(read(current));
      }
    }, 30000);
    return () => clearInterval(id);
  }, [key]);

  const toggle = useCallback((id) => {
    setState((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
      return next;
    });
  }, [key]);

  return { todos: TODOS, checked: state, toggle };
}
