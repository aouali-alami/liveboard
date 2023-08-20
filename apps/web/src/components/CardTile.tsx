import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Card } from '@liveboard/shared';
import { isPendingCard } from '../features/board/board-state';
import { useBoardStore } from '../features/board/store';
import { colorFor } from '../lib/people';

/** How a card looks. Shared by the card in its column and the copy that follows the pointer. */
export function CardFace({ card, lifted = false }: { card: Card; lifted?: boolean }) {
  const editorId = useBoardStore((state) => state.typing[card.id]?.[0]);
  const editor = useBoardStore((state) => state.presence.find((user) => user.id === editorId));
  const pending = isPendingCard(card.id);

  return (
    <div
      className={`rounded-md border-l-4 bg-card px-3 py-2.5 ${
        lifted ? 'rotate-2 shadow-lifted' : 'shadow-card'
      } ${pending ? 'opacity-60' : ''}`}
      style={{ borderLeftColor: editor ? colorFor(editor.id) : 'transparent' }}
    >
      <p className="break-words font-medium">{card.title}</p>
      {card.description && (
        <p className="mt-1 line-clamp-2 break-words text-sm text-muted">{card.description}</p>
      )}
      {editor && (
        <p className="mt-1.5 text-xs font-semibold" style={{ color: colorFor(editor.id) }}>
          {editor.name} is editing this card…
        </p>
      )}
    </div>
  );
}

export function CardTile({ card, onOpen }: { card: Card; onOpen: (cardId: string) => void }) {
  const pending = isPendingCard(card.id);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    disabled: pending,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`cursor-grab rounded-md ${isDragging ? 'opacity-30' : ''}`}
      {...attributes}
      {...listeners}
      aria-label={`${card.title}. Press Enter to edit, Space to move.`}
      onClick={() => !pending && onOpen(card.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !pending) onOpen(card.id);
        else listeners?.onKeyDown?.(event);
      }}
    >
      <CardFace card={card} />
    </div>
  );
}
