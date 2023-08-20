import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardCode,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { columnCards } from '../features/board/board-state';
import { moveCard, sendCursor } from '../features/board/session';
import { useBoardStore } from '../features/board/store';
import { CardEditor } from './CardEditor';
import { CardFace } from './CardTile';
import { ColumnLane } from './ColumnLane';
import { CursorLayer } from './CursorLayer';

/** Column id → ordered card ids. */
type Layout = Record<string, string[]>;

function columnOf(layout: Layout, id: string): string | undefined {
  if (id in layout) return id;
  return Object.keys(layout).find((columnId) => layout[columnId].includes(id));
}

export function BoardCanvas() {
  const columns = useBoardStore((state) => state.columns);
  const cards = useBoardStore((state) => state.cards);
  const [editingId, setEditingId] = useState<string | null>(null);
  const surface = useRef<HTMLDivElement>(null);

  const committed = useMemo<Layout>(
    () =>
      Object.fromEntries(
        columns.map((column) => [column.id, columnCards(cards, column.id).map((card) => card.id)]),
      ),
    [columns, cards],
  );

  // While a card is being dragged, the board shows a private preview of where
  // it would land. Nothing is sent, or changed in the store, until the drop.
  const [drag, setDrag] = useState<{ cardId: string; layout: Layout } | null>(null);
  const layout = drag?.layout ?? committed;

  const sensors = useSensors(
    // A few pixels of slack keeps a click (open the card) distinct from a drag.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    // Enter is left free to open the card.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: [KeyboardCode.Space],
        cancel: [KeyboardCode.Esc],
        end: [KeyboardCode.Space],
      },
    }),
  );

  const handleDragStart = ({ active }: DragStartEvent) => {
    setDrag({ cardId: String(active.id), layout: committed });
  };

  /** Moves the dragged card into the column it is hovering, so that column makes room. */
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    setDrag((current) => {
      if (!current) return current;
      const from = columnOf(current.layout, activeId);
      const to = columnOf(current.layout, overId);
      if (!from || !to || from === to) return current;

      const target = current.layout[to];
      const overIndex = target.indexOf(overId);
      const insertAt = overIndex >= 0 ? overIndex : target.length;
      return {
        ...current,
        layout: {
          ...current.layout,
          [from]: current.layout[from].filter((id) => id !== activeId),
          [to]: [...target.slice(0, insertAt), activeId, ...target.slice(insertAt)],
        },
      };
    });
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const preview = drag?.layout;
    setDrag(null);
    if (!preview || !over) return;

    const cardId = String(active.id);
    const toColumn = columnOf(preview, String(over.id));
    if (!toColumn) return;

    const ids = preview[toColumn];
    const overIndex = ids.indexOf(String(over.id));
    const index = arrayMove(
      ids,
      ids.indexOf(cardId),
      overIndex >= 0 ? overIndex : ids.length - 1,
    ).indexOf(cardId);

    const unchanged = committed[toColumn]?.indexOf(cardId) === index;
    if (!unchanged) moveCard(cardId, toColumn, index);
  };

  const handlePointerMove = (event: PointerEvent) => {
    const bounds = surface.current?.getBoundingClientRect();
    // Measured from the board's own corner, not the window's, so the position
    // means the same thing whatever the other person's scroll or screen size.
    if (bounds) sendCursor(event.clientX - bounds.left, event.clientY - bounds.top);
  };

  const editing = editingId ? cards[editingId] : undefined;
  const dragged = drag ? cards[drag.cardId] : undefined;

  return (
    <div className="h-full overflow-auto">
      <div
        ref={surface}
        onPointerMove={handlePointerMove}
        className="relative inline-flex min-h-full min-w-full items-start gap-4 p-5"
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDrag(null)}
        >
          {columns.map((column) => (
            <ColumnLane
              key={column.id}
              column={column}
              // A card deleted by someone else mid-drag simply drops out of the preview.
              cards={(layout[column.id] ?? []).flatMap((id) => cards[id] ?? [])}
              onOpenCard={setEditingId}
            />
          ))}
          <DragOverlay>{dragged && <CardFace card={dragged} lifted />}</DragOverlay>
        </DndContext>
        <CursorLayer />
      </div>

      {editing && <CardEditor key={editing.id} card={editing} onClose={() => setEditingId(null)} />}
    </div>
  );
}
