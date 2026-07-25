import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { todayISO } from '../lib/dates';
import { RANK_GAP } from '../lib/ordering';
import { POINTS_OPTIONS } from '../types';
import type { Priority, Task, TaskStatus, TeamMember } from '../types';

type Props = {
  mode: 'create' | 'edit';
  projectId: string;
  members: TeamMember[];
  task?: Task;
  defaultStatus: TaskStatus;
  onSave: (task: Task) => void;
  onDelete?: (taskId: string) => void;
  onClose: () => void;
};

export function TaskFormModal({ mode, projectId, members, task, defaultStatus, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [assigneeId, setAssigneeId] = useState<string>(task?.assigneeId ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [points, setPoints] = useState<number>(task?.points ?? 3);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    onSave({
      id: task?.id ?? uuidv4(),
      projectId,
      title: title.trim(),
      description: description.trim(),
      assigneeId: assigneeId || null,
      dueDate: dueDate || null,
      priority,
      points,
      status: task?.status ?? defaultStatus,
      order: task?.order ?? RANK_GAP,
      createdAt: task?.createdAt ?? todayISO(),
      completedAt: task?.completedAt ?? null,
      isPreset: task?.isPreset ?? false,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h2>{mode === 'create' ? 'Add task' : 'Edit task'}</h2>

        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </label>

        <label>
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </label>

        <label>
          Assignee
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
          Due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>

        <div className="field-row">
          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>

          <label>
            Points (difficulty)
            <select value={points} onChange={(e) => setPoints(Number(e.target.value))}>
              {POINTS_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="modal-actions">
          {mode === 'edit' && task && onDelete && (
            <button type="button" className="danger" onClick={() => onDelete(task.id)}>
              Delete task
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
