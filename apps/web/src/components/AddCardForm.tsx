import { useState, type FormEvent } from 'react';
import { createCard } from '../features/board/session';
import { TITLE_MAX_LENGTH } from '../lib/limits';

export function AddCardForm({ columnId, columnTitle }: { columnId: string; columnTitle: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  const close = () => {
    setOpen(false);
    setTitle('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    createCard(columnId, trimmed);
    // Stay open: adding several cards in a row is the common case.
    setTitle('');
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-md px-2 py-2 text-left text-sm font-medium text-muted hover:bg-ink/5 hover:text-ink"
      >
        Add a card
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <input
        autoFocus
        value={title}
        maxLength={TITLE_MAX_LENGTH}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && close()}
        aria-label={`Title of the new card in ${columnTitle}`}
        placeholder="What needs doing?"
        className="field"
      />
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={!title.trim()}>
          Add card
        </button>
        <button type="button" className="btn-quiet" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
