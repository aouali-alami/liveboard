import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ActivityPanel } from '../components/ActivityPanel';
import { BoardCanvas } from '../components/BoardCanvas';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { InviteForm } from '../components/InviteForm';
import { PresenceBar } from '../components/PresenceBar';
import { connectBoard } from '../features/board/session';
import { useBoardStore } from '../features/board/store';

const WIDE_SCREEN = '(min-width: 1024px)';

export function BoardPage() {
  const { boardId } = useParams() as { boardId: string };
  const board = useBoardStore((state) => state.board);
  const error = useBoardStore((state) => state.error);
  const [showActivity, setShowActivity] = useState(() => window.matchMedia(WIDE_SCREEN).matches);

  // The connection lives exactly as long as the page shows this board.
  useEffect(() => connectBoard(boardId), [boardId]);

  if (error) {
    return (
      <main className="mx-auto max-w-md px-6 py-24">
        <h1 className="font-display text-2xl font-semibold">This board is not available</h1>
        <p className="mt-2 text-muted">{error}</p>
        <Link to="/" className="btn-primary mt-6">
          Back to your boards
        </Link>
      </main>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3">
        <Link to="/" className="text-sm font-medium text-muted hover:text-ink">
          Boards
        </Link>
        <h1 className="font-display text-xl font-semibold">{board?.name ?? 'Opening board…'}</h1>
        <ConnectionBadge />

        <div className="ml-auto flex items-center gap-3">
          <PresenceBar />
          <InviteForm boardId={boardId} />
          <button
            type="button"
            className="btn-quiet"
            aria-pressed={showActivity}
            onClick={() => setShowActivity(!showActivity)}
          >
            Activity
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1">{board && <BoardCanvas />}</main>
        {showActivity && <ActivityPanel onClose={() => setShowActivity(false)} />}
      </div>
    </div>
  );
}
