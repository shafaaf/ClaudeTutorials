import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useState } from 'react';
import { STATUS_COLUMNS } from '../types';
import type { Task, TeamMember } from '../types';
import { BoardColumn } from './BoardColumn';
import { TaskCard } from './TaskCard';

type Props = {
  tasks: Task[];
  membersById: Map<string, TeamMember>;
  onAddTask: (status: Task['status']) => void;
  onEditTask: (task: Task) => void;
  onDragEnd: (event: DragEndEvent) => void;
};

export function Board({ tasks, membersById, onAddTask, onEditTask, onDragEnd }: Props) {
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor)
  );

  function handleDragStart(event: DragStartEvent) {
    const task = tasks.find((t) => t.id === event.active.id);
    setActiveTask(task ?? null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveTask(null);
    onDragEnd(event);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <div className="board">
        {STATUS_COLUMNS.map(({ status, label }) => (
          <BoardColumn
            key={status}
            status={status}
            label={label}
            tasks={tasks.filter((t) => t.status === status).sort((a, b) => a.order - b.order)}
            membersById={membersById}
            onAddTask={() => onAddTask(status)}
            onEditTask={onEditTask}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <TaskCard
            task={activeTask}
            assignee={activeTask.assigneeId ? (membersById.get(activeTask.assigneeId) ?? null) : null}
            onClick={() => {}}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
