import type { Card, CardChanges } from '@liveboard/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { deleteCard, sendTyping, updateCard } from '../features/board/session';
import { DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH } from '../lib/limits';

export function CardEditor({ card, onClose }: { card: Card; onClose: () => void }) {
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  // The version the draft is based on. If the card moves past it, saving would
  // overwrite someone else's work, so the editor asks before going further.
  const [baseVersion, setBaseVersion] = useState(card.version);
  const changedElsewhere = card.version !== baseVersion;

  useEffect(() => {
    sendTyping(card.id, true);
    return () => sendTyping(card.id, false);
  }, [card.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const loadLatest = () => {
    setTitle(card.title);
    setDescription(card.description);
    setBaseVersion(card.version);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const changes: CardChanges = {};
    if (title.trim() !== card.title) changes.title = title.trim();
    if (description !== card.description) changes.description = description;

    if (Object.keys(changes).length > 0) updateCard(card.id, changes, baseVersion);
    onClose();
  };

  const remove = () => {
    deleteCard(card.id, baseVersion);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[12vh]"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="card-editor-title"
        onSubmit={save}
        className="w-full max-w-lg rounded-lg bg-paper p-5 shadow-lifted"
      >
        <h2 id="card-editor-title" className="font-display text-xl font-semibold">
          Edit card
        </h2>

        {changedElsewhere && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm">
            <p>Someone else changed this card while you were editing.</p>
            <button type="button" className="btn-quiet shrink-0" onClick={loadLatest}>
              Load their version
            </button>
          </div>
        )}

        <label className="mt-4 block">
          <span className="label">Title</span>
          <input
            autoFocus
            required
            value={title}
            maxLength={TITLE_MAX_LENGTH}
            onChange={(event) => setTitle(event.target.value)}
            className="field"
          />
        </label>

        <label className="mt-4 block">
          <span className="label">Description</span>
          <textarea
            rows={5}
            value={description}
            maxLength={DESCRIPTION_MAX_LENGTH}
            onChange={(event) => setDescription(event.target.value)}
            className="field resize-y"
          />
        </label>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="btn-primary"
            disabled={changedElsewhere || !title.trim()}
          >
            Save changes
          </button>
          <button type="button" className="btn-quiet" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger ml-auto"
            disabled={changedElsewhere}
            onClick={remove}
          >
            Delete card
          </button>
        </div>
      </form>
    </div>
  );
}
