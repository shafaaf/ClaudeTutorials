import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { CSSProperties } from 'react';
import { formatShortDate, todayISO } from '../lib/dates';
import type { Priority, Task, TeamMember } from '../types';
import { PRIORITY_LABELS, pointsTier } from '../types';

type Props = {
  task: Task;
  assignee: TeamMember | null;
  onClick: () => void;
};

function isOverdue(dueDate: string | null): boolean {
  return dueDate !== null && dueDate < todayISO();
}

const PRIORITY_CLASS: Record<Priority, string> = {
  low: 'priority-low',
  medium: 'priority-medium',
  high: 'priority-high',
};

export function TaskCard({ task, assignee, onClick }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const overdue = task.status !== 'done' && isOverdue(task.dueDate);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="task-card"
      onClick={onClick}
      {...attributes}
      {...listeners}
    >
      <div className="task-card-top">
        <span className={`priority-badge ${PRIORITY_CLASS[task.priority]}`}>{PRIORITY_LABELS[task.priority]}</span>
        <span
          className={`points-pill ${PRIORITY_CLASS[pointsTier(task.points)]}`}
          title={`Difficulty: ${task.points} points`}
        >
          {task.points}
        </span>
      </div>
      <div className="task-card-title">{task.title}</div>
      {task.description && <div className="task-card-description">{task.description}</div>}
      <div className="task-card-bottom">
        {task.dueDate && (
          <span className={`due-badge${overdue ? ' overdue' : ''}`}>{formatShortDate(task.dueDate)}</span>
        )}
        {assignee ? (
          <span className="assignee-chip" style={{ '--chip-color': assignee.color } as CSSProperties}>
            {assignee.name}
          </span>
        ) : (
          <span className="assignee-chip unassigned">Unassigned</span>
        )}
      </div>
    </div>
  );
}
