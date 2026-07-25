import { describe, expect, it } from 'vitest';
import { expandChore, parseISODate } from './recurrence';
import type { Chore } from '../types';

function baseChore(overrides: Partial<Chore>): Chore {
  return {
    id: 'c1',
    title: 'Test chore',
    assigneeId: null,
    categoryId: null,
    isPreset: false,
    startDate: '2026-03-01',
    recurrence: null,
    ...overrides,
  };
}

describe('expandChore', () => {
  it('returns a single occurrence for a non-recurring chore within range', () => {
    const chore = baseChore({ startDate: '2026-03-15' });
    const result = expandChore(chore, parseISODate('2026-03-01'), parseISODate('2026-03-31'));
    expect(result).toEqual([{ chore, date: '2026-03-15' }]);
  });

  it('excludes a non-recurring chore outside the range', () => {
    const chore = baseChore({ startDate: '2026-04-01' });
    const result = expandChore(chore, parseISODate('2026-03-01'), parseISODate('2026-03-31'));
    expect(result).toEqual([]);
  });

  it('expands a daily recurrence across the full range', () => {
    const chore = baseChore({
      startDate: '2026-03-01',
      recurrence: { freq: 'daily' },
    });
    const result = expandChore(chore, parseISODate('2026-03-01'), parseISODate('2026-03-05'));
    expect(result.map((o) => o.date)).toEqual([
      '2026-03-01',
      '2026-03-02',
      '2026-03-03',
      '2026-03-04',
      '2026-03-05',
    ]);
  });

  it('expands a weekly recurrence on chosen weekdays (Mon/Wed/Fri)', () => {
    // 2026-03-02 is a Monday
    const chore = baseChore({
      startDate: '2026-03-02',
      recurrence: { freq: 'weekly', daysOfWeek: [1, 3, 5] },
    });
    const result = expandChore(chore, parseISODate('2026-03-02'), parseISODate('2026-03-15'));
    expect(result.map((o) => o.date)).toEqual([
      '2026-03-02', // Mon
      '2026-03-04', // Wed
      '2026-03-06', // Fri
      '2026-03-09', // Mon
      '2026-03-11', // Wed
      '2026-03-13', // Fri
    ]);
  });

  it('clamps a monthly recurrence on the 31st to the last day of shorter months', () => {
    const chore = baseChore({
      startDate: '2026-01-31',
      recurrence: { freq: 'monthly', dayOfMonth: 31 },
    });
    const result = expandChore(chore, parseISODate('2026-01-01'), parseISODate('2026-04-30'));
    expect(result.map((o) => o.date)).toEqual([
      '2026-01-31',
      '2026-02-28', // 2026 is not a leap year
      '2026-03-31',
      '2026-04-30',
    ]);
  });

  it('truncates occurrences at the recurrence endDate', () => {
    const chore = baseChore({
      startDate: '2026-03-01',
      recurrence: { freq: 'daily', endDate: '2026-03-03' },
    });
    const result = expandChore(chore, parseISODate('2026-03-01'), parseISODate('2026-03-31'));
    expect(result.map((o) => o.date)).toEqual(['2026-03-01', '2026-03-02', '2026-03-03']);
  });

  it('does not produce occurrences before the chore start date', () => {
    const chore = baseChore({
      startDate: '2026-03-10',
      recurrence: { freq: 'daily' },
    });
    const result = expandChore(chore, parseISODate('2026-03-01'), parseISODate('2026-03-12'));
    expect(result.map((o) => o.date)).toEqual(['2026-03-10', '2026-03-11', '2026-03-12']);
  });
});
