import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './testApp.js';

interface Task {
  id: number;
  title: string;
  description: string | null;
  status: 'todo' | 'in_progress' | 'done';
  userId: number;
  order: number;
}

let app: Express;
let aliceToken: string;
let bobToken: string;

async function registerUser(email: string, name: string): Promise<string> {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct-horse', name })
    .expect(201);

  return response.body.data.token as string;
}

async function createTask(token: string, title: string): Promise<Task> {
  const response = await request(app)
    .post('/api/tasks')
    .set('Authorization', `Bearer ${token}`)
    .send({ title })
    .expect(201);

  return response.body.data as Task;
}

async function listTasks(token: string): Promise<Task[]> {
  const response = await request(app)
    .get('/api/tasks')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);

  return response.body.data as Task[];
}

beforeAll(async () => {
  app = await createTestApp('tasks');
  aliceToken = await registerUser('alice@example.com', 'Alice');
  bobToken = await registerUser('bob@example.com', 'Bob');
});

describe('task endpoints require authentication', () => {
  const endpoints = [
    ['get', '/api/tasks'],
    ['post', '/api/tasks'],
    ['patch', '/api/tasks/1'],
    ['patch', '/api/tasks/1/move'],
    ['delete', '/api/tasks/1'],
  ] as const;

  it.each(endpoints)('%s %s returns 401 without a token', async (method, path) => {
    const response = await request(app)[method](path).send({});

    expect(response.status).toBe(401);
    expect(typeof response.body.error).toBe('string');
    expect(response.body.data).toBeUndefined();
  });
});

describe('a logged-in user manages their own tasks', () => {
  it('creates, lists, updates, moves and deletes a task', async () => {
    const created = await createTask(aliceToken, 'Write the tests');
    expect(created).toMatchObject({ title: 'Write the tests', status: 'todo', description: null });

    const listed = await listTasks(aliceToken);
    expect(listed.map((task) => task.id)).toContain(created.id);

    const updated = await request(app)
      .patch(`/api/tasks/${created.id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Write the tests properly', description: 'auth + ownership' })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      id: created.id,
      title: 'Write the tests properly',
      description: 'auth + ownership',
    });

    const moved = await request(app)
      .patch(`/api/tasks/${created.id}/move`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ status: 'in_progress', order: 0 })
      .expect(200);
    expect(moved.body.data).toMatchObject({ id: created.id, status: 'in_progress', order: 0 });

    const deleted = await request(app)
      .delete(`/api/tasks/${created.id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(deleted.body.data).toEqual({ id: created.id });

    const remaining = await listTasks(aliceToken);
    expect(remaining.map((task) => task.id)).not.toContain(created.id);
  });
});

describe("a user cannot touch another user's task", () => {
  let aliceTask: Task;

  beforeAll(async () => {
    aliceTask = await createTask(aliceToken, "Alice's private task");
  });

  it('is not returned by the other user\'s task list', async () => {
    const bobTasks = await listTasks(bobToken);
    expect(bobTasks.map((task) => task.id)).not.toContain(aliceTask.id);
  });

  it('cannot be updated by the other user', async () => {
    const response = await request(app)
      .patch(`/api/tasks/${aliceTask.id}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ title: 'hijacked' });

    expect(response.status).toBe(404);
    expect(response.body.data).toBeUndefined();
  });

  it('cannot be moved by the other user', async () => {
    const response = await request(app)
      .patch(`/api/tasks/${aliceTask.id}/move`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ status: 'done', order: 0 });

    expect(response.status).toBe(404);
    expect(response.body.data).toBeUndefined();
  });

  it('cannot be deleted by the other user', async () => {
    const response = await request(app)
      .delete(`/api/tasks/${aliceTask.id}`)
      .set('Authorization', `Bearer ${bobToken}`);

    expect(response.status).toBe(404);
    expect(response.body.data).toBeUndefined();
  });

  it('survives the other user\'s attempts unchanged', async () => {
    const aliceTasks = await listTasks(aliceToken);
    const found = aliceTasks.find((task) => task.id === aliceTask.id);

    expect(found).toMatchObject({ title: "Alice's private task", status: 'todo' });
  });
});
