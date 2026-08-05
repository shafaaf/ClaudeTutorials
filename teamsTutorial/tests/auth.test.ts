import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './testApp.js';

let app: Express;

beforeAll(async () => {
  app = await createTestApp('auth');
});

describe('POST /api/auth/register', () => {
  it('creates a user and returns a token', async () => {
    const response = await request(app).post('/api/auth/register').send({
      email: 'ada@example.com',
      password: 'correct-horse',
      name: 'Ada Lovelace',
    });

    expect(response.status).toBe(201);
    expect(typeof response.body.data.token).toBe('string');
    expect(response.body.data.user).toMatchObject({
      email: 'ada@example.com',
      name: 'Ada Lovelace',
    });
    expect(response.body.data.user.password).toBeUndefined();
    expect(response.body.error).toBeUndefined();
  });

  it('rejects a duplicate email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'grace@example.com', password: 'correct-horse', name: 'Grace Hopper' })
      .expect(201);

    const response = await request(app).post('/api/auth/register').send({
      email: 'grace@example.com',
      password: 'a-different-password',
      name: 'Impostor',
    });

    expect(response.status).toBe(409);
    expect(typeof response.body.error).toBe('string');
    expect(response.body.data).toBeUndefined();
  });
});

describe('POST /api/auth/login', () => {
  const credentials = { email: 'alan@example.com', password: 'correct-horse' };

  beforeAll(async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, name: 'Alan Turing' })
      .expect(201);
  });

  it('returns a token for valid credentials', async () => {
    const response = await request(app).post('/api/auth/login').send(credentials);

    expect(response.status).toBe(200);
    expect(typeof response.body.data.token).toBe('string');
    expect(response.body.data.user.email).toBe(credentials.email);
  });

  it('rejects a wrong password', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: credentials.email, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(typeof response.body.error).toBe('string');
    expect(response.body.data).toBeUndefined();
  });
});
