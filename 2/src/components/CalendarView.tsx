import { useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import type { EventClickArg, EventContentArg, EventDropArg, EventInput } from '@fullcalendar/core';
import type { EventResizeDoneArg } from '@fullcalendar/interaction';
import type { AssigneeFilter, Chore, CompletionMap, TeamMember } from '../types';
import { expandChores, formatISODate } from '../lib/recurrence';

type Props = {
  chores: Chore[];
  members: TeamMember[];
  completions: CompletionMap;
  filterAssigneeId: AssigneeFilter;
  filterCategoryId: string | 'all';
  onDateClick: (dateISO: string) => void;
  onOccurrenceClick: (choreId: string, occurrenceDate: string) => void;
  onRescheduleChore: (choreId: string, newDateISO: string) => void;
};

const UNASSIGNED_COLOR = '#9ca3af';

export function CalendarView({
  chores,
  members,
  completions,
  filterAssigneeId,
  filterCategoryId,
  onDateClick,
  onOccurrenceClick,
  onRescheduleChore,
}: Props) {
  const [range, setRange] = useState<{ start: Date; end: Date } | null>(null);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const events: EventInput[] = useMemo(() => {
    if (!range) return [];
    const visibleChores = chores.filter(
      (c) =>
        (filterAssigneeId === 'all' ||
          (filterAssigneeId === 'unassigned' ? c.assigneeId === null : c.assigneeId === filterAssigneeId)) &&
        (filterCategoryId === 'all' || c.categoryId === filterCategoryId)
    );
    const occurrences = expandChores(visibleChores, range.start, range.end);

    return occurrences.map(({ chore, date }) => {
      const key = `${chore.id}::${date}`;
      const completed = !!completions[key];
      const assignee = chore.assigneeId ? memberById.get(chore.assigneeId) : undefined;
      const color = assignee?.color ?? UNASSIGNED_COLOR;
      const isAllDay = !chore.startTime;

      return {
        id: key,
        title: chore.title,
        start: isAllDay ? date : `${date}T${chore.startTime}`,
        end: isAllDay ? undefined : chore.endTime ? `${date}T${chore.endTime}` : undefined,
        allDay: isAllDay,
        backgroundColor: color,
        borderColor: color,
        editable: !chore.recurrence,
        extendedProps: { choreId: chore.id, occurrenceDate: date, completed, assigneeName: assignee?.name },
      } satisfies EventInput;
    });
  }, [chores, completions, filterAssigneeId, filterCategoryId, memberById, range]);

  function handleEventClick(arg: EventClickArg) {
    const { choreId, occurrenceDate } = arg.event.extendedProps as {
      choreId: string;
      occurrenceDate: string;
    };
    onOccurrenceClick(choreId, occurrenceDate);
  }

  function handleEventDrop(arg: EventDropArg) {
    const { choreId } = arg.event.extendedProps as { choreId: string };
    onRescheduleChore(choreId, formatISODate(arg.event.start!));
  }

  function handleEventResize(arg: EventResizeDoneArg) {
    const { choreId } = arg.event.extendedProps as { choreId: string };
    onRescheduleChore(choreId, formatISODate(arg.event.start!));
  }

  function renderEventContent(arg: EventContentArg) {
    const completed = !!arg.event.extendedProps.completed;
    // FullCalendar paints the whole event block for timeGrid views, and list
    // view draws its own color dot outside of eventContent. Only dayGridMonth's
    // timed events rely on a dot from the default content, which this override
    // replaces, so that's the only case where we need to draw one ourselves.
    const showDot = arg.view.type.startsWith('dayGrid');
    return (
      <div
        className={completed ? 'fc-event-completed fc-event-row' : 'fc-event-row'}
        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
      >
        {showDot && <span className="fc-event-dot" style={{ backgroundColor: arg.event.backgroundColor }} />}
        <span className="fc-event-title-text">
          {completed ? '✓ ' : ''}
          {arg.event.title}
        </span>
      </div>
    );
  }

  return (
    <FullCalendar
      plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
      initialView="dayGridMonth"
      headerToolbar={{
        left: 'prev,next today',
        center: 'title',
        right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek',
      }}
      height="100%"
      events={events}
      editable
      eventResizableFromStart
      dateClick={(arg) => onDateClick(arg.dateStr)}
      eventClick={handleEventClick}
      eventDrop={handleEventDrop}
      eventResize={handleEventResize}
      eventContent={renderEventContent}
      datesSet={(arg) => {
        // FullCalendar's `end` is exclusive; expandChores treats its range as inclusive.
        const inclusiveEnd = new Date(arg.end);
        inclusiveEnd.setDate(inclusiveEnd.getDate() - 1);
        setRange({ start: arg.start, end: inclusiveEnd });
      }}
    />
  );
}
