import { useBoardStore } from '../features/board/store';
import { useAuthStore } from '../stores/auth';
import { Avatar } from './Avatar';

/** Who is on the board right now. */
export function PresenceBar() {
  const presence = useBoardStore((state) => state.presence);
  const me = useAuthStore((state) => state.user);
  if (presence.length === 0) return null;

  const names = presence.map((user) => (user.id === me?.id ? 'you' : user.name)).join(', ');

  return (
    <ul aria-label={`On this board: ${names}`} className="flex items-center -space-x-1.5">
      {presence.map((user) => (
        <li key={user.id} className="flex rounded-full ring-2 ring-paper">
          <Avatar user={user} label={user.id === me?.id ? `${user.name} (you)` : user.name} />
        </li>
      ))}
    </ul>
  );
}
