import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { Category, Chore, Recurrence, RecurrenceFreq, TeamMember } from '../types';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Props = {
  mode: 'create' | 'edit';
  members: TeamMember[];
  categories: Category[];
  chore?: Chore;
  defaultDate?: string;
  occurrenceDate?: string;
  completed?: boolean;
  onSave: (chore: Chore) => void;
  onDelete?: (choreId: string) => void;
  onToggleComplete?: (choreId: string, occurrenceDate: string) => void;
  onClose: () => void;
};

export function ChoreFormModal({
  mode,
  members,
  categories,
  chore,
  defaultDate,
  occurrenceDate,
  completed,
  onSave,
  onDelete,
  onToggleComplete,
  onClose,
}: Props) {
  const [title, setTitle] = useState(chore?.title ?? '');
  const [notes, setNotes] = useState(chore?.notes ?? '');
  const [assigneeId, setAssigneeId] = useState<string>(chore?.assigneeId ?? '');
  const [categoryId, setCategoryId] = useState<string>(chore?.categoryId ?? '');
  const [startDate, setStartDate] = useState(chore?.startDate ?? defaultDate ?? '');
  const [allDay, setAllDay] = useState(!chore?.startTime);
  const [startTime, setStartTime] = useState(chore?.startTime ?? '09:00');
  const [endTime, setEndTime] = useState(chore?.endTime ?? '');
  const [freq, setFreq] = useState<RecurrenceFreq | 'none'>(chore?.recurrence?.freq ?? 'none');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(chore?.recurrence?.daysOfWeek ?? []);
  const [dayOfMonth, setDayOfMonth] = useState<number>(
    chore?.recurrence?.dayOfMonth ?? new Date(startDate || Date.now()).getDate()
  );
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(chore?.recurrence?.endDate ?? '');

  function toggleWeekday(day: number) {
    setDaysOfWeek((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !startDate) return;

    let recurrence: Recurrence | null = null;
    if (freq !== 'none') {
      recurrence = { freq };
      if (freq === 'weekly') recurrence.daysOfWeek = daysOfWeek;
      if (freq === 'monthly') recurrence.dayOfMonth = dayOfMonth;
      if (recurrenceEndDate) recurrence.endDate = recurrenceEndDate;
    }

    onSave({
      id: chore?.id ?? uuidv4(),
      title: title.trim(),
      notes: notes.trim() || undefined,
      assigneeId: assigneeId || null,
      categoryId: categoryId || null,
      startDate,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime || undefined,
      recurrence,
      isPreset: chore?.isPreset ?? false,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h2>{mode === 'create' ? 'Add chore' : 'Edit chore'}</h2>

        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </label>

        <label>
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </label>

        <label>
          Assigned to
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Category
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Date
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </label>

        <label className="checkbox-row">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          All day
        </label>

        {!allDay && (
          <div className="time-row">
            <label>
              Start time
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </label>
            <label>
              End time
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </label>
          </div>
        )}

        <label>
          Repeats
          <select value={freq} onChange={(e) => setFreq(e.target.value as RecurrenceFreq | 'none')}>
            <option value="none">Does not repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>

        {freq === 'weekly' && (
          <div className="weekday-row">
            {WEEKDAY_LABELS.map((label, i) => (
              <label key={label} className="weekday-pill">
                <input type="checkbox" checked={daysOfWeek.includes(i)} onChange={() => toggleWeekday(i)} />
                {label}
              </label>
            ))}
          </div>
        )}

        {freq === 'monthly' && (
          <label>
            Day of month
            <input
              type="number"
              min={1}
              max={31}
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(Number(e.target.value))}
            />
          </label>
        )}

        {freq !== 'none' && (
          <label>
            Ends (optional)
            <input
              type="date"
              value={recurrenceEndDate}
              onChange={(e) => setRecurrenceEndDate(e.target.value)}
            />
          </label>
        )}

        {mode === 'edit' && chore && occurrenceDate && onToggleComplete && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={!!completed}
              onChange={() => onToggleComplete(chore.id, occurrenceDate)}
            />
            Mark this occurrence done
          </label>
        )}

        <div className="modal-actions">
          {mode === 'edit' && chore && onDelete && (
            <button type="button" className="danger" onClick={() => onDelete(chore.id)}>
              Delete chore
            </button>
          )}
          <div className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
