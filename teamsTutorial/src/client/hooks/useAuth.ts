import { useCallback, useState } from 'react';
import * as api from '../lib/api';
import type { User } from '../lib/api';

const TOKEN_KEY = 'taskflow.token';
const USER_KEY = 'taskflow.user';

interface StoredSession {
  token: string;
  user: User;
}

function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<User>;
  return typeof candidate.id === 'number' && typeof candidate.name === 'string';
}

function clearStoredSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function readSession(): StoredSession | null {
  const token = localStorage.getItem(TOKEN_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  if (!token || !rawUser) return null;

  try {
    const user: unknown = JSON.parse(rawUser);
    if (!isUser(user)) {
      clearStoredSession();
      return null;
    }
    return { token, user };
  } catch {
    clearStoredSession();
    return null;
  }
}

export interface UseAuth {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

export function useAuth(): UseAuth {
  const [session, setSession] = useState<StoredSession | null>(readSession);

  const persist = useCallback((next: StoredSession) => {
    localStorage.setItem(TOKEN_KEY, next.token);
    localStorage.setItem(USER_KEY, JSON.stringify(next.user));
    setSession(next);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      persist(await api.login({ email, password }));
    },
    [persist],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      persist(await api.register({ name, email, password }));
    },
    [persist],
  );

  const logout = useCallback(() => {
    clearStoredSession();
    setSession(null);
  }, []);

  return {
    token: session?.token ?? null,
    user: session?.user ?? null,
    isAuthenticated: session !== null,
    login,
    register,
    logout,
  };
}
