import type { Chore, Occurrence } from '../types';

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function isOccurrenceDay(chore: Chore, day: Date): boolean {
  const recurrence = chore.recurrence;
  if (!recurrence) return false;

  if (recurrence.freq === 'daily') {
    return true;
  }

  if (recurrence.freq === 'weekly') {
    const days = recurrence.daysOfWeek?.length
      ? recurrence.daysOfWeek
      : [parseISODate(chore.startDate).getDay()];
    return days.includes(day.getDay());
  }

  // monthly: clamp the target day-of-month to the last day of shorter months
  const target = recurrence.dayOfMonth ?? parseISODate(chore.startDate).getDate();
  const clamped = Math.min(target, daysInMonth(day.getFullYear(), day.getMonth()));
  return day.getDate() === clamped;
}

/** Expands a single chore into concrete occurrences within [rangeStart, rangeEnd] (inclusive). */
export function expandChore(chore: Chore, rangeStart: Date, rangeEnd: Date): Occurrence[] {
  const choreStart = parseISODate(chore.startDate);

  if (!chore.recurrence) {
    if (choreStart >= rangeStart && choreStart <= rangeEnd) {
      return [{ chore, date: chore.startDate }];
    }
    return [];
  }

  const seriesEnd = chore.recurrence.endDate ? parseISODate(chore.recurrence.endDate) : null;
  const windowStart = choreStart > rangeStart ? choreStart : rangeStart;
  const windowEnd = seriesEnd && seriesEnd < rangeEnd ? seriesEnd : rangeEnd;

  const occurrences: Occurrence[] = [];
  for (let day = windowStart; day <= windowEnd; day = addDays(day, 1)) {
    if (isOccurrenceDay(chore, day)) {
      occurrences.push({ chore, date: formatISODate(day) });
    }
  }
  return occurrences;
}

export function expandChores(chores: Chore[], rangeStart: Date, rangeEnd: Date): Occurrence[] {
  return chores.flatMap((chore) => expandChore(chore, rangeStart, rangeEnd));
}
