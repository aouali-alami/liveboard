import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Card, Column } from '@liveboard/shared';
import { AddCardForm } from './AddCardForm';
import { CardTile } from './CardTile';

interface ColumnLaneProps {
  column: Column;
  cards: Card[];
  onOpenCard: (cardId: string) => void;
}

export function ColumnLane({ column, cards, onOpenCard }: ColumnLaneProps) {
  // Makes the lane itself a drop target, so a card can be dropped into an empty column.
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <section
      aria-label={column.title}
      className={`flex w-72 shrink-0 flex-col rounded-lg bg-lane p-2 ${
        isOver ? 'ring-2 ring-ink/20' : ''
      }`}
    >
      <header className="flex items-baseline justify-between px-2 pb-2 pt-1">
        <h2 className="font-display text-base font-semibold">{column.title}</h2>
        <span className="text-sm tabular-nums text-muted">{cards.length}</span>
      </header>

      <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex min-h-10 flex-col gap-2 pb-2">
          {cards.map((card) => (
            <CardTile key={card.id} card={card} onOpen={onOpenCard} />
          ))}
        </div>
      </SortableContext>

      <AddCardForm columnId={column.id} columnTitle={column.title} />
    </section>
  );
}
