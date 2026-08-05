import { and, eq, max, ne, sql } from 'drizzle-orm';
import { Router } from 'express';
import { db, tasks, TASK_STATUSES, type TaskStatus } from '../../db/index.js';
import { requireAuth } from '../middleware/auth.js';

export const tasksRouter = Router();

tasksRouter.use(requireAuth);

const STATUS_RANK = sql`CASE ${tasks.status} WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END`;

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && (TASK_STATUSES as readonly string[]).includes(value);
}

tasksRouter.get('/', async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(tasks)
      .where(eq(tasks.userId, req.userId!))
      .orderBy(STATUS_RANK, tasks.order, tasks.id);

    res.json({ data: rows });
  } catch (error) {
    console.error('GET /api/tasks failed', error);
    res.status(500).json({ error: 'Failed to load tasks' });
  }
});

tasksRouter.post('/', async (req, res) => {
  try {
    const { title, description, status } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length === 0) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    if (description !== undefined && description !== null && typeof description !== 'string') {
      res.status(400).json({ error: 'Description must be a string' });
      return;
    }
    if (status !== undefined && !isTaskStatus(status)) {
      res.status(400).json({ error: `Status must be one of: ${TASK_STATUSES.join(', ')}` });
      return;
    }

    const targetStatus: TaskStatus = status ?? 'todo';
    const [{ highest }] = await db
      .select({ highest: max(tasks.order) })
      .from(tasks)
      .where(and(eq(tasks.userId, req.userId!), eq(tasks.status, targetStatus)));

    const [task] = await db
      .insert(tasks)
      .values({
        title: title.trim(),
        description: description ?? null,
        status: targetStatus,
        userId: req.userId!,
        order: (highest ?? -1) + 1,
      })
      .returning();

    res.status(201).json({ data: task });
  } catch (error) {
    console.error('POST /api/tasks failed', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

tasksRouter.patch('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      res.status(400).json({ error: 'Invalid task id' });
      return;
    }

    const { title, description } = req.body ?? {};
    const updates: { title?: string; description?: string | null } = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length === 0) {
        res.status(400).json({ error: 'Title must be a non-empty string' });
        return;
      }
      updates.title = title.trim();
    }
    if (description !== undefined) {
      if (description !== null && typeof description !== 'string') {
        res.status(400).json({ error: 'Description must be a string or null' });
        return;
      }
      updates.description = description;
    }
    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'Provide at least one of: title, description' });
      return;
    }

    const [task] = await db
      .update(tasks)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.userId, req.userId!)))
      .returning();

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json({ data: task });
  } catch (error) {
    console.error('PATCH /api/tasks/:id failed', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

tasksRouter.patch('/:id/move', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      res.status(400).json({ error: 'Invalid task id' });
      return;
    }

    const { status, order } = req.body ?? {};

    if (!isTaskStatus(status)) {
      res.status(400).json({ error: `Status must be one of: ${TASK_STATUSES.join(', ')}` });
      return;
    }
    if (!Number.isInteger(order) || order < 0) {
      res.status(400).json({ error: 'Order must be a non-negative integer' });
      return;
    }

    // `order` is a position within the destination column, so the whole column is
    // renumbered to keep it a dense 0..n-1 sequence. Positions past the end append.
    const userId = req.userId!;
    const task = db.transaction((tx) => {
      const [current] = tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
        .all();

      if (!current) return null;

      const siblings = tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, userId), eq(tasks.status, status), ne(tasks.id, id)))
        .orderBy(tasks.order, tasks.id)
        .all();

      const index = Math.min(order, siblings.length);
      const column = [...siblings.slice(0, index), current, ...siblings.slice(index)];

      column.forEach((sibling, position) => {
        if (sibling.id === id) {
          tx.update(tasks)
            .set({ status, order: position, updatedAt: new Date() })
            .where(eq(tasks.id, id))
            .run();
        } else if (sibling.order !== position) {
          tx.update(tasks).set({ order: position }).where(eq(tasks.id, sibling.id)).run();
        }
      });

      if (current.status !== status) {
        const source = tx
          .select()
          .from(tasks)
          .where(and(eq(tasks.userId, userId), eq(tasks.status, current.status)))
          .orderBy(tasks.order, tasks.id)
          .all();

        source.forEach((sibling, position) => {
          if (sibling.order !== position) {
            tx.update(tasks).set({ order: position }).where(eq(tasks.id, sibling.id)).run();
          }
        });
      }

      const [moved] = tx.select().from(tasks).where(eq(tasks.id, id)).all();
      return moved ?? null;
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json({ data: task });
  } catch (error) {
    console.error('PATCH /api/tasks/:id/move failed', error);
    res.status(500).json({ error: 'Failed to move task' });
  }
});

tasksRouter.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      res.status(400).json({ error: 'Invalid task id' });
      return;
    }

    const [task] = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, req.userId!)))
      .returning();

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json({ data: { id: task.id } });
  } catch (error) {
    console.error('DELETE /api/tasks/:id failed', error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});
