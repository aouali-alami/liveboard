import type { Activity } from '@liveboard/shared';
import { useBoardStore } from '../features/board/store';
import { colorFor } from '../lib/people';

function describe({ type, cardTitle, meta }: Activity): string {
  const card = `“${cardTitle}”`;
  switch (type) {
    case 'card.created':
      return `added ${card} to ${meta.toColumn}`;
    case 'card.moved':
      return meta.fromColumn === meta.toColumn
        ? `reordered ${card} in ${meta.toColumn}`
        : `moved ${card} from ${meta.fromColumn} to ${meta.toColumn}`;
    case 'card.updated':
      return `edited the ${(meta.fields ?? []).join(' and ')} of ${card}`;
    case 'card.deleted':
      return `deleted ${card}`;
  }
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

function when(iso: string): string {
  const date = new Date(iso);
  const today = new Date().toDateString() === date.toDateString();
  return today ? timeFormat.format(date) : `${dateFormat.format(date)}, ${timeFormat.format(date)}`;
}

export function ActivityPanel({ onClose }: { onClose: () => void }) {
  const activity = useBoardStore((state) => state.activity);

  return (
    <aside
      aria-label="Activity"
      className="absolute inset-y-0 right-0 z-30 flex w-80 max-w-full flex-col border-l border-line bg-paper lg:static"
    >
      <header className="flex items-center justify-between px-5 pb-2 pt-5">
        <h2 className="font-display text-base font-semibold">Activity</h2>
        <button
          type="button"
          className="text-sm text-muted hover:text-ink lg:hidden"
          onClick={onClose}
        >
          Close
        </button>
      </header>

      {activity.length === 0 ? (
        <p className="px-5 text-sm text-muted">
          Nothing yet. Add or move a card and it will show up here.
        </p>
      ) : (
        <ol className="flex-1 overflow-y-auto px-5 pb-5">
          {activity.map((entry) => (
            // The rule down the left ties the entries together as one timeline.
            <li key={entry.id} className="relative border-l border-line pb-4 pl-4 last:pb-0">
              <span
                className="absolute -left-[5px] top-1.5 h-[9px] w-[9px] rounded-full ring-2 ring-paper"
                style={{ backgroundColor: colorFor(entry.user.id) }}
              />
              <p className="break-words text-sm">
                <span className="font-semibold">{entry.user.name}</span> {describe(entry)}
              </p>
              <time dateTime={entry.createdAt} className="text-xs text-muted">
                {when(entry.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
