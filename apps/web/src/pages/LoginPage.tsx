import type { AuthSession } from '@liveboard/shared';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { SyncDemo } from '../components/SyncDemo';
import { api, ApiError } from '../lib/api';
import { useAuthStore } from '../stores/auth';

const DEMO_PASSWORD = 'demo1234';
const DEMO_USERS = [
  { name: 'Anna', email: 'anna@liveboard.dev' },
  { name: 'Ben', email: 'ben@liveboard.dev' },
];

export function LoginPage() {
  const signedIn = useAuthStore((state) => state.token !== null);
  const signIn = useAuthStore((state) => state.signIn);
  const location = useLocation();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (signedIn) {
    const from = (location.state as { from?: string } | null)?.from ?? '/';
    return <Navigate to={from} replace />;
  }

  const authenticate = async (path: '/auth/login' | '/auth/register', body: object) => {
    setBusy(true);
    setError(null);
    try {
      signIn(await api<AuthSession>(path, { method: 'POST', body }));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Sign-in failed. Try again.');
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (mode === 'login'
      ? authenticate('/auth/login', { email, password })
      : authenticate('/auth/register', { name, email, password }));
  };

  return (
    <div className="grid min-h-full lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-sm">
          <p className="font-display text-xl font-bold">LiveBoard</p>
          <h1 className="mt-10 font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Move a card. Everyone sees it move.
          </h1>

          <form onSubmit={submit} className="mt-10 space-y-4">
            {mode === 'register' && (
              <label className="block">
                <span className="label">Name</span>
                <input
                  required
                  maxLength={60}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="field"
                />
              </label>
            )}
            <label className="block">
              <span className="label">Email</span>
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input
                required
                type="password"
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={72}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="field"
              />
              {mode === 'register' && (
                <span className="mt-1.5 block text-sm text-muted">At least 8 characters.</span>
              )}
            </label>

            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <button
            type="button"
            className="mt-4 text-sm font-medium text-muted underline underline-offset-4 hover:text-ink"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
            }}
          >
            {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
          </button>

          <section className="mt-10 border-t border-line pt-6">
            <h2 className="font-semibold">Try it with the demo accounts</h2>
            <p className="mt-1 text-sm text-muted">
              Sign in as Anna in this window and as Ben in a second one, then drag a card.
            </p>
            <div className="mt-3 flex gap-2">
              {DEMO_USERS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  className="btn-quiet flex-1"
                  disabled={busy}
                  onClick={() =>
                    void authenticate('/auth/login', { email: demo.email, password: DEMO_PASSWORD })
                  }
                >
                  Sign in as {demo.name}
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>

      <aside className="hidden items-center justify-center bg-ink p-12 lg:flex">
        <SyncDemo />
      </aside>
    </div>
  );
}
