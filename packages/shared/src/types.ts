export interface UserSummary {
  id: string;
  name: string;
}

export interface AuthSession {
  accessToken: string;
  user: UserSummary & { email: string };
}

export interface BoardSummary {
  id: string;
  name: string;
  createdAt: string;
}

export interface Column {
  id: string;
  title: string;
  position: number;
}

export interface Card {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string;
  /** Fractional rank within the column; cards are ordered by ascending position. */
  position: number;
  /** Incremented by the server on every change; used for optimistic concurrency. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type ActivityType = 'card.created' | 'card.updated' | 'card.moved' | 'card.deleted';

export type ActivityMeta = {
  fromColumn?: string;
  toColumn?: string;
  fields?: string[];
};

export interface Activity {
  /** Monotonically increasing; clients use it to ask for the events they missed. */
  id: number;
  boardId: string;
  type: ActivityType;
  cardId: string | null;
  cardTitle: string;
  user: UserSummary;
  meta: ActivityMeta;
  createdAt: string;
}

export interface BoardSnapshot {
  board: BoardSummary;
  columns: Column[];
  cards: Card[];
  lastActivityId: number;
}
