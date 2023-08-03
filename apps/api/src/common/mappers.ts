import type { Activity, ActivityMeta, ActivityType, BoardSummary, Card } from '@liveboard/shared';
import type { Activity as ActivityRow, Board as BoardRow, Card as CardRow } from '@prisma/client';

export const activityUserSelect = { select: { id: true, name: true } } as const;

export function toBoardSummary(board: BoardRow): BoardSummary {
  return { id: board.id, name: board.name, createdAt: board.createdAt.toISOString() };
}

export function toCard(card: CardRow): Card {
  return {
    id: card.id,
    boardId: card.boardId,
    columnId: card.columnId,
    title: card.title,
    description: card.description,
    position: card.position,
    version: card.version,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}

export function toActivity(row: ActivityRow & { user: { id: string; name: string } }): Activity {
  return {
    id: row.id,
    boardId: row.boardId,
    type: row.type as ActivityType,
    cardId: row.cardId,
    cardTitle: row.cardTitle,
    user: row.user,
    meta: row.meta as unknown as ActivityMeta,
    createdAt: row.createdAt.toISOString(),
  };
}
