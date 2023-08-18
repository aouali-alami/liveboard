import { useBoardStore, type ConnectionStatus } from '../features/board/store';

const LABEL: Record<ConnectionStatus, string> = {
  live: 'Live',
  connecting: 'Connecting…',
  offline: 'Offline, reconnecting…',
};

const DOT: Record<ConnectionStatus, string> = {
  live: 'bg-live',
  connecting: 'bg-muted animate-pulse',
  offline: 'bg-danger',
};

export function ConnectionBadge() {
  const status = useBoardStore((state) => state.status);

  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-muted"
    >
      <span className={`h-2 w-2 rounded-full ${DOT[status]}`} />
      {LABEL[status]}
    </span>
  );
}
