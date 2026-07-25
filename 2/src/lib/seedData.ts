import type { Category, Chore, CompletionMap, TeamMember } from '../types';
import { DEFAULT_CATEGORIES } from './defaultCategories';
import { formatISODate } from './recurrence';

const SEED_MEMBERS: TeamMember[] = [
  { id: 'alex', name: 'Alex', color: '#2563eb', isPreset: true },
  { id: 'sam', name: 'Sam', color: '#dc2626', isPreset: true },
  { id: 'jordan', name: 'Jordan', color: '#16a34a', isPreset: true },
];

function isoOffset(baseDate: Date, days: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return formatISODate(d);
}

export function createSeedData(): {
  members: TeamMember[];
  categories: Category[];
  chores: Chore[];
  completions: CompletionMap;
} {
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  const chores: Chore[] = [
    {
      id: 'seed-trash',
      title: 'Take out trash',
      assigneeId: 'alex',
      categoryId: 'maintenance',
      startDate: isoOffset(today, -7),
      recurrence: { freq: 'weekly', daysOfWeek: [1, 3, 5] },
      isPreset: true,
    },
    {
      id: 'seed-plants',
      title: 'Water the plants',
      assigneeId: 'sam',
      categoryId: 'maintenance',
      startDate: isoOffset(today, -3),
      recurrence: { freq: 'daily' },
      isPreset: true,
    },
    {
      id: 'seed-standup',
      title: 'Prep team standup notes',
      assigneeId: 'jordan',
      categoryId: 'work',
      startDate: isoOffset(today, 0),
      startTime: '09:00',
      endTime: '09:15',
      recurrence: { freq: 'weekly', daysOfWeek: [1] },
      isPreset: true,
    },
    {
      id: 'seed-rent',
      title: 'Pay office rent',
      assigneeId: null,
      categoryId: 'personal',
      startDate: formatISODate(firstOfMonth),
      recurrence: { freq: 'monthly', dayOfMonth: 1 },
      isPreset: true,
    },
    {
      id: 'seed-game-night',
      title: 'Family game night',
      assigneeId: 'jordan',
      categoryId: 'family',
      startDate: isoOffset(today, 3),
      recurrence: null,
      isPreset: true,
    },
    {
      id: 'seed-inbox',
      title: 'Clear email inbox',
      assigneeId: null,
      categoryId: null,
      startDate: isoOffset(today, 0),
      recurrence: null,
      isPreset: true,
    },
  ];

  const completions: CompletionMap = {
    [`seed-plants::${isoOffset(today, -2)}`]: true,
  };

  return { members: SEED_MEMBERS, categories: DEFAULT_CATEGORIES, chores, completions };
}

/**
 * Adds back any built-in demo member/category/chore that's missing from the current
 * state (e.g. after "Clear all", or on a fresh page load that only has a partial
 * save), without touching anything that's already there — including edits or
 * completions on preset items, and anything the user added themselves.
 */
export function restoreMissingPresets(
  members: TeamMember[],
  categories: Category[],
  chores: Chore[],
  completions: CompletionMap
): { members: TeamMember[]; categories: Category[]; chores: Chore[]; completions: CompletionMap } {
  const fresh = createSeedData();

  const memberIds = new Set(members.map((m) => m.id));
  const restoredMembers = [...members, ...fresh.members.filter((m) => !memberIds.has(m.id))];

  const categoryIds = new Set(categories.map((c) => c.id));
  const restoredCategories = [...categories, ...fresh.categories.filter((c) => !categoryIds.has(c.id))];

  const choreIds = new Set(chores.map((c) => c.id));
  const resurrectedChores = fresh.chores.filter((c) => !choreIds.has(c.id));
  const restoredChores = [...chores, ...resurrectedChores];

  let restoredCompletions = completions;
  if (resurrectedChores.length > 0) {
    const resurrectedIds = new Set(resurrectedChores.map((c) => c.id));
    restoredCompletions = { ...completions };
    for (const key of Object.keys(fresh.completions)) {
      if (resurrectedIds.has(key.split('::')[0])) restoredCompletions[key] = fresh.completions[key];
    }
  }

  return {
    members: restoredMembers,
    categories: restoredCategories,
    chores: restoredChores,
    completions: restoredCompletions,
  };
}
