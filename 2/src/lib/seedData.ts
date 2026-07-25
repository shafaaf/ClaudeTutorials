import type { Category, Chore, CompletionMap, TeamMember } from '../types';
import { DEFAULT_CATEGORIES } from './defaultCategories';
import { formatISODate } from './recurrence';

const SEED_MEMBERS: TeamMember[] = [
  { id: 'alex', name: 'Alex', color: '#2563eb' },
  { id: 'sam', name: 'Sam', color: '#dc2626' },
  { id: 'jordan', name: 'Jordan', color: '#16a34a' },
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
    },
    {
      id: 'seed-plants',
      title: 'Water the plants',
      assigneeId: 'sam',
      categoryId: 'maintenance',
      startDate: isoOffset(today, -3),
      recurrence: { freq: 'daily' },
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
    },
    {
      id: 'seed-rent',
      title: 'Pay office rent',
      assigneeId: null,
      categoryId: 'personal',
      startDate: formatISODate(firstOfMonth),
      recurrence: { freq: 'monthly', dayOfMonth: 1 },
    },
    {
      id: 'seed-game-night',
      title: 'Family game night',
      assigneeId: 'jordan',
      categoryId: 'family',
      startDate: isoOffset(today, 3),
      recurrence: null,
    },
    {
      id: 'seed-inbox',
      title: 'Clear email inbox',
      assigneeId: null,
      categoryId: null,
      startDate: isoOffset(today, 0),
      recurrence: null,
    },
  ];

  const completions: CompletionMap = {
    [`seed-plants::${isoOffset(today, -2)}`]: true,
  };

  return { members: SEED_MEMBERS, categories: DEFAULT_CATEGORIES, chores, completions };
}
