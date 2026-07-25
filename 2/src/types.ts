export type TeamMember = {
  id: string;
  name: string;
  color: string;
  /** True for built-in demo members; used by "Reset" to know what to keep. */
  isPreset: boolean;
};

export type Category = {
  id: string;
  name: string;
  color: string;
  /** True for built-in demo categories; used by "Reset" to know what to keep. */
  isPreset: boolean;
};

export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly';

export type Recurrence = {
  freq: RecurrenceFreq;
  /** 0 (Sun) - 6 (Sat), used when freq === 'weekly' */
  daysOfWeek?: number[];
  /** 1-31, used when freq === 'monthly' */
  dayOfMonth?: number;
  /** ISO date (YYYY-MM-DD), inclusive. Open-ended if omitted. */
  endDate?: string;
};

export type Chore = {
  id: string;
  title: string;
  notes?: string;
  assigneeId: string | null;
  /** null means "Uncategorized" */
  categoryId: string | null;
  /** ISO date (YYYY-MM-DD) of the first occurrence */
  startDate: string;
  /** "HH:mm", omitted means all-day */
  startTime?: string;
  endTime?: string;
  recurrence: Recurrence | null;
  /** True for built-in demo chores; used by "Reset" to know what to keep. */
  isPreset: boolean;
};

/** A single concrete calendar occurrence expanded from a Chore. */
export type Occurrence = {
  chore: Chore;
  /** ISO date (YYYY-MM-DD) this occurrence falls on */
  date: string;
};

/** Keyed by `${choreId}::${occurrenceDateISO}` */
export type CompletionMap = Record<string, boolean>;

/** Sidebar assignee filter: a specific member id, 'all', or 'unassigned' (assigneeId === null) */
export type AssigneeFilter = string | 'all' | 'unassigned';
