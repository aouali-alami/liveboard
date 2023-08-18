import { useBoardStore } from '../features/board/store';
import { colorFor } from '../lib/people';

/** Other people's pointers, drawn in board coordinates so they line up for everyone. */
export function CursorLayer() {
  const cursors = useBoardStore((state) => state.cursors);
  const presence = useBoardStore((state) => state.presence);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {presence.map((user) => {
        const cursor = cursors[user.id];
        if (!cursor) return null;
        const color = colorFor(user.id);
        return (
          <div
            key={user.id}
            className="absolute left-0 top-0 transition-transform duration-75 ease-linear"
            style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill={color}>
              <path d="M1 1l5.5 15 2.3-6.2L15 7.5z" stroke="#fff" strokeWidth="1.2" />
            </svg>
            <span
              className="-mt-1 ml-3 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold text-white"
              style={{ backgroundColor: color }}
            >
              {user.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
