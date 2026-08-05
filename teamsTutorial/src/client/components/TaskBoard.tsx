import { useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { ApiError, createTask, deleteTask, getTasks, moveTask, type Task, type TaskStatus } from '../lib/api';
import { KanbanColumn } from './KanbanColumn';

interface TaskBoardProps {
  token: string;
  onUnauthorized: () => void;
}

const COLUMNS: { status: TaskStatus; title: string }[] = [
  { status: 'todo', title: 'To Do' },
  { status: 'in_progress', title: 'In Progress' },
  { status: 'done', title: 'Done' },
];

const TASK_ID_MIME = 'application/x-taskflow-task-id';

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => a.order - b.order || a.id - b.id);
}

function readDraggedTaskId(event: DragEvent<HTMLDivElement>): number | null {
  const raw = event.dataTransfer.getData(TASK_ID_MIME) || event.dataTransfer.getData('text/plain');
  const id = Number(raw);
  return raw !== '' && Number.isInteger(id) ? id : null;
}

// The API never renumbers a column, so appending at `tasks.length` can collide
// with an order already in use. Append past the highest instead.
function nextOrder(destination: Task[]): number {
  return destination.reduce((highest, task) => Math.max(highest, task.order), -1) + 1;
}

function tasksForStatus(tasks: Task[], status: TaskStatus): Task[] {
  return sortTasks(tasks.filter((task) => task.status === status));
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function isExpiredSession(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export function TaskBoard({ token, onUnauthorized }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<TaskStatus | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getTasks(token);
        if (!cancelled) setTasks(data);
      } catch (caught) {
        if (cancelled) return;
        if (isExpiredSession(caught)) onUnauthorized();
        else setError(messageFor(caught, 'Failed to load tasks.'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  // An expired/invalid token can't be recovered from in-place: hand control back
  // to the app shell so it can clear the session and show the login form.
  function reportFailure(caught: unknown, fallback: string) {
    if (isExpiredSession(caught)) {
      onUnauthorized();
      return;
    }
    setError(messageFor(caught, fallback));
  }

  async function handleAddTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;

    setIsCreating(true);
    setError(null);
    try {
      const task = await createTask(token, { title });
      setTasks((current) => [...current, task]);
      setNewTaskTitle('');
    } catch (caught) {
      reportFailure(caught, 'Failed to create task.');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleDelete(task: Task) {
    const previous = tasks;
    setError(null);
    setTasks((current) => current.filter((item) => item.id !== task.id));
    try {
      await deleteTask(token, task.id);
    } catch (caught) {
      setTasks(previous);
      reportFailure(caught, 'Failed to delete task.');
    }
  }

  function handleDragStart(event: DragEvent<HTMLDivElement>, task: Task) {
    setDraggedTaskId(task.id);
    event.dataTransfer.effectAllowed = 'move';
    // Firefox refuses to start a drag unless some data is attached, and carrying
    // the id here means a drop never has to trust leftover component state.
    event.dataTransfer.setData(TASK_ID_MIME, String(task.id));
    event.dataTransfer.setData('text/plain', String(task.id));
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, status: TaskStatus) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(status);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    // dragleave also fires when the pointer moves onto a child card, which would
    // otherwise make the drop highlight flicker for the whole drag.
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setDropTarget(null);
  }

  function handleDragEnd() {
    setDraggedTaskId(null);
    setDropTarget(null);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>, status: TaskStatus) {
    event.preventDefault();
    setDropTarget(null);

    const taskId = readDraggedTaskId(event) ?? draggedTaskId;
    setDraggedTaskId(null);
    if (taskId === null) return;

    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    const destination = tasksForStatus(tasks, status).filter((item) => item.id !== taskId);
    const order = nextOrder(destination);
    if (task.status === status && task.order === order) return;

    const previous = tasks;
    setError(null);
    setTasks((current) =>
      current.map((item) => (item.id === taskId ? { ...item, status, order } : item)),
    );

    try {
      const updated = await moveTask(token, taskId, { status, order });
      setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (caught) {
      setTasks(previous);
      reportFailure(caught, 'Failed to move task.');
    }
  }

  if (isLoading) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading tasks…</p>;
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleAddTask} className="flex gap-2">
        <input
          type="text"
          aria-label="New task title"
          value={newTaskTitle}
          onChange={(event) => setNewTaskTitle(event.target.value)}
          placeholder="Add a task…"
          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        <button
          type="submit"
          disabled={isCreating || !newTaskTitle.trim()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isCreating ? 'Adding…' : 'Add task'}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {COLUMNS.map(({ status, title }) => (
          <KanbanColumn
            key={status}
            status={status}
            title={title}
            tasks={tasksForStatus(tasks, status)}
            isDropTarget={dropTarget === status}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onDelete={handleDelete}
          />
        ))}
      </div>
    </div>
  );
}
