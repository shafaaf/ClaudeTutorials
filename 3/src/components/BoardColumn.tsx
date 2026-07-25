import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Task, TaskStatus, TeamMember } from '../types';
import { TaskCard } from './TaskCard';

type Props = {
  status: TaskStatus;
  label: string;
  tasks: Task[];
  membersById: Map<string, TeamMember>;
  onAddTask: () => void;
  onEditTask: (task: Task) => void;
};

export function BoardColumn({ status, label, tasks, membersById, onAddTask, onEditTask }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div className={`board-column${isOver ? ' drag-over' : ''}`}>
      <div className="board-column-header">
        <span className="board-column-title">{label}</span>
        <span className="board-column-count">{tasks.length}</span>
        <button type="button" className="board-column-add" onClick={onAddTask} aria-label={`Add task to ${label}`}>
          +
        </button>
      </div>
      <div ref={setNodeRef} className="board-column-body">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              assignee={task.assigneeId ? (membersById.get(task.assigneeId) ?? null) : null}
              onClick={() => onEditTask(task)}
            />
          ))}
        </SortableContext>
        {tasks.length === 0 && <div className="board-column-empty">No tasks</div>}
      </div>
    </div>
  );
}
