import type { DragEvent } from 'react';
import type { Task } from '../lib/api';

interface TaskCardProps {
  task: Task;
  onDragStart: (event: DragEvent<HTMLDivElement>, task: Task) => void;
  onDragEnd: () => void;
  onDelete: (task: Task) => void;
}

export function TaskCard({ task, onDragStart, onDragEnd, onDelete }: TaskCardProps) {
  return (
    <div
      draggable
      onDragStart={(event) => onDragStart(event, task)}
      onDragEnd={onDragEnd}
      className="cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-200 hover:shadow active:cursor-grabbing"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-900">{task.title}</p>
        <button
          type="button"
          onClick={() => onDelete(task)}
          aria-label={`Delete ${task.title}`}
          className="shrink-0 text-slate-400 transition hover:text-red-600"
        >
          ×
        </button>
      </div>
      {task.description && <p className="mt-1 text-sm text-slate-500">{task.description}</p>}
    </div>
  );
}
