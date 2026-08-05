import type { DragEvent } from 'react';
import type { Task, TaskStatus } from '../lib/api';
import { TaskCard } from './TaskCard';

interface KanbanColumnProps {
  status: TaskStatus;
  title: string;
  tasks: Task[];
  isDropTarget: boolean;
  onDragStart: (event: DragEvent<HTMLDivElement>, task: Task) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>, status: TaskStatus) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>, status: TaskStatus) => void;
  onDelete: (task: Task) => void;
}

export function KanbanColumn({
  status,
  title,
  tasks,
  isDropTarget,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onDelete,
}: KanbanColumnProps) {
  return (
    <div
      onDragOver={(event) => onDragOver(event, status)}
      onDragLeave={onDragLeave}
      onDrop={(event) => onDrop(event, status)}
      className={`flex min-h-[16rem] flex-col gap-3 rounded-xl border p-3 transition ${
        isDropTarget ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-slate-50'
      }`}
    >
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-500 shadow-sm">
          {tasks.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2">
        {tasks.length === 0 ? (
          <p className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-400">
            No tasks yet
          </p>
        ) : (
          tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDelete={onDelete}
            />
          ))
        )}
      </div>
    </div>
  );
}
