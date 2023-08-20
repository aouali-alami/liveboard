import type { BoardSummary } from '@liveboard/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useAuthStore } from '../stores/auth';

export function BoardsPage() {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const navigate = useNavigate();

  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<BoardSummary[]>('/boards')
      .then((list) => !cancelled && setBoards(list))
      .catch((cause: Error) => !cancelled && setError(cause.message));
    return () => {
      cancelled = true;
    };
  }, []);

  const createBoard = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const board = await api<BoardSummary>('/boards', { method: 'POST', body: { name } });
      navigate(`/boards/${board.id}`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'The board could not be created.');
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <header className="flex items-center justify-between">
        <p className="font-display text-xl font-bold">LiveBoard</p>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted">{user?.name}</span>
          <button type="button" className="btn-quiet" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="mt-14">
        <h1 className="font-display text-4xl font-bold tracking-tight">Your boards</h1>

        {error && (
          <p role="alert" className="mt-4 text-danger">
            {error}
          </p>
        )}

        {boards?.length === 0 && (
          <p className="mt-4 text-muted">
            You are not on any board yet. Create one below, or ask a teammate to add you to theirs.
          </p>
        )}

        <ul className="mt-6 divide-y divide-line border-y border-line">
          {boards?.map((board) => (
            <li key={board.id}>
              <Link
                to={`/boards/${board.id}`}
                className="flex items-baseline justify-between gap-4 py-4 hover:text-focus"
              >
                <span className="font-display text-lg font-semibold">{board.name}</span>
                <span className="text-sm text-muted">Open board</span>
              </Link>
            </li>
          ))}
        </ul>

        <form onSubmit={createBoard} className="mt-10">
          <label htmlFor="board-name" className="label">
            Start a new board
          </label>
          <div className="flex gap-2">
            <input
              id="board-name"
              required
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Sprint 12, Hiring, House move…"
              className="field"
            />
            <button type="submit" className="btn-primary shrink-0" disabled={busy || !name.trim()}>
              Create board
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
