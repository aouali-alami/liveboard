import type { CSSProperties } from 'react';

const ANNA = '#E8590C';
const BEN = '#1971C2';

function Pointer({ name, color }: { name: string; color: string }) {
  return (
    <span className="flex items-start">
      <svg width="16" height="16" viewBox="0 0 18 18" fill={color}>
        <path d="M1 1l5.5 15 2.3-6.2L15 7.5z" stroke="#fff" strokeWidth="1.2" />
      </svg>
      <span
        className="mt-2 rounded px-1.5 py-0.5 text-[11px] font-semibold text-white"
        style={{ backgroundColor: color }}
      >
        {name}
      </span>
    </span>
  );
}

function Window({ viewer, children }: { viewer: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-paper p-3 shadow-lifted">
      <p className="mb-2 text-xs font-medium text-muted">{viewer}’s window</p>
      <div className="relative grid grid-cols-3 gap-2">{children}</div>
    </div>
  );
}

function Lane({ title, cards }: { title: string; cards: number }) {
  return (
    <div className="min-h-28 rounded-md bg-lane p-1.5">
      <p className="mb-1.5 font-display text-[11px] font-semibold">{title}</p>
      <div className="space-y-1.5">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="h-5 rounded-sm bg-card shadow-card" />
        ))}
      </div>
    </div>
  );
}

/** One lane to the right, and down to the slot below the cards already there. */
const carry = { '--carry-x': 'calc(100% + 1.25rem)', '--carry-y': '1.625rem' } as CSSProperties;

function MovingCard({ carriedBy }: { carriedBy?: React.ReactNode }) {
  return (
    <div
      className="demo-carry absolute left-1.5 top-[4.5rem] w-[calc((100%-1rem)/3-0.75rem)]"
      style={carry}
    >
      <div
        className="h-5 rounded-sm border-l-4 bg-card shadow-card"
        style={{ borderColor: ANNA }}
      />
      {carriedBy && <div className="absolute left-1/2 top-2">{carriedBy}</div>}
    </div>
  );
}

/**
 * The product in one picture: Anna drags a card in her window, and the same
 * card moves in Ben's.
 */
export function SyncDemo() {
  return (
    <figure className="w-full max-w-md">
      <div className="space-y-4" aria-hidden>
        <Window viewer="Anna">
          <Lane title="To do" cards={2} />
          <Lane title="In progress" cards={1} />
          <Lane title="Done" cards={2} />
          <MovingCard carriedBy={<Pointer name="Anna" color={ANNA} />} />
        </Window>
        <Window viewer="Ben">
          <Lane title="To do" cards={2} />
          <Lane title="In progress" cards={1} />
          <Lane title="Done" cards={2} />
          <MovingCard carriedBy={<Pointer name="Anna" color={ANNA} />} />
          <div className="absolute bottom-1 right-6">
            <Pointer name="Ben" color={BEN} />
          </div>
        </Window>
      </div>
      <figcaption className="mt-6 text-sm text-white/70">
        Every change is sent over a WebSocket and applied on each screen as it happens. Nobody
        refreshes.
      </figcaption>
    </figure>
  );
}
