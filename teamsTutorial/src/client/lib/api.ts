export const API_BASE_URL = 'http://localhost:3001';

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface Task {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  userId: number;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: number;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthPayload {
  token: string;
  user: User;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Unable to reach the server. Is the API running?', 0);
  }

  const payload = (await response.json().catch(() => null)) as
    | { data?: T; error?: string }
    | null;

  if (!response.ok) {
    throw new ApiError(payload?.error ?? `Request failed (${response.status})`, response.status);
  }
  if (!payload || payload.data === undefined) {
    throw new ApiError('Malformed response from server', response.status);
  }

  return payload.data;
}

export async function register(input: {
  email: string;
  password: string;
  name: string;
}): Promise<AuthPayload> {
  return request<AuthPayload>('/api/auth/register', { method: 'POST', body: input });
}

export async function login(input: { email: string; password: string }): Promise<AuthPayload> {
  return request<AuthPayload>('/api/auth/login', { method: 'POST', body: input });
}

export async function getTasks(token: string): Promise<Task[]> {
  return request<Task[]>('/api/tasks', { token });
}

export async function createTask(
  token: string,
  input: { title: string; description?: string; status?: TaskStatus },
): Promise<Task> {
  return request<Task>('/api/tasks', { method: 'POST', body: input, token });
}

export async function updateTask(
  token: string,
  id: number,
  input: { title?: string; description?: string | null },
): Promise<Task> {
  return request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: input, token });
}

export async function moveTask(
  token: string,
  id: number,
  input: { status: TaskStatus; order: number },
): Promise<Task> {
  return request<Task>(`/api/tasks/${id}/move`, { method: 'PATCH', body: input, token });
}

export async function deleteTask(token: string, id: number): Promise<{ id: number }> {
  return request<{ id: number }>(`/api/tasks/${id}`, { method: 'DELETE', token });
}
