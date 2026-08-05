import { useState } from 'react';
import { LoginForm } from './components/LoginForm';
import { RegisterForm } from './components/RegisterForm';
import { TaskBoard } from './components/TaskBoard';
import { useAuth } from './hooks/useAuth';

export function App() {
  const { token, user, isAuthenticated, login, register, logout } = useAuth();
  const [authView, setAuthView] = useState<'login' | 'register'>('login');

  if (!isAuthenticated || !token) {
    return (
      <div className="flex min-h-full items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="mb-1 text-center text-2xl font-bold text-slate-900">TaskFlow</h1>
          <p className="mb-6 text-center text-sm text-slate-500">
            {authView === 'login' ? 'Sign in to your board.' : 'Create an account to get started.'}
          </p>
          {authView === 'login' ? (
            <LoginForm onSubmit={login} onSwitchToRegister={() => setAuthView('register')} />
          ) : (
            <RegisterForm onSubmit={register} onSwitchToLogin={() => setAuthView('login')} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <h1 className="text-lg font-bold text-slate-900">TaskFlow</h1>
          <div className="flex items-center gap-4">
            {user && <span className="text-sm text-slate-500">{user.name}</span>}
            <button
              type="button"
              onClick={logout}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <TaskBoard token={token} onUnauthorized={logout} />
      </main>
    </div>
  );
}
