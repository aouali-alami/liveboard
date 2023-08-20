import type { UserSummary } from '@liveboard/shared';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { toast } from '../stores/toasts';

/** Gives another account access to the board. */
export function InviteForm({ boardId }: { boardId: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api<UserSummary[]>(`/boards/${boardId}/members`, { method: 'POST', body: { email } });
      toast.info(`Added ${email}. They can open this board now.`);
      setEmail('');
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'They could not be added. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        className="btn-quiet"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Add people
      </button>

      {open && (
        <form
          onSubmit={submit}
          className="absolute right-0 top-full z-40 mt-2 w-72 rounded-lg border border-line bg-paper p-4 shadow-lifted"
        >
          <label>
            <span className="label">Their account email</span>
            <input
              autoFocus
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
              placeholder="ben@liveboard.dev"
              className="field"
            />
          </label>
          {error && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary mt-3 w-full" disabled={busy}>
            Add to board
          </button>
        </form>
      )}
    </div>
  );
}
